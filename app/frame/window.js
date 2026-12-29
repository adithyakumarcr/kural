// The one OS window of Kural and the views in it. Knows nothing of VS Code: facade.js makes its workbenches into views here.
//
//   bottom   page       Kural's own page, the whole window. Transparent where a native view stands
//            workbench  the project he looks at (the others are hidden and go on working)
//            preview    the app of the project
//   While the page is lifted (ui.lift: a menu, a list, Settings) it is moved to the top; everything below stays visible through it.
const EE = require("events");

// Electron draws the shadow of a window without a title bar itself. Without a compositor (a bare window manager) it is a light line instead
const SHADOW = process.platform !== "linux" || !!process.env.WAYLAND_DISPLAY || /gnome|kde|unity|cinnamon|xfce|mate|pantheon|budgie|deepin|cosmic/i.test(process.env.XDG_CURRENT_DESKTOP || "");

/** The three buttons of a Mac in the middle of Kural's bar, as VS Code places them in its own: h is how high the bar is, in the window's pixels. */
const lights = (h, release) => { const size = parseInt(release) >= 25 ? 14 : 16, y = Math.max(0, Math.floor((h - size) / 2)); return { x: Math.min(y + 1, 14), y }; };

class FrameWindow extends EE {
  constructor(electron, { bounds, bg = "#171a1c", icon, title = "Kural 2", pagePreferences = {} }) {
    super(); this.electron = electron; this.setMaxListeners(100);
    // BrowserWindow and not BaseWindow: VS Code asks BrowserWindow.getFocusedWindow() and app events that BaseWindow doesn't have.
    // Its own page stays empty; Kural's page is a view of its own, because only a view can be moved above the workbench.
    this.win = new electron.BrowserWindow({ width: 1440, height: 900, minWidth: 720, minHeight: 480, ...bounds, title, icon, show: false, backgroundColor: bg, autoHideMenuBar: true, hasShadow: SHADOW,
      ...(process.platform === "darwin" ? { titleBarStyle: "hidden" } : { frame: false }), webPreferences: { sandbox: true, contextIsolation: true, spellcheck: false } });      // (else Chromium fetches a dictionary at the first start)
    this.win.setMenuBarVisibility(false);
    this.page = new electron.WebContentsView({ webPreferences: { transparent: true, sandbox: true, contextIsolation: true, nodeIntegration: false, spellcheck: false, ...pagePreferences } });
    this.page.setBackgroundColor("#00000000"); this.win.contentView.addChildView(this.page);
    this.views = new Map(); this.zoom = 1; this.lifted = false; this.before = null; this.focused = this.from = null;   // focused: the view that has, or had last, the keyboard. from: the one his press into the page took it from
    this._track(this.page); this._fit(); this.bar = 40; this._lights();
    // The window's "resize" comes before its contents are laid out: with maximise and full screen on Linux it still tells the size from before.
    // The contents say it themselves when they have the new one. And once more a moment later, for a system that says it another way
    let later = 0; const fit = () => { this._fit(); clearTimeout(later); later = setTimeout(() => this._fit(), 250); }; this.win.contentView.on("bounds-changed", fit);
    for (const e of ["resize", "maximize", "unmaximize", "restore", "enter-full-screen", "leave-full-screen"]) this.win.on(e, fit);
    // The window gets the keyboard back: to the view that had it, not to the empty page of the window.
    this.win.on("focus", () => { if (this.focused === this.page) this.from = null; this._giveFocus(); });
  }
  get wc() { return this.page.webContents; }
  _track(view) { const wc = view.webContents; wc.on("focus", () => {
    // VS Code may focus a page that is hidden, or lies under the lifted page: the keyboard goes back to where it belongs
    if (view !== this.page && (this.lifted || !this.views.get(view)?.shown)) return void setImmediate(() => !this.win.isDestroyed() && this.win.isFocused() && this._giveFocus());
    if (this.focused !== view) { this.from = view === this.page ? this.focused : null; this.focused = view; this.emit("view-focus", view); } }); }
  _fit() { if (this.win.isDestroyed()) return; const [width, height] = this.win.getContentSize(); if (this.size?.[0] === width && this.size[1] === height) return; this.size = [width, height]; this.page.setBounds({ x: 0, y: 0, width, height }); this.emit("size"); }
  _giveFocus() { const v = this.lifted ? this.page : this._usable(this.focused) || this.page; if (!v.webContents.isDestroyed()) v.webContents.focus(); }
  _usable(v) { return v && !v.webContents.isDestroyed() && (v === this.page || this.views.get(v)?.shown) ? v : null; }

