// The app of the project in a view of its own: an ordinary web page in its own session, without Node and without anything of Kural.
const { where } = require("../host/claude/policy/hosts");
const web = (url) => { try { return /^https?:$/.test(new URL(url).protocol); } catch { return false; } };

/** Is it the app he asked for, or another page of this computer? His app may lead to a website: that one is only looked at (Design). */
const own = (url, asked) => { try { const u = new URL(url); return /^https?:$/.test(u.protocol) && (where(u.hostname) === "here" || u.host === new URL(asked).host); } catch { return false; } };

module.exports = function preview(electron, frame, { emit, keys, openUrl }) {
  const { WebContentsView, session } = electron; let view = null, rect = null, device = null, error = "", live = false, small = false, level = 0, errors = [], going = 0, turn = 0;   // live: a page is there. Device emulation before that crashes the whole app (a null in the main process)
  const state = (more = {}) => { if (!view) return; const wc = view.webContents; emit("preview.state", { errors, url: wc.getURL(), title: wc.getTitle(), loading: wc.isLoading(), app: own(wc.getURL(), view.asked), ...(error ? { error } : {}), ...more }); };
  /** going: the address he asked for is on its way. Until then the page there is still the old one: loading THAT anew would bring it back. */
  const load = () => { const n = going = ++turn; view.webContents.loadURL(view.asked).catch(() => {}).finally(() => { if (going === n) going = 0; }); };
  function make() {
    const ses = session.fromPartition("persist:kural-preview"); ses.setPermissionRequestHandler((_, p, cb) => cb(p === "clipboard-sanitized-write" || p === "fullscreen")); ses.setPermissionCheckHandler((_, p) => p === "clipboard-sanitized-write" || p === "fullscreen"); ses.removeAllListeners("will-download"); ses.on("will-download", (e) => e.preventDefault());
    view = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false } }); const wc = view.webContents; view.setBackgroundColor("#ffffff");
    wc.removeAllListeners("will-navigate");                                          // VS Code stops every page that wants to go somewhere; this one may, on the web
    for (const e of ["will-navigate", "will-redirect"]) wc.on(e, (ev) => { if (!web(ev.url)) ev.preventDefault(); });
    let click = 0; wc.on("input-event", (_, i) => { if (/^(mouseDown|rawKeyDown|keyDown|touchStart|gestureTap)$/i.test(i.type)) click = Date.now(); else if (/^mouseUp$/i.test(i.type) && click) click = Date.now(); });
    wc.setWindowOpenHandler(({ url }) => { if (Date.now() - click < 1000) { click = 0; openUrl(url); } return { action: "deny" }; });       // one click or key, one page in his browser: a page alone opens nothing
    wc.on("did-start-loading", () => { error = ""; errors = []; state(); });
    wc.on("console-message", (e, level, message) => { if ((e.level ?? level) !== "error" && level !== 3) return; errors = [...errors, String(e.message ?? message).slice(0, 500)].slice(-20); state(); }); wc.on("did-stop-loading", () => state()); wc.on("page-title-updated", () => state()); wc.on("did-navigate", () => state()); wc.on("did-navigate-in-page", () => state());
    wc.on("did-fail-load", (_, code, text, url, main) => { if (main && code !== -3) { error = text || String(code); state({ url }); } }); wc.on("dom-ready", () => { live = true; small = false; place(); }); wc.on("render-process-gone", (_, d) => { live = small = false; error = d.reason; state(); });
    keys(wc); frame.add(view, 2);
  }
  function place() {
    if (!view || !rect) return; if (!device?.w || !device?.h) { if (live && small) view.webContents.disableDeviceEmulation(); small = false; view.webContents.setZoomLevel(level); return frame.place(view, rect); }
    view.webContents.setZoomLevel(0);                                                // a phone's width stays a phone's width: zoomed in it is only drawn bigger
    const scale = Math.min(1, rect.w / device.w, rect.h / device.h), w = Math.floor(device.w * scale), h = Math.floor(device.h * scale); frame.place(view, { x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h });
    if (!live) return; small = true;
    const size = { width: device.w, height: device.h }; view.webContents.enableDeviceEmulation({ screenPosition: device.w < 768 ? "mobile" : "desktop", screenSize: size, viewSize: size, viewPosition: { x: 0, y: 0 }, deviceScaleFactor: 0, scale: scale * frame.zoom });
  }
  return {
    async show(a) { if (!web(a.url)) return { ok: false, why: "url", t: "Only web pages can be shown here." }; if (!view) make(); rect = a.rect; device = a.device || null; const wc = view.webContents, now = wc.getURL(); let same = false; try { same = new URL(a.url).href === (view.asked || "") && now && !error; } catch {} frame.show(view, { focus: false }); place(); if (!same) { view.asked = new URL(a.url).href; load(); } else state(); return { fresh: !same }; },
    place(a) { rect = a.rect; place(); }, zoom(n) { level = n; place(); }, hide() { if (view) frame.hide(view); },
    do(what) { if (!view) return; const wc = view.webContents, h = wc.navigationHistory;
      if (what === "reload") { error || going || !wc.getURL() ? load() : wc.reloadIgnoringCache(); } else if (what === "back") h.goBack(); else if (what === "forward") h.goForward(); else if (what === "tools") wc.isDevToolsOpened() ? wc.closeDevTools() : wc.openDevTools({ mode: "detach" }); },
    close() { if (view) { frame.remove(view); view.webContents.close(); view = null; live = small = false; } }, get wc() { return view?.webContents; },
    /** The page Design may work on. */ get mine() { const wc = view?.webContents; return wc && !error && own(wc.getURL(), view.asked) ? wc : null; },
  };
};
module.exports.own = own;
