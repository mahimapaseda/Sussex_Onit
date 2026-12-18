/**
 * GitHub Releases updater (WishSync-style): check latest → download NSIS setup → verify SHA-256 → spawn + quit.
 */
const https = require("node:https");
const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const crypto = require("node:crypto");
const { spawn } = require("node:child_process");

const DEFAULT_REPO_OWNER = "mahimapaseda";
const DEFAULT_REPO_NAME = "Sussex_Onit";

const state = {
  status: "IDLE",
  currentVersion: "0.0.0",
  updateInfo: null,
  progress: { percent: 0, downloadedBytes: 0, totalBytes: 0, downloadedMB: "0.0", totalMB: "0.0", speedKBps: 0 },
  downloadedFilePath: null,
  error: null,
  lastCheckedAt: null,
};

let activeDownloadReq = null;
let activeFileStream = null;
let tokenPaths = [];
let quitApp = async () => process.exit(0);

function configure(opts = {}) {
  if (opts.currentVersion) state.currentVersion = String(opts.currentVersion);
  if (Array.isArray(opts.tokenPaths)) tokenPaths = opts.tokenPaths;
  if (typeof opts.quitApp === "function") quitApp = opts.quitApp;
}

function readToken() {
  const fromEnv = (process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "").trim();
  if (fromEnv) return fromEnv;
  for (const p of tokenPaths) {
    try {
      const t = fs.readFileSync(p, "utf8").trim();
      if (t) return t;
    } catch {
      /* ignore */
    }
  }
  return "";
}

function getGitHubConfig() {
  return {
    token: readToken(),
    owner: (process.env.GITHUB_REPO_OWNER || DEFAULT_REPO_OWNER).trim(),
    repo: (process.env.GITHUB_REPO_NAME || DEFAULT_REPO_NAME).trim(),
  };
}

function parseSemver(v) {
  if (!v) return [0, 0, 0];
  const clean = String(v).trim().replace(/^[vV]/, "");
  const [core] = clean.split("-");
  const parts = core.split(".").map((n) => parseInt(n, 10) || 0);
  while (parts.length < 3) parts.push(0);
  return parts;
}

function compareSemver(v1, v2) {
  const p1 = parseSemver(v1);
  const p2 = parseSemver(v2);
  for (let i = 0; i < 3; i++) {
    if (p1[i] > p2[i]) return 1;
    if (p1[i] < p2[i]) return -1;
  }
  return 0;
}

function isNewerVersion(remote, local) {
  return compareSemver(remote, local) > 0;
}

function findInstallerAsset(assets) {
  if (!Array.isArray(assets) || !assets.length) return null;
  const nsis = assets.find((a) => /sussex-pms-setup.*\.exe$/i.test(a.name) || /(windows|setup).*?\.exe$/i.test(a.name));
  if (nsis) return nsis;
  return assets.find((a) => /\.exe$/i.test(a.name)) || null;
}

function findChecksumAsset(assets, installerName) {
  if (!Array.isArray(assets) || !installerName) return null;
  const wanted = `${installerName}.sha256`.toLowerCase();
  return assets.find((a) => String(a.name || "").toLowerCase() === wanted) || null;
}

function parseChecksumText(text, fileName) {
  const lines = String(text || "")
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    const match = line.match(/^([a-fA-F0-9]{64})(?:\s+\*?(.+))?$/);
    if (!match) continue;
    if (!match[2] || !fileName || path.basename(match[2].trim()).toLowerCase() === String(fileName).toLowerCase()) {
      return match[1].toLowerCase();
    }
  }
  return null;
}

function computeSha256(filePath) {
  return new Promise((resolve, reject) => {
    const hash = crypto.createHash("sha256");
    const stream = fs.createReadStream(filePath);
    stream.on("data", (chunk) => hash.update(chunk));
    stream.on("error", reject);
    stream.on("end", () => resolve(hash.digest("hex")));
  });
}

