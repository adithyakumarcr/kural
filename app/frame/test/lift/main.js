// The proof that Kural's page can be the overlay: plain Electron with ../../window.js, no VS Code. Driven by ../lift.mjs over CDP and xdotool.
const electron = require("electron"), path = require("path"), { FrameWindow } = require(path.join(process.env.KURAL_APP, "frame/window.js"));
electron.app.setPath("userData", process.env.KURAL_LIFT_DATA);
electron.app.whenReady().then(async () => {
  const f = (globalThis.f = new FrameWindow(electron, { bounds: { x: 0, y: 0, width: 1200, height: 800 }, pagePreferences: { preload: path.join(__dirname, "preload.js") } })), { ipcMain, WebContentsView } = electron;
  ipcMain.on("lift", (_, on) => f.lift(on));
  const mk = (n, c) => { const v = new WebContentsView({ webPreferences: { sandbox: true, backgroundThrottling: false } }); v.webContents.loadFile(path.join(__dirname, "code.html"), { query: { n, c } }); f.add(v, 1); f.place(v, { x: 300, y: 40, w: 900, h: 760 }); return v; };
  const a = mk("A", "#1f3a5f"), b = mk("B", "#4a2f5f"); let cur = a;
  ipcMain.handle("switch", async () => { const to = cur === a ? b : a, was = cur; cur = to; return f.show(to, { instead: was }); });
  await f.wc.loadFile(path.join(__dirname, "page.html")); f.win.show(); await f.show(a);
});
electron.app.on("window-all-closed", () => electron.app.quit());
