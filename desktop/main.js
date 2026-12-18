const { app, BrowserWindow, Menu, shell, dialog, ipcMain } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const updater = require("./updater");

let serverProc = null;
let win = null;

const resDir = app.isPackaged ? process.resourcesPath : path.join(__dirname, "build-resources");
const serverDir = path.join(resDir, "server");
const seedDir = path.join(resDir, "seed");
const seedDb = path.join(seedDir, "payroll.db");
const seedVersionFile = path.join(seedDir, "seed-version.txt");

function readVersion(filePath) {
  try {
    return fs.readFileSync(filePath, "utf8").trim();
  } catch {
    return "";
  }
}

/** Compare dotted versions like 2.0.6 > 2.0.5. Empty/invalid sorts as oldest. */
function versionNewer(a, b) {
  if (!a) return false;
  if (!b) return true;
  const pa = a.split(".").map((x) => parseInt(x, 10) || 0);
  const pb = b.split(".").map((x) => parseInt(x, 10) || 0);
  const n = Math.max(pa.length, pb.length);
  for (let i = 0; i < n; i++) {
    const da = pa[i] || 0;
    const db = pb[i] || 0;
    if (da > db) return true;
    if (da < db) return false;
  }
  return false;
}

const SPLASH =
  "data:text/html;charset=utf-8," +
  encodeURIComponent(
    `<body style="margin:0;font-family:Segoe UI,sans-serif;background:#0f2a43;color:#fff;display:flex;align-items:center;justify-content:center;height:100vh">
     <div style="text-align:center"><div style="font-size:34px;font-weight:700">Sussex PMS</div>
     <div id="m" style="margin-top:14px;opacity:.8">Starting...</div></div></body>`,
  );

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, "127.0.0.1", () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on("error", reject);
  });
}

function waitForServer(port, timeoutMs = 60000) {
  const start = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get({ host: "127.0.0.1", port, path: "/login", timeout: 2000 }, (res) => {
        res.resume();
        resolve();
      });
      req.on("error", retry);
      req.on("timeout", () => {
        req.destroy();
        retry();
      });
    };
    const retry = () => {
      if (Date.now() - start > timeoutMs) reject(new Error("The Sussex PMS server did not start in time."));
      else setTimeout(tick, 400);
    };
    tick();
  });
}

function restoreModules() {
  // see prepare.mjs: node_modules ships as node_modules_ (electron-builder strips node_modules from extraResources)
  const shipped = path.join(serverDir, "node_modules_");
  const real = path.join(serverDir, "node_modules");
  if (!fs.existsSync(real) && fs.existsSync(shipped)) fs.renameSync(shipped, real);
}

function sqliteLooksHealthy(dbPath) {
  try {
    const { DatabaseSync } = require("node:sqlite");
    const db = new DatabaseSync(dbPath, { readOnly: true });
    try {
      const ic = db.prepare("PRAGMA integrity_check").get();
      if (!ic || ic.integrity_check !== "ok") return false;
      const users = db.prepare("SELECT COUNT(*) AS c FROM users").get();
      return Number(users?.c ?? 0) > 0;
    } finally {
      db.close();
    }
  } catch {
    return false;
  }
}

async function installSeedCopy(dbPath, bundledVersion, localVersionPath) {
  const seedStat = await fs.promises.stat(seedDb);
  const tmp = dbPath + ".partial";
  try {
    await fs.promises.unlink(tmp);
  } catch {
    /* ignore */
  }
  await fs.promises.copyFile(seedDb, tmp);
  const tmpStat = await fs.promises.stat(tmp);
  if (tmpStat.size !== seedStat.size || tmpStat.size < 1024 * 1024) {
    try {
      await fs.promises.unlink(tmp);
    } catch {
      /* ignore */
    }
    throw new Error(
      `Database copy incomplete (${tmpStat.size} of ${seedStat.size} bytes). Free disk space and try again.`,
    );
  }
  if (!sqliteLooksHealthy(tmp)) {
    try {
      await fs.promises.unlink(tmp);
    } catch {
      /* ignore */
    }
    throw new Error("Bundled database copy failed integrity check. Reinstall Sussex PMS.");
  }
  await fs.promises.rename(tmp, dbPath);
  await fs.promises.writeFile(localVersionPath, bundledVersion + "\n", "utf8");
}

