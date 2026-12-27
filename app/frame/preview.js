// The app of the project in a view of its own: an ordinary web page in its own session, without Node and without anything of Kural.
const WORLD = 4242;                                                                  // the pointing script lives in a world of its own: the page can't see or fake it

/** Runs in the page. He points at something: a frame around it, a click takes it. Resolves with {t, data}, or null (Esc, unpick). */
function point() {
  window.__kuralPoint?.(null); return new Promise((done) => {
    const root = document.createElement("div"), box = document.createElement("div"), sh = root.attachShadow({ mode: "closed" }); let el = null;
    root.style.cssText = "all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none"; box.style.cssText = "position:fixed;border:2px solid #2a9db0;background:#2a9db026;border-radius:3px;display:none;box-sizing:border-box"; sh.append(box); document.documentElement.append(root);
    const events = ["pointerdown", "pointerup", "mousedown", "mouseup", "click", "auxclick", "dblclick", "contextmenu", "touchstart", "touchend"];
    const end = (v) => { for (const e of events) removeEventListener(e, stop, true); removeEventListener("mousemove", move, true); removeEventListener("keydown", key, true); root.remove(); delete window.__kuralPoint; done(v); };
    const move = (e) => { const x = document.elementFromPoint(e.clientX, e.clientY); if (!x || x === root) return; el = x; const r = x.getBoundingClientRect(); Object.assign(box.style, { display: "block", left: r.left - 2 + "px", top: r.top - 2 + "px", width: r.width + 4 + "px", height: r.height + 4 + "px" }); };
    const stop = (e) => { e.preventDefault(); e.stopImmediatePropagation(); if (e.type !== "click") return; move(e); if (el) end({ ...about(el), more: e.shiftKey }); };   // Shift: one more after this one
    const key = (e) => { if (e.key === "Escape") { e.preventDefault(); e.stopImmediatePropagation(); end(null); } };
    const path = (n) => { const out = []; for (; n && n.nodeType === 1 && n !== document.documentElement; n = n.parentElement) { if (n.id && document.querySelectorAll("#" + CSS.escape(n.id)).length === 1) { out.unshift("#" + CSS.escape(n.id)); break; }
      const t = n.localName, same = n.parentElement ? [...n.parentElement.children].filter((c) => c.localName === t) : []; out.unshift(same.length > 1 ? `${t}:nth-of-type(${same.indexOf(n) + 1})` : t); } return out.join(" > "); };
    const about = (n) => { const r = n.getBoundingClientRect(), text = (n.innerText || n.getAttribute("aria-label") || n.getAttribute("alt") || n.value || "").trim().replace(/\s+/g, " "), name = n.localName + (n.id ? "#" + n.id : typeof n.className === "string" && n.className.trim() ? "." + n.className.trim().split(/\s+/)[0] : "");
      return { t: text ? `${n.localName} “${text.slice(0, 32)}${text.length > 32 ? "…" : ""}”` : name, data: { selector: path(n), html: n.outerHTML.slice(0, 2000), text: text.slice(0, 500), rect: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) } } }; };
    window.__kuralPoint = end; for (const e of events) addEventListener(e, stop, { capture: true, passive: false }); addEventListener("mousemove", move, true); addEventListener("keydown", key, true);
  });
}
const web = (url) => { try { return /^https?:$/.test(new URL(url).protocol); } catch { return false; } };

