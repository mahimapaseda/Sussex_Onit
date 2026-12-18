const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("sussexPms", {
  updater: {
    status: () => ipcRenderer.invoke("updater:status"),
    check: () => ipcRenderer.invoke("updater:check"),
    download: () => ipcRenderer.invoke("updater:download"),
    install: () => ipcRenderer.invoke("updater:install"),
    cancel: () => ipcRenderer.invoke("updater:cancel"),
    onProgress: (cb) => {
      const handler = (_event, payload) => cb(payload);
      ipcRenderer.on("updater:progress", handler);
      return () => ipcRenderer.removeListener("updater:progress", handler);
    },
  },
});
