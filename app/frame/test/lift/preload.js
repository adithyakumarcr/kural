const { contextBridge, ipcRenderer } = require("electron"); contextBridge.exposeInMainWorld("kural", { lift: (on) => ipcRenderer.send("lift", on), sw: () => ipcRenderer.invoke("switch") });