function fetchTextAsset(url, token, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    const headers = { "User-Agent": "Sussex-PMS-Updater", Accept: "application/octet-stream" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const client = url.startsWith("https:") ? https : http;
    const req = client.get(url, { headers }, (res) => {
      if ([301, 302, 303, 307, 308].includes(res.statusCode) && res.headers.location) {
        res.resume();
        if (redirectsLeft <= 0) return reject(new Error("Too many redirects while fetching checksum."));
        return fetchTextAsset(res.headers.location, null, redirectsLeft - 1).then(resolve, reject);
      }
      if (res.statusCode !== 200) {
        res.resume();
        return reject(new Error(`Checksum download failed (HTTP ${res.statusCode}).`));
      }
      let body = "";
      res.setEncoding("utf8");
      res.on("data", (c) => {
        body += c;
        if (body.length > 65536) req.destroy(new Error("Checksum file too large."));
      });
      res.on("end", () => resolve(body));
    });
    req.on("error", reject);
    req.setTimeout(15000, () => req.destroy(new Error("Checksum download timed out.")));
  });
}

async function resolveExpectedSha256(asset, token) {
  if (asset && typeof asset.digest === "string") {
    const m = asset.digest.match(/^sha256:([a-fA-F0-9]{64})$/);
    if (m) return { hash: m[1].toLowerCase(), source: "github-digest" };
  }
  if (asset && asset.checksumAsset) {
    try {
      const text = await fetchTextAsset(
        token && asset.checksumAsset.apiUrl ? asset.checksumAsset.apiUrl : asset.checksumAsset.browserDownloadUrl || asset.checksumAsset.apiUrl,
        token,
      );
      const hash = parseChecksumText(text, asset.name);
      if (hash) return { hash, source: "sha256-sidecar" };
    } catch (err) {
      console.warn("[Updater] Could not fetch checksum file:", err.message);
    }
  }
  return null;
}

async function verifyInstallerChecksum(filePath, asset, token) {
  const expected = await resolveExpectedSha256(asset, token);
  if (!expected) {
    console.warn("[Updater] No published SHA-256; continuing without verification.");
    return { verified: false, source: null };
  }
  const actual = await computeSha256(filePath);
  if (actual !== expected.hash) {
    throw new Error("Downloaded installer failed the SHA-256 integrity check and was discarded.");
  }
  return { verified: true, source: expected.source, hash: actual };
}

function getStatus() {
  const gh = getGitHubConfig();
  return {
    ...state,
    hasTokenConfigured: Boolean(gh.token),
    repoOwner: gh.owner,
    repoName: gh.repo,
  };
}