module.exports = function preview(electron, frame, { emit, keys, openUrl }) {
  const { WebContentsView, session } = electron; let view = null, rect = null, device = null, error = "", picking = 0, live = false, small = false, level = 0, errors = [];   // live: a page is there. Device emulation before that crashes the whole app (a null in the main process)
  const state = (more = {}) => { if (!view) return; const wc = view.webContents; emit("preview.state", { errors, url: wc.getURL(), title: wc.getTitle(), loading: wc.isLoading(), ...(error ? { error } : {}), ...more }); };
  function make() {
    const ses = session.fromPartition("persist:kural-preview"); ses.setPermissionRequestHandler((_, p, cb) => cb(p === "clipboard-sanitized-write" || p === "fullscreen")); ses.setPermissionCheckHandler((_, p) => p === "clipboard-sanitized-write" || p === "fullscreen"); ses.removeAllListeners("will-download"); ses.on("will-download", (e) => e.preventDefault());
    view = new WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false } }); const wc = view.webContents; view.setBackgroundColor("#ffffff");
    wc.removeAllListeners("will-navigate");                                          // VS Code stops every page that wants to go somewhere; this one may, on the web
    for (const e of ["will-navigate", "will-redirect"]) wc.on(e, (ev) => { if (!web(ev.url)) ev.preventDefault(); });
    let click = 0; wc.on("input-event", (_, i) => { if (/^(mouseDown|rawKeyDown|keyDown|touchStart|gestureTap)$/i.test(i.type)) click = Date.now(); else if (/^mouseUp$/i.test(i.type) && click) click = Date.now(); });
    wc.setWindowOpenHandler(({ url }) => { if (Date.now() - click < 1000) { click = 0; openUrl(url); } return { action: "deny" }; });       // one click or key, one page in his browser: a page alone opens nothing
    wc.on("did-start-loading", () => { error = ""; errors = []; state(); });
    wc.on("console-message", (e, level, message) => { if ((e.level ?? level) !== "error" && level !== 3) return; errors = [...errors, String(e.message ?? message).slice(0, 500)].slice(-20); state(); }); wc.on("did-stop-loading", () => state()); wc.on("page-title-updated", () => state()); wc.on("did-navigate", () => state()); wc.on("did-navigate-in-page", () => state());
    wc.on("did-fail-load", (_, code, text, url, main) => { if (main && code !== -3) { error = text || String(code); state({ url }); } }); wc.on("dom-ready", () => { live = true; small = false; place(); }); wc.on("render-process-gone", (_, d) => { live = small = false; error = d.reason; state(); }); wc.on("did-finish-load", () => picking && pick());
    keys(wc); frame.add(view, 2);
  }
  function place() {
    if (!view || !rect) return; if (!device?.w || !device?.h) { if (live && small) view.webContents.disableDeviceEmulation(); small = false; view.webContents.setZoomLevel(level); return frame.place(view, rect); }
    view.webContents.setZoomLevel(0);                                                // a phone's width stays a phone's width: zoomed in it is only drawn bigger
    const scale = Math.min(1, rect.w / device.w, rect.h / device.h), w = Math.floor(device.w * scale), h = Math.floor(device.h * scale); frame.place(view, { x: rect.x + (rect.w - w) / 2, y: rect.y + (rect.h - h) / 2, w, h });
    if (!live) return; small = true;
    const size = { width: device.w, height: device.h }; view.webContents.enableDeviceEmulation({ screenPosition: device.w < 768 ? "mobile" : "desktop", screenSize: size, viewSize: size, viewPosition: { x: 0, y: 0 }, deviceScaleFactor: 0, scale: scale * frame.zoom });
  }
  async function pick() {
    const n = ++picking, wc = view.webContents; let v; try { v = await wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: `(${point})()` }]); } catch { return; }    // the page went away: did-finish-load starts again
    if (n !== picking || v === undefined) return; if (!v) { picking = 0; return state({ pick: false }); }
    if (!v.more) picking = 0; emit("preview.element", { more: !!v.more, chip: { k: "element", t: String(v.t).slice(0, 80), data: { url: wc.getURL(), ...v.data } } }); if (v.more && n === picking) pick();
  }
  return {
    async show(a) { if (!web(a.url)) return { ok: false, why: "url", t: "Only web pages can be shown here." }; if (!view) make(); rect = a.rect; device = a.device || null; const wc = view.webContents, now = wc.getURL(); let same = false; try { same = new URL(a.url).href === (view.asked || "") && now && !error; } catch {} frame.show(view, { focus: false }); place(); if (!same) { view.asked = new URL(a.url).href; wc.loadURL(a.url).catch(() => {}); } else state(); return {}; },
    place(a) { rect = a.rect; place(); }, zoom(n) { level = n; place(); }, hide() { if (view) frame.hide(view); },
    do(what) { if (!view) return; const wc = view.webContents, h = wc.navigationHistory;
      if (what === "reload") { error ? wc.loadURL(view.asked).catch(() => {}) : wc.reloadIgnoringCache(); } else if (what === "back") h.goBack(); else if (what === "forward") h.goForward(); else if (what === "tools") wc.isDevToolsOpened() ? wc.closeDevTools() : wc.openDevTools({ mode: "detach" });
      else if (what === "pick") { pick(); wc.focus(); } else if (what === "unpick") { picking = 0; wc.executeJavaScriptInIsolatedWorld(WORLD, [{ code: "window.__kuralPoint?.(null)" }]).catch(() => {}); } },
    close() { if (view) { frame.remove(view); view.webContents.close(); view = null; live = small = false; } }, get wc() { return view?.webContents; },
  };
};
