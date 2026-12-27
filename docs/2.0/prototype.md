# Kural 2.0 prototype: several VS Codes in one window (24 Dec 2026)
Throwaway test code, not for release. Linux only (Xvfb, no graphics card), VSCodium 1.140.06880.

**Result:** 3 workbenches in 1 OS window. Chat/Code switch 64 ms average (n=50, max 121). Project switch 86 ms average (n=50, max 183). First opening of a third project's Code 2.0 s. Whole app about 1.4 GB (PSS) with three small projects. A hidden project's terminal kept counting.
**Known bug:** hidden projects still report `window.state.focused = true` (nativeHostMainService.ts:107-119).
**Not tested:** Mac, Windows, Wayland, extensions from the store, dead keys/IME, drag and drop, quitting with unsaved files in a hidden project.

## How to repeat
1. Unpack VSCodium 1.140.06880. In `resources/app/out/mainImpl.js` add at the very top:
   `import{createRequire as __kcr}from"module";__kcr(import.meta.url)("<path>/frame.cjs");`
2. In the same file, replace the one `new <x>.BrowserWindow(<opts>)` that follows `"code/willCreateCodeBrowserWindow"` with `globalThis.__kuralWin(<opts>)`.
3. Put a `shell.html` in a folder, set `KURAL_SHELL=<path>/shell.html`, start codium with a test `--user-data-dir`.
4. Control it on http://127.0.0.1:9556: `/state`, `/switch?i=0`, `/form?f=chat|code`, `/bench`.
All window lookups must be overridden (`getAllWindows`, `getFocusedWindow`, `fromWebContents`): without `getAllWindows`, VS Code blocks its own page (app.ts:384).