function checkForUpdates() {
  const gh = getGitHubConfig();
  const currentVersion = state.currentVersion;
  state.status = "CHECKING";
  state.error = null;

  return new Promise((resolve, reject) => {
    const url = `https://api.github.com/repos/${encodeURIComponent(gh.owner)}/${encodeURIComponent(gh.repo)}/releases/latest`;
    const headers = {
      Accept: "application/vnd.github+json",
      "User-Agent": "Sussex-PMS-Updater",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (gh.token) headers.Authorization = `Bearer ${gh.token}`;

    const req = https.get(url, { headers }, (res) => {
      let data = "";
      res.on("data", (chunk) => {
        data += chunk;
      });
      res.on("end", () => {
        state.lastCheckedAt = new Date().toISOString();
        if (res.statusCode === 401) {
          const err = new Error("GitHub authentication failed. Token is invalid or expired.");
          state.status = "ERROR";
          state.error = err.message;
          return reject(err);
        }
        if (res.statusCode === 404) {
          const err = new Error(
            `Repository ${gh.owner}/${gh.repo} not found or private. Configure a GitHub token with repo read access.`,
          );
          state.status = "ERROR";
          state.error = err.message;
          return reject(err);
        }
        if (res.statusCode === 403) {
          const err = new Error("GitHub API rate limit or access forbidden. Check token permissions.");
          state.status = "ERROR";
          state.error = err.message;
          return reject(err);
        }
        if (res.statusCode !== 200) {
          const err = new Error(`GitHub API error (HTTP ${res.statusCode}): ${data.slice(0, 150)}`);
          state.status = "ERROR";
          state.error = err.message;
          return reject(err);
        }
        try {
          const release = JSON.parse(data);
          const rawTag = release.tag_name || "";
          const remoteVersion = rawTag.replace(/^[vV]/, "");
          const isAvailable = isNewerVersion(remoteVersion, currentVersion);
          const targetAsset = findInstallerAsset(release.assets);
          const updateInfo = {
            tagName: rawTag,
            version: remoteVersion,
            releaseName: release.name || rawTag,
            releaseNotes: release.body || "No release notes provided.",
            publishedAt: release.published_at,
            htmlUrl: release.html_url,
            asset: targetAsset
              ? {
                  id: targetAsset.id,
                  name: targetAsset.name,
                  size: targetAsset.size,
                  apiUrl: targetAsset.url,
                  browserDownloadUrl: targetAsset.browser_download_url,
                  digest: targetAsset.digest || null,
                  checksumAsset: (() => {
                    const sidecar = findChecksumAsset(release.assets, targetAsset.name);
                    return sidecar
                      ? {
                          name: sidecar.name,
                          apiUrl: sidecar.url,
                          browserDownloadUrl: sidecar.browser_download_url,
                        }
                      : null;
                  })(),
                }
              : null,
          };
          state.updateInfo = updateInfo;
          state.status = isAvailable ? "AVAILABLE" : "UP_TO_DATE";
          resolve({
            updateAvailable: isAvailable,
            currentVersion,
            latestVersion: remoteVersion,
            updateInfo,
          });
        } catch (parseErr) {
          state.status = "ERROR";
          state.error = `Failed to parse release response: ${parseErr.message}`;
          reject(parseErr);
        }
      });
    });

    req.on("error", (err) => {
      state.status = "ERROR";
      state.error = `Network error connecting to GitHub: ${err.message}`;
      state.lastCheckedAt = new Date().toISOString();
      reject(err);
    });
    req.setTimeout(20000, () => {
      req.destroy();
      const timeoutErr = new Error("GitHub API request timed out.");
      state.status = "ERROR";
      state.error = timeoutErr.message;
      reject(timeoutErr);
    });
  });
}

function downloadReleaseAsset(assetApiUrl, targetFilePath, token, onProgress, expectedTotalBytes = 0) {
  return new Promise((resolve, reject) => {
    const initialHeaders = {
      "User-Agent": "Sussex-PMS-Updater",
      Accept: "application/octet-stream",
      "X-GitHub-Api-Version": "2022-11-28",
    };
    if (token) initialHeaders.Authorization = `Bearer ${token}`;

    const startDownload = (downloadUrl, headers) => {
      const client = downloadUrl.startsWith("https:") ? https : http;
      const req = client.get(downloadUrl, { headers }, (res) => {
        if (res.statusCode === 302 || res.statusCode === 301) {
          const redirectLocation = res.headers.location;
          if (!redirectLocation) return reject(new Error("Redirect location missing."));
          return startDownload(redirectLocation, { "User-Agent": "Sussex-PMS-Updater", Accept: "*/*" });
        }
        if (res.statusCode !== 200) {
          let errBody = "";
          res.on("data", (c) => {
            errBody += c;
          });
          res.on("end", () => reject(new Error(`Failed to download update (HTTP ${res.statusCode}): ${errBody.slice(0, 150)}`)));
          return;
        }

        const headerLen = parseInt(res.headers["content-length"] || "0", 10);
        const totalBytes = headerLen > 0 ? headerLen : expectedTotalBytes;
        let downloadedBytes = 0;
        let lastTime = Date.now();
        let lastDownloaded = 0;
        const fileStream = fs.createWriteStream(targetFilePath);
        activeFileStream = fileStream;

        res.on("data", (chunk) => {
          downloadedBytes += chunk.length;
          const now = Date.now();
          let speedKBps = state.progress.speedKBps;
          if (now - lastTime >= 500) {
            const timeDiffSec = (now - lastTime) / 1000;
            speedKBps = Math.round((downloadedBytes - lastDownloaded) / 1024 / timeDiffSec);
            lastTime = now;
            lastDownloaded = downloadedBytes;
          }
          const percent = totalBytes > 0 ? Math.min(100, Math.round((downloadedBytes / totalBytes) * 100)) : 0;
          const progressPayload = {
            percent,
            downloadedBytes,
            totalBytes,
            downloadedMB: (downloadedBytes / (1024 * 1024)).toFixed(1),
            totalMB: (totalBytes / (1024 * 1024)).toFixed(1),
            speedKBps,
          };
          state.progress = progressPayload;
          if (typeof onProgress === "function") onProgress(progressPayload);
        });

        res.pipe(fileStream);
        fileStream.on("finish", () => {
          fileStream.close(() => {
            activeFileStream = null;
            activeDownloadReq = null;
            resolve({ filePath: targetFilePath, totalBytes, downloadedBytes });
          });
        });
        fileStream.on("error", (err) => {
          activeFileStream = null;
          activeDownloadReq = null;
          try {
            fs.unlinkSync(targetFilePath);
          } catch {
            /* ignore */
          }
          reject(err);
        });
      });

      activeDownloadReq = req;
      req.on("error", (err) => {
        activeDownloadReq = null;
        try {
          fs.unlinkSync(targetFilePath);
        } catch {
          /* ignore */
        }
        reject(err);
      });
    };

    startDownload(assetApiUrl, initialHeaders);
  });
}

async function downloadUpdate(onProgress) {
  if (!state.updateInfo || !state.updateInfo.asset) {
    throw new Error("No update asset available. Check for updates first.");
  }
  const { token } = getGitHubConfig();
  const asset = state.updateInfo.asset;
  const updateDir = path.join(os.tmpdir(), "Sussex-PMS-Updates");
  fs.mkdirSync(updateDir, { recursive: true });
  const targetPath = path.join(updateDir, asset.name);

  state.status = "DOWNLOADING";
  state.progress = {
    percent: 0,
    downloadedBytes: 0,
    totalBytes: asset.size || 0,
    downloadedMB: "0.0",
    totalMB: ((asset.size || 0) / (1024 * 1024)).toFixed(1),
    speedKBps: 0,
  };
  state.error = null;

  try {
    const downloadUrl = token && asset.apiUrl ? asset.apiUrl : asset.browserDownloadUrl || asset.apiUrl;
    const result = await downloadReleaseAsset(downloadUrl, targetPath, token, onProgress, asset.size || 0);
    try {
      await verifyInstallerChecksum(result.filePath, asset, token);
    } catch (verifyErr) {
      try {
        fs.unlinkSync(result.filePath);
      } catch {
        /* ignore */
      }
      throw verifyErr;
    }
    state.status = "READY_TO_INSTALL";
    state.downloadedFilePath = result.filePath;
    state.progress.percent = 100;
    return { success: true, filePath: result.filePath, fileSize: result.downloadedBytes };
  } catch (err) {
    state.status = "ERROR";
    state.error = `Download failed: ${err.message}`;
    throw err;
  }
}

function installUpdate() {
  const filePath = state.downloadedFilePath;
  if (!filePath || !fs.existsSync(filePath)) {
    throw new Error("Downloaded installer not found. Please download the update again.");
  }
  const child = spawn(filePath, [], { detached: true, stdio: "ignore", windowsHide: false });
  child.unref();
  setTimeout(async () => {
    try {
      await quitApp();
    } catch {
      process.exit(0);
    }
  }, 1200);
  return { success: true, message: "Installer launched. Sussex PMS will close to finish the update." };
}

function cancelDownload() {
  if (activeDownloadReq) {
    try {
      activeDownloadReq.destroy();
    } catch {
      /* ignore */
    }
    activeDownloadReq = null;
  }
  if (activeFileStream) {
    try {
      activeFileStream.close();
    } catch {
      /* ignore */
    }
    activeFileStream = null;
  }
  if (state.status === "DOWNLOADING") {
    state.status = state.updateInfo ? "AVAILABLE" : "IDLE";
  }
  return { success: true };
}

module.exports = {
  configure,
  getStatus,
  checkForUpdates,
  downloadUpdate,
  installUpdate,
  cancelDownload,
  isNewerVersion,
  getGitHubConfig,
};
