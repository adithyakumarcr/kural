// VS Code's CodeWindow wants a BrowserWindow. It gets an object that behaves like one: page, focus, visibility and closing are the
// view's, size and full screen are the window's. One OS window, however many workbenches (docs/2.0/vscode-base.md, section 6).
const EE = require("events"), hang = require("./hang");

/** gone(f): a workbench was closed. wanted(f): something in it asks to be seen. focused(on): another one has the focus now, or none. */
module.exports = function facades(electron, frame, { gone, wanted, focused = () => {}, log = () => {} }) {
  const { BrowserWindow, WebContentsView, dialog, Menu, app } = electron, win = frame.win, all = new Map();   // id -> f
  let active = null, focusedOne = null;                                             // active: the workbench on screen. focusedOne: who was told that it has the focus
  const real = { focused: BrowserWindow.getFocusedWindow, of: BrowserWindow.fromWebContents, all: BrowserWindow.getAllWindows, id: BrowserWindow.fromId };

  // A workbench has the focus while it is on screen and the window has it, also when the keyboard is in the chat beside it. A hidden one never.
  function focus() {
    const now = active && !active.dead && frame.isShown(active.view) && win.isFocused() ? active : null; if (now === focusedOne) return; const was = focusedOne; focusedOne = now;
    for (const [f, name] of [[was, "blur"], [now, "focus"]]) if (f && !f.dead) { f.em.emit(name, {}); app.emit(`browser-window-${name}`, {}, f.window); }
    focused(!!now);
  }
  frame.on("shown", focus); win.on("focus", focus); win.on("blur", focus);

  function kill(f) { if (f.dead) return; f.dead = true; frame.remove(f.view); all.delete(f.id); if (active === f) active = null; focus(); if (!f.wc.isDestroyed()) f.wc.close(); f.em.emit("closed"); gone(f); }

  function create(options) {
    const view = new WebContentsView({ webPreferences: { ...options.webPreferences, backgroundThrottling: false } }), wc = view.webContents, f = { view, wc, em: new EE(), dead: false, id: 100000 + wc.id };
    if (options.backgroundColor) view.setBackgroundColor(options.backgroundColor); f.em.setMaxListeners(200); frame.add(view, 1); all.set(f.id, f);
    wc.once("destroyed", () => kill(f));
    // It crashed or hangs: it goes, and Kural's page has "Open it again". VS Code hears only that it is closed, or it would ask in a bare box of the system. His unsaved text is in its backup
    wc.on("render-process-gone", (_, d) => { if (f.dead) return; log(`code ${f.project}: its page stopped (${d?.reason})`); kill(f); }); hang(wc, "code", log, { after: 20000 });
    const own = {
      id: f.id, webContents: wc, contentView: view, loadURL: (...a) => wc.loadURL(...a), loadFile: (...a) => wc.loadFile(...a), reload: () => wc.reload(), capturePage: (...a) => wc.capturePage(...a), getTitle: () => f.title || wc.getTitle(), setTitle(t) { f.title = t; },
      isDestroyed: () => f.dead, destroy: () => kill(f), close() { let no = false; f.em.emit("close", { preventDefault() { no = true; } }); if (!no) kill(f); },
      // Show and focus are wishes: which project is on screen is decided by Kural's page
      show: () => wanted(f), showInactive() {}, hide() {}, moveTop: () => wanted(f), focus: () => (active === f && frame.isShown(view) ? !frame.lifted && win.isFocused() && wc.focus() : wanted(f)),
      isVisible: () => !f.dead /* VS Code shows a window that is invisible for too long, with its developer tools */, isFocused: () => focusedOne === f, setDocumentEdited(on) { f.edited = !!on; }, isDocumentEdited: () => !!f.edited /* on a Mac VS Code keeps in its window whether something is unsaved */, setBackgroundColor: (c) => view.setBackgroundColor(c), getChildWindows: () => [], getParentWindow: () => null,
      minimize: () => win.minimize(), maximize() {}, unmaximize() {}, restore: () => win.isMinimized() && win.restore(), setFullScreen: (on) => win.setFullScreen(on), setSimpleFullScreen: (on) => win.setSimpleFullScreen(on), flashFrame: (on) => win.flashFrame(on), setProgressBar: (...a) => win.setProgressBar(...a), setOverlayIcon: (...a) => win.setOverlayIcon?.(...a),
    };
    for (const m of ["on", "once", "off", "addListener", "removeListener", "removeAllListeners", "emit", "listenerCount"]) own[m] = (...a) => { const r = f.em[m](...a); return r === f.em ? f.window : r; };
    // Everything else: questions are answered by the window, orders to it (its size, its menu bar, its buttons ...) are nobody's business but the frame's
    f.window = new Proxy(Object.create(BrowserWindow.prototype), { get(_, p) { if (Object.hasOwn(own, p)) return own[p]; if (typeof p === "string" && /^(set|add|remove|un)[A-Z]/.test(p)) return () => {}; if (win.isDestroyed()) return undefined; const v = Reflect.get(win, p, win); return typeof v === "function" ? v.bind(win) : v; }, set: () => true, has: (_, p) => p in own || p in win });
    for (const e of ["maximize", "unmaximize", "enter-full-screen", "leave-full-screen", "minimize", "restore"]) { const h = (...a) => !f.dead && f.em.emit(e, ...a); win.on(e, h); f.em.once("closed", () => !win.isDestroyed() && win.off(e, h)); }
    return f;
  }
  async function show(f, opt) { const was = active; active = f; const ms = await frame.show(f.view, { ...opt, instead: was?.view }); return ms; }
  const hide = () => { if (active) frame.hide(active.view); };

  // Whoever looks for windows finds the workbenches, and never the frame itself
  const byContents = (wc) => { for (const f of all.values()) if (f.wc === wc || f.wc.id === wc?.id) return f; };
  BrowserWindow.getFocusedWindow = () => { const w = real.focused.call(BrowserWindow); return w === win ? focusedOne?.window || null : w; };
  BrowserWindow.fromWebContents = (wc) => byContents(wc)?.window || (wc === frame.wc ? null : real.of.call(BrowserWindow, wc));
  BrowserWindow.getAllWindows = () => [...[...all.values()].map((f) => f.window), ...real.all.call(BrowserWindow).filter((w) => w !== win)];
  BrowserWindow.fromId = (id) => all.get(id)?.window || real.id.call(BrowserWindow, id);

  // Dialogs belong to the real window. The question of a project he doesn't see says which one it is
  const find = (w) => { for (const f of all.values()) if (f.window === w) return f; };
  for (const name of ["showMessageBox", "showMessageBoxSync", "showOpenDialog", "showOpenDialogSync", "showSaveDialog", "showSaveDialogSync"]) {
    const old = dialog[name].bind(dialog); dialog[name] = (w, o) => { const f = find(w); if (!f) return o === undefined ? old(w) : old(w, o); return old(win, name.startsWith("showMessageBox") && !frame.isShown(f.view) && f.name ? { ...o, detail: `${o.detail ? o.detail + "\n\n" : ""}Project: ${f.name}` } : o); };
  }
  // A native menu gets the place in the page that asks for it; the window needs its own place
  const popup = Menu.prototype.popup; Menu.prototype.popup = function (o = {}) { const w = real.focused.call(BrowserWindow), f = find(o.window) || (w === win && !o.window ? focusedOne : null); if (!f || frame.focused !== f.view) return popup.call(this, find(o.window) ? { ...o, window: win } : o);
    const b = f.view.getBounds(); return popup.call(this, { ...o, window: win, ...(o.x === undefined ? {} : { x: Math.round(o.x + b.x), y: Math.round(o.y + b.y) }) }); };

  return { create, show, hide, kill, all, get active() { return active; }, set active(f) { active = f; }, focus };
};
