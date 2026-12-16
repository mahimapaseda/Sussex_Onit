const { app, BrowserWindow, Menu, shell, dialog } = require("electron");
const { spawn } = require("node:child_process");
const fs = require("node:fs");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");

let serverProc = null;
let win = null;

const resDir = app.isPackaged ? process.resourcesPath : path.join(__dirname, "build-resources");
const serverDir = path.join(resDir, "server");
const seedDb = path.join(resDir, "seed", "payroll.db");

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

async function ensureDatabase() {
  const dataDir = path.join(app.getPath("userData"), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const dbPath = path.join(dataDir, "payroll.db");
  if (!fs.existsSync(dbPath)) {
    if (!fs.existsSync(seedDb)) throw new Error("Bundled database not found: " + seedDb);
    // copy to a temp name first so an interrupted copy never leaves a half database behind
    const tmp = dbPath + ".partial";
    await fs.promises.copyFile(seedDb, tmp);
    await fs.promises.rename(tmp, dbPath);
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

async function main() {
  Menu.setApplicationMenu(null);
  win = new BrowserWindow({
    width: 1366,
    minWidth: 360,
    minHeight: 480,
    height: 860,
    show: false,
    title: "Sussex PMS",
    backgroundColor: "#0f2a43",
    autoHideMenuBar: true,
    webPreferences: { contextIsolation: true, nodeIntegration: false, sandbox: true },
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