async function ensureDatabase() {
  const dataDir = path.join(app.getPath("userData"), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "payroll.db");
  const localVersionPath = path.join(dataDir, "seed-version.txt");
  if (!fs.existsSync(seedDb)) throw new Error("Bundled database not found: " + seedDb);

  const bundledVersion = readVersion(seedVersionFile) || app.getVersion();
  const localVersion = readVersion(localVersionPath);
  const missing = !fs.existsSync(dbPath);
  const corrupt = !missing && !sqliteLooksHealthy(dbPath);
  // Also re-seed when the local file is the wrong size (incomplete prior copy that
  // still passed a stale seed-version.txt write, or a truncated AppData file).
  let sizeMismatch = false;
  if (!missing && fs.existsSync(seedDb)) {
    try {
      sizeMismatch = fs.statSync(dbPath).size !== fs.statSync(seedDb).size;
    } catch {
      sizeMismatch = true;
    }
  }
  // Upgrade path: older installs kept a first-run DB forever. Refresh when the
  // installer ships a newer seed (e.g. remigrated ReadyPay history).
  const needsRefresh =
    missing || corrupt || sizeMismatch || versionNewer(bundledVersion, localVersion);

  if (needsRefresh) {
    if (!missing) {
      const stamp = new Date().toISOString().replace(/[:.]/g, "-");
      const backup = path.join(dataDir, corrupt ? `payroll.db.corrupt-${stamp}` : `payroll.db.bak-${stamp}`);
      try {
        await fs.promises.rename(dbPath, backup);
      } catch {
        await fs.promises.copyFile(dbPath, backup);
        await fs.promises.unlink(dbPath);
      }
      // Keep only the latest backup/corrupt copy to avoid filling AppData.
      for (const name of await fs.promises.readdir(dataDir)) {
        if (
          (name.startsWith("payroll.db.bak-") || name.startsWith("payroll.db.corrupt-")) &&
          path.join(dataDir, name) !== backup
        ) {
          try {
            await fs.promises.unlink(path.join(dataDir, name));
          } catch {
            /* ignore */
          }
        }
      }
    }
    await installSeedCopy(dbPath, bundledVersion, localVersionPath);
  }
  return dbPath;
}

async function startServer(dbPath) {
  const port = await freePort();
  serverProc = spawn(process.execPath, ["server.js"], {
    cwd: serverDir,
    windowsHide: true,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: "1",
      NODE_ENV: "production",
      PORT: String(port),
      HOSTNAME: "127.0.0.1",
      PAYROLL_DB_PATH: dbPath,
      NODE_NO_WARNINGS: "1",
    },
    stdio: "ignore",
  });
  serverProc.on("exit", (code) => {
    serverProc = null;
    if (!app.isQuitting && code) {
      dialog.showErrorBox("Sussex PMS", "The background server stopped unexpectedly (code " + code + ").");
      app.quit();
    }
  });
  await waitForServer(port);
  return port;
}

function stopServer() {
  if (serverProc) {
    try {
      serverProc.kill();
    } catch {
      /* ignore */
    }
    serverProc = null;
  }
}

function wireUpdater() {
  updater.configure({
    currentVersion: app.getVersion(),
    tokenPaths: [
      path.join(resDir, "github-token.txt"),
      path.join(app.getPath("userData"), "github-token.txt"),
    ],
    quitApp: async () => {
      app.isQuitting = true;
      stopServer();
      app.quit();
    },
  });

  ipcMain.handle("updater:status", () => updater.getStatus());
  ipcMain.handle("updater:check", async () => updater.checkForUpdates());
  ipcMain.handle("updater:download", async (event) => {
    return updater.downloadUpdate((prog) => {
      try {
        event.sender.send("updater:progress", prog);
      } catch {
        /* ignore */
      }
    });
  });
  ipcMain.handle("updater:install", () => updater.installUpdate());
  ipcMain.handle("updater:cancel", () => updater.cancelDownload());
}

