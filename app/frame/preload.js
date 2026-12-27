// Kural's page and nothing else gets this: calls to the frame, its events, and the line to the host (protocol/README.md).
const { contextBridge, ipcRenderer, webUtils } = require("electron"); const ears = new Set();
ipcRenderer.on("kural:event", (_, name, args) => { for (const f of ears) f(name, args); });
ipcRenderer.on("kural:port", (e) => window.postMessage("kural-host", "*", e.ports));
contextBridge.exposeInMainWorld("kural", { platform: process.platform, frame: { pathOf: (file) => webUtils.getPathForFile(file) /* a folder dropped on the page */, call: (name, args) => ipcRenderer.invoke("kural:call", String(name), args || {}), on: (f) => { ears.add(f); return () => ears.delete(f); } } });
window.addEventListener("DOMContentLoaded", () => ipcRenderer.send("kural:page"));     // its scripts have run: now it can take the port
