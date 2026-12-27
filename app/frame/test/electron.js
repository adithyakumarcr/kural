// A stand-in for Electron: windows, views and menus that only remember. For the parts of the frame that differ on a Mac or on Windows.
const EE = require("events");
class Contents extends EE {
  constructor() { super(); this.id = ++Contents.n; this.sent = []; this.loads = []; this.ipc = Object.assign(new EE(), { handle: (n, f) => (this.ipc[n] = f) }); }
  isDestroyed() { return false; } focus() { this.emit("focus"); } isFocused() { return false; } send(...a) { this.sent.push(a); } setZoomFactor() {} setZoomLevel() {} setWindowOpenHandler() {} close() { this.emit("destroyed"); } postMessage() {} sendInputEvent() {} getTitle() { return ""; }
  executeJavaScript() { return Promise.resolve(true); } loadURL(u) { this.loads.push(u); return Promise.resolve(); } isDevToolsOpened() { return false; } forcefullyCrashRenderer() { this.crashed = (this.crashed || 0) + 1; this.emit("render-process-gone", {}, { reason: "killed" }); }
  /** a key, as before-input-event has it -> was it stopped */
  key(o) { let no = false; this.emit("before-input-event", { preventDefault() { no = true; this.defaultPrevented = true; } }, { type: "keyDown", control: false, meta: false, alt: false, shift: false, ...o }); return no; }
}
Contents.n = 0;
class View extends EE { constructor() { super(); this.webContents = new Contents(); this.children = []; } setBackgroundColor() {} setBounds() {} getBounds() { return { x: 0, y: 40 }; } setVisible(v) { this.visible = v; } getVisible() { return !!this.visible; } addChildView(v) { this.children = [...this.children.filter((x) => x !== v), v]; } removeChildView(v) { this.children = this.children.filter((x) => x !== v); } }
class BrowserWindow extends EE {
  constructor(o) { super(); BrowserWindow.last = this; this.o = o; this.did = []; this.contentView = new View(); this.webContents = new Contents(); this.focused = this.visible = true; this.full = false; }
  static getFocusedWindow() { return BrowserWindow.last?.focused ? BrowserWindow.last : null; } static fromWebContents() { return null; } static getAllWindows() { return [BrowserWindow.last]; } static fromId() { return null; }
  isDestroyed() { return !!this.gone; } isFocused() { return this.focused; } isMinimized() { return false; } isMaximized() { return false; } isVisible() { return this.visible; } isFullScreen() { return this.full; } isDocumentEdited() { return false; } getContentSize() { return [1440, 900]; } getNormalBounds() { return {}; }
  setMenuBarVisibility() {} setTitle() {} setBackgroundColor() {} moveTop() {} focus() {} restore() {} maximize() {} setDocumentEdited() { this.did.push("edited"); } setWindowButtonPosition(p) { this.lights = p; } setSheetOffset(h) { this.sheet = h; }
  setFullScreen(on) { this.full = on; this.did.push(`full ${on}`); this.emit(on ? "enter-full-screen" : "leave-full-screen"); } show() { this.visible = true; this.emit("show"); } hide() { this.visible = false; this.did.push(`hide${this.full ? " in full screen" : ""}`); }
  close() { let no = false; this.emit("close", { preventDefault() { no = true; } }); if (!no) this.destroy(); } destroy() { this.gone = true; this.emit("closed"); }
}
// menus as Electron makes them: a template becomes items, a role is written small
class MenuItem { constructor(o) { if (o instanceof MenuItem) throw new Error("an item is no template"); Object.assign(this, { enabled: true, ...o }); if (this.role) this.role = this.role.toLowerCase(); if (this.submenu && !(this.submenu instanceof Menu)) this.submenu = Menu.buildFromTemplate(this.submenu); } }
class Menu { constructor() { this.items = []; } append(i) { this.insert(this.items.length, i); } insert(at, i) { if (!(i instanceof MenuItem)) throw new TypeError("Invalid item"); this.items.splice(at, 0, i); } popup() {} static buildFromTemplate(l) { const m = new Menu(); for (const x of l) m.append(x instanceof MenuItem ? x : new MenuItem(x)); return m; } static setApplicationMenu(m) { Menu.now = m; } static getApplicationMenu() { return Menu.now; } static sendActionToFirstResponder() {} }
class Notification extends EE { constructor(o) { super(); this.o = o; Notification.all.push(this); } static isSupported() { return true; } show() { Notification.how?.(this); } close() { this.emit("close"); } }
Notification.all = [];
module.exports = () => {
  const session = { setPermissionRequestHandler: (f) => (session.ask = f), setPermissionCheckHandler() {}, protocol: { handle() {} } }; Contents.n = 0; Notification.all = []; Notification.how = null; Menu.now = undefined; BrowserWindow.last = null;
  return { get win() { return BrowserWindow.last; }, BrowserWindow: class extends BrowserWindow {}, WebContentsView: View, Menu, MenuItem, Notification, app: Object.assign(new EE(), { name: "Kural 2", getPath: () => "/nowhere", quit() {}, dock: { bounces: 0, bounce() { this.bounces++; } } }), dialog: Object.fromEntries(["showMessageBox", "showMessageBoxSync", "showOpenDialog", "showOpenDialogSync", "showSaveDialog", "showSaveDialogSync"].map((n) => [n, async (w, o) => ({ filePaths: [], w, o })])), shell: { opened: [], async openExternal(u) { this.opened.push(u); }, async openPath() { return ""; } }, clipboard: {}, session: { ...session, fromPartition: () => session, page: session }, screen: { getAllDisplays: () => [] }, nativeTheme: {}, systemPreferences: { says: "granted", asked: 0, getMediaAccessStatus() { return this.says; }, async askForMediaAccess() { this.asked++; return true; } } };
};