## frame.cjs
```js
// Prototype: Kural owns ONE OS window. Its own page is the shell; every project is a full VS Code workbench view on top.
const electron = require("electron"); const { BrowserWindow, WebContentsView } = electron;
const EE = require("events"), http = require("http"), fs = require("fs");
const SHELL = process.env.KURAL_SHELL; let rect = { x: 8, y: 44, r: 388, b: 8 };
let frame = null, active = null, shown = true; const all = []; const created = { os: 0 };
electron.app.on("browser-window-created", () => created.os++);
const o = { gf: BrowserWindow.getFocusedWindow, fw: BrowserWindow.fromWebContents, ga: BrowserWindow.getAllWindows };
const layout = () => { const [w, h] = frame.getContentSize(); for (const f of all) f.view.setBounds({ x: rect.x, y: rect.y, width: w - rect.x - rect.r, height: h - rect.y - rect.b }); };
function activate(f) { if (active === f || f.dead) return; const p = active; active = f; f.view.setVisible(shown); for (const g of all) if (g !== f && !g.dead) g.view.setVisible(false); f.wc.focus(); if (p) p.em.emit("blur", {}); f.em.emit("focus", {}); }
function kill(f) { if (f.dead) return; f.dead = true; frame.contentView.removeChildView(f.view); if (!f.wc.isDestroyed()) f.wc.close(); all.splice(all.indexOf(f), 1); if (active === f) { active = null; if (all.length) activate(all[all.length - 1]); } f.em.emit("closed"); }
globalThis.__kuralWin = (options) => {
  if (!frame) {
    frame = new BrowserWindow({ width: 1440, height: 810, x: 0, y: 0, frame: false, show: true, webPreferences: { sandbox: true } });
    frame.loadURL("http://127.0.0.1:9556/ui/shell.html"); frame.on("resize", layout);
    frame.on("focus", (e) => active && active.em.emit("focus", e)); frame.on("blur", (e) => active && active.em.emit("blur", e));
  }
  const view = new WebContentsView({ webPreferences: { ...options.webPreferences, backgroundThrottling: false } }); const wc = view.webContents;
  if (view.setBorderRadius) view.setBorderRadius(+process.env.KURAL_RADIUS || 0);
  const f = { view, wc, em: new EE(), dead: false, id: 1000 + wc.id }; f.em.setMaxListeners(100); frame.contentView.addChildView(view); all.push(f); layout();
  const own = { get webContents() { return wc; }, get id() { return f.id; }, get contentView() { return view; },
    loadURL: (...a) => wc.loadURL(...a), isDestroyed: () => f.dead, destroy: () => kill(f),
    close: () => { let no = false; f.em.emit("close", { preventDefault() { no = true; } }); if (!no) kill(f); },
    show: () => activate(f), showInactive() {}, hide() {}, focus: () => activate(f), setBounds() {}, maximize() {},
    isVisible: () => !f.dead && active === f, isFocused: () => active === f && frame.isFocused() };
  for (const m of ["on", "once", "off", "addListener", "removeListener", "emit", "listenerCount"]) own[m] = (...a) => f.em[m](...a);
  f.facade = new Proxy(Object.create(BrowserWindow.prototype), { get(_, p) { if (p in own) return own[p]; const v = Reflect.get(frame, p, frame); return typeof v === "function" ? v.bind(frame) : v; }, set(_, p, v) { return true; } });
  activate(f); return f.facade;
};
BrowserWindow.getFocusedWindow = () => { const w = o.gf.call(BrowserWindow); return w && w === frame ? (active && active.facade) : w; };
BrowserWindow.fromWebContents = (wc) => { const f = all.find((x) => x.wc === wc || x.wc.id === wc.id); return f ? f.facade : o.fw.call(BrowserWindow, wc); };
BrowserWindow.getAllWindows = () => [...all.map((f) => f.facade), ...o.ga.call(BrowserWindow).filter((w) => w !== frame)];
const js = (f, s) => f.wc.executeJavaScript(s);
http.createServer(async (q, r) => {
  const u = new URL(q.url, "http://x"), g = (k) => u.searchParams.get(k); let out = "ok";
  try {
    if (u.pathname.startsWith("/ui/")) { const f = require("path").join(require("path").dirname(SHELL), require("path").basename(u.pathname)); r.setHeader("content-type", /svg$/.test(f) ? "image/svg+xml" : /html$/.test(f) ? "text/html; charset=utf-8" : /css$/.test(f) ? "text/css" : "application/octet-stream"); return r.end(fs.readFileSync(f)); }
    if (u.pathname === "/state") out = { osWindowsCreated: created.os, osNow: electron.BaseWindow.getAllWindows().length, views: await Promise.all(all.map(async (f) => ({ title: f.wc.getTitle(), visible: f.view.getVisible(), pid: f.wc.getOSProcessId(), origin: await js(f, "performance.timeOrigin") }))) };
    else if (u.pathname === "/bench") { const t = []; for (let i = 1; i <= 50; i++) { const f = all[i % all.length], a = process.hrtime.bigint(); activate(f); await js(f, "new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))"); t.push(Number(process.hrtime.bigint() - a) / 1e6); } t.sort((a, b) => a - b); out = { n: t.length, avg: t.reduce((a, b) => a + b) / t.length, p95: t[Math.floor(t.length * .95)], max: t[t.length - 1] }; }
    else if (u.pathname === "/switch") activate(all[+g("i")]);
    else if (u.pathname === "/form") { // Chat form hides the workbench views (they keep running); Code form shows the active one
      const a = process.hrtime.bigint(); shown = g("f") === "code"; if (active) active.view.setVisible(shown);
      await frame.webContents.executeJavaScript(`window.setForm&&setForm(${JSON.stringify(g("f"))});new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))`); out = Number(process.hrtime.bigint() - a) / 1e6; }
    else if (u.pathname === "/rect") { rect = { ...rect, ...JSON.parse(g("r")) }; layout(); }
    else if (u.pathname === "/shell") out = await frame.webContents.executeJavaScript(decodeURIComponent(g("js")));
    else if (u.pathname === "/js") out = await js(active, g("js"));
    else if (u.pathname === "/key") { const k = { keyCode: g("k"), modifiers: (g("m") || "").split(",").filter(Boolean) }; active.wc.focus(); active.wc.sendInputEvent({ type: "keyDown", ...k }); if (g("k").length === 1 && !g("m")) active.wc.sendInputEvent({ type: "char", keyCode: g("k") }); active.wc.sendInputEvent({ type: "keyUp", ...k }); }
    else if (u.pathname === "/type") { active.wc.focus(); for (const c of g("t")) active.wc.sendInputEvent({ type: "char", keyCode: c }); }
    else if (u.pathname === "/procs") out = electron.app.getAppMetrics().map((m) => ({ type: m.type, name: m.name || m.serviceName, mb: Math.round(m.memory.workingSetSize / 1024) }));
  } catch (e) { out = { error: String(e.stack || e) }; }
  r.end(JSON.stringify(out, null, 1));
}).listen(9556, "127.0.0.1");
```

The colours and the logo that stood here are replaced by `demo/src/colors.js` and the mark in `demo/src/parts/icons.js`.