async function promptAndInstallUpdate(result) {
  if (!result?.updateAvailable || !result.updateInfo?.asset) return;
  const ver = result.latestVersion;
  const choice = await dialog.showMessageBox(win, {
    type: "info",
    title: "Update available",
    message: `Sussex PMS ${ver} is available`,
    detail: (result.updateInfo.releaseNotes || "").slice(0, 1200) || "A newer installer is ready on GitHub Releases.",
    buttons: ["Download & install", "Later"],
    defaultId: 0,
    cancelId: 1,
  });
  if (choice.response !== 0) return;
  try {
    await updater.downloadUpdate((prog) => {
      if (win && !win.isDestroyed()) {
        win.setProgressBar(Math.min(1, (prog.percent || 0) / 100));
        win.setTitle(`Sussex PMS — downloading update ${prog.percent || 0}%`);
      }
    });
    if (win && !win.isDestroyed()) {
      win.setProgressBar(-1);
      win.setTitle("Sussex PMS");
    }
    const install = await dialog.showMessageBox(win, {
      type: "question",
      title: "Install update",
      message: `Version ${ver} downloaded. Install now?`,
      detail: "Sussex PMS will close so the installer can replace the app files.",
      buttons: ["Install now", "Cancel"],
      defaultId: 0,
      cancelId: 1,
    });
    if (install.response === 0) updater.installUpdate();
  } catch (err) {
    if (win && !win.isDestroyed()) {
      win.setProgressBar(-1);
      win.setTitle("Sussex PMS");
    }
    dialog.showErrorBox("Update failed", String(err && err.message ? err.message : err));
  }
}

async function checkForUpdatesInteractive() {
  try {
    const result = await updater.checkForUpdates();
    if (!result.updateAvailable) {
      await dialog.showMessageBox(win, {
        type: "info",
        title: "You're up to date",
        message: `Sussex PMS ${result.currentVersion} is the latest version.`,
        buttons: ["OK"],
      });
      return;
    }
    await promptAndInstallUpdate(result);
  } catch (err) {
    dialog.showErrorBox("Could not check for updates", String(err && err.message ? err.message : err));
  }
}

function buildMenu() {
  const template = [
    {
      label: "Help",
      submenu: [
        {
          label: "Check for Updates…",
          click: () => {
            void checkForUpdatesInteractive();
          },
        },
        { type: "separator" },
        {
          label: "Open GitHub Releases",
          click: () => shell.openExternal("https://github.com/mahimapaseda/Sussex_Onit/releases"),
        },
        { type: "separator" },
        { role: "about", label: "About Sussex PMS" },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

async function main() {
  wireUpdater();
  buildMenu();
  win = new BrowserWindow({
    width: 1366,
    minWidth: 360,
    minHeight: 480,
    height: 860,
    show: false,
    title: "Sussex PMS",
    backgroundColor: "#0f2a43",
    autoHideMenuBar: false,
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      preload: path.join(__dirname, "preload.js"),
    },
  });
  win.maximize();
  win.show();
  win.loadURL(SPLASH);
  win.webContents.setWindowOpenHandler(({ url }) => {
    shell.openExternal(url);
    return { action: "deny" };
  });
  win.on("page-title-updated", (e) => e.preventDefault());

  try {
    restoreModules();
    const dbPath = await ensureDatabase();
    const port = await startServer(dbPath);
    await win.loadURL(`http://127.0.0.1:${port}/login`);
    setTimeout(() => {
      updater
        .checkForUpdates()
        .then((result) => {
          if (result.updateAvailable) void promptAndInstallUpdate(result);
        })
        .catch(() => {
          /* silent on startup */
        });
    }, 6000);
  } catch (err) {
    dialog.showErrorBox("Sussex PMS could not start", String(err && err.message ? err.message : err));
    app.quit();
  }
}

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  app.on("second-instance", () => {
    if (win) {
      if (win.isMinimized()) win.restore();
      win.focus();
    }
  });
  app.on("before-quit", () => {
    app.isQuitting = true;
    stopServer();
  });
  app.on("window-all-closed", () => app.quit());
  app.whenReady().then(main);
}