  /** level: 1 workbench, 2 preview. Hidden until show(). */
  add(view, level) { this.views.set(view, { level, shown: false, rect: null }); view.setVisible(false); this.win.contentView.addChildView(view); this._track(view); this._raise(); }
  remove(view) { if (!this.views.delete(view)) return; try { this.win.contentView.removeChildView(view); } catch {} if (this.focused === view) { this.focused = null; if (this.win.isFocused()) this._giveFocus(); } if (this.before === view) this.before = null; }
  /** rect in CSS pixels of the page. The window counts its own: with the page zoomed one is `zoom` of the other (the size of the text is a setting of the page itself) */
  place(view, rect) { const s = this.views.get(view); if (!s || !rect) return; s.css = rect; this._place(view, s); }
  _place(view, s) { const z = this.zoom, n = (v) => Math.max(0, Math.round((+v || 0) * z)), c = s.css, x = n(c.x), y = n(c.y), r = { x, y, width: Math.max(0, n((+c.x || 0) + (+c.w || 0)) - x), height: Math.max(0, n((+c.y || 0) + (+c.h || 0)) - y) };   // both edges are rounded, so no gap opens beside it
    if (s.rect && ["x", "y", "width", "height"].every((k) => s.rect[k] === r[k])) return; s.rect = r; view.setBounds(r); }
  /** The zoom of the page: its own, and where the views stand. The page sends new places when it is laid out; until then the old ones count at the new size */
  setZoom(factor, bar = this.bar) { this.zoom = factor; this.bar = bar; this._lights(); if (!this.wc.isDestroyed()) this.wc.setZoomFactor(factor); for (const [view, s] of this.views) if (s.css) this._place(view, s); }
  /** bar: how high the title bar of the page is before the zoom. A sheet of the system comes out below it */
  _lights() { if (process.platform !== "darwin" || this.win.isDestroyed()) return; const h = Math.round(this.bar * this.zoom); this.win.setWindowButtonPosition(lights(h, require("os").release())); this.win.setSheetOffset(h); }
  isShown(view) { return !!this.views.get(view)?.shown; }
  hide(view) { const s = this.views.get(view); if (!s?.shown) return; s.shown = false; view.setVisible(false); if (this.before === view) this.before = null; if (this.focused === view) { this.focused = this.page; if (this.win.isFocused()) this.wc.focus(); } this.emit("shown"); }

  /** Shows a view. The one it takes the place of stays until the new one has drawn, so there is never an empty picture. -> ms */
  async show(view, { instead, focus = true } = {}) {
    const s = this.views.get(view); if (!s) return 0; const from = performance.now(), was = s.shown; s.shown = true; if (instead && instead !== view && this.views.has(instead)) this.views.get(instead).shown = false;
    // The new one begins below the old one: what it shows first is its last picture from before it was hidden. A view that is covered
    // completely doesn't draw, so it looks out by one line at the top until it has
    const kids = this.win.contentView.children, at = !was && instead && instead !== view && this.views.has(instead) && instead.getVisible() ? kids.indexOf(instead) : -1, under = at >= 0 && s.rect?.y > 0;
    if (under) { view.setBounds({ ...s.rect, y: s.rect.y - 1 }); this.win.contentView.addChildView(view, kids.indexOf(view) < at ? at - 1 : at) /* counted without the view itself */; view.setVisible(true); }
    else if (!was) { view.setVisible(true); this._raise(view); }
    if (focus && !this.lifted) { this.focused = view; if (this.win.isFocused()) view.webContents.focus(); }
    this.emit("shown");
    if (!was) await this._drawn(view); if (under && this.views.has(view)) { view.setBounds(s.rect); if (s.shown) this._raise(view); }
    if (instead && instead !== view && this.views.get(instead)?.shown === false) instead.setVisible(false);
    return performance.now() - from;
  }
  _drawn(view, n = 2) { return Promise.race([view.webContents.executeJavaScript(`new Promise(r=>{let n=${n};const f=()=>--n<0?r():requestAnimationFrame(f);f()})`, true).catch(() => {}), new Promise((r) => setTimeout(r, 400))]); }
  /** Puts the views into their order. Adding a view that is there already only moves it. */
  _raise(top) { const l = [...this.views].filter(([, s]) => s.shown).sort((a, b) => a[1].level - b[1].level || (a[0] === top) - (b[0] === top)).map(([v]) => v); if (this.lifted) l.push(this.page); for (const v of l) this.win.contentView.addChildView(v); }

  /** back: Esc closed what a press had opened, and that press took the keyboard out of the editor (native.js of the page): it goes back there. at: he closed it with a click on
      the view that stands there (its place as the page gave it): it gets the keyboard, whoever had it before. */
  lift(on, back, at) {
    if (on === this.lifted) return; this.lifted = on;
    if (on) { this.before = this._usable(this.focused); if (this.before !== this.page) this.from = null; this._raise(); this.focused = this.page; if (this.win.isFocused()) this.wc.focus(); }
    else { this._raise(); this.win.contentView.addChildView(this.page, 0); const v = this._under(at) || (back && this._usable(this.from)) || this._usable(this.before) || this.page; this.before = this.from = null; this.focused = v; if (this.win.isFocused()) v.webContents.focus(); }
    this.emit("lift", on);
  }
  _under(at) { if (!at) return null; const x = at.x + at.w / 2, y = at.y + at.h / 2; return [...this.views].filter(([v, { css: c }]) => c && this._usable(v) && x >= c.x && x <= c.x + c.w && y >= c.y && y <= c.y + c.h).sort((a, b) => b[1].level - a[1].level)[0]?.[0] || null; }
  /** The keyboard to a view (the page without one). It stays there when a list that is open now closes. */
  keyboard(view = this.page) { if (!this._usable(view)) return; this.from = null; if (this.lifted) this.before = view; else this.focused = view; if (!this.win.isFocused()) return; if (!this.lifted || view === this.page) view.webContents.focus(); }
  front() { const w = this.win; if (w.isMinimized()) w.restore(); if (!w.isVisible()) w.show(); w.focus(); w.moveTop(); }
}
module.exports = { FrameWindow, lights };
