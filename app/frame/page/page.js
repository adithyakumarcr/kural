// One page of an AI: a view with an ordinary web page, which goes on working while nobody sees it. drive.js uses it, gate.js watches what it asks for.
//
// Whose it is (hand):  "ai"      from the first call until the answer of the chat ends. The gate is on
//                      "person"  they pressed or typed in it: whatever runs ends, the next call waits until they say "Go on"
//                      ""        nobody works in it: it is an ordinary page of theirs
// Order that matters: a child of the window, about:blank, the debugger and the size, then the address. Without a size a hidden page is 0 x 0 (docs/2.0/browser.md, 1).
const path = require("path"), fs = require("fs"), crypto = require("crypto"), { Drive, Stop } = require("./drive"), { Gate, bodyOf } = require("./gate"), O = require("./outline"), { siteOf } = require("../../host/claude/policy/browser");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), one = O.clip, SIZES = { full: [1280, 800], tablet: [768, 1024], phone: [390, 844] }, LEAST = 1024 /* a narrow panel still shows the page of a desk, drawn smaller. Wider ones show it as it is */, web = (u) => { try { return /^https?:$/.test(new URL(u).protocol); } catch { return false; } };
const PARTS = { app: "persist:kural-preview", web: "kural-web" };                      // the project's app: the person is signed in there already. Websites: in memory, gone when Kural closes

class Page {
  /** x: {electron, frame, names, ui(state), say(event to the host), calm(), openUrl, keys(wc, ours: (key) => is it one Kural itself presses), guard(session), leave(wc): Design leaves this page, downloads(): folder, held(): folder for what waits for an answer} */
  constructor(id, x) {
    this.id = id; this.x = x; this.view = null; this.kind = ""; this.width = "full"; this.rect = null; this.shown = false; this.hand = ""; this.used = this.typed = false; this.dialog = null; this.error = ""; this.errs = []; this.told = []; this.lines = null; this.at = { url: "", place: "far", site: "" }; this.sites = {}; this.run = 0; this.presses = []; this.keys = []; this.ours = false; this.boxes = []; this.was = ""; this.coming = 0;
    this.gate = new Gate({ names: x.names, page: () => ({ on: this.watched, asks: this.hand === "ai", url: this.at.url, place: this.at.place, web: this.has(this.at.site) === "web", machine: this.moves }), ask: (q) => x.say("held", { ...q, page: id }), told: (t) => this.tell(t) });
  }
  get wc() { return this.view && !this.view.webContents.isDestroyed() ? this.view.webContents : null; }
  /** The rules count from the first call until the person touches the page: what a page still does by itself after the answer isn't theirs. (Nobody is asked then: it is refused.) */
  get watched() { return this.hand === "ai" || (this.hand === "" && this.ours); }
  has(site) { return Object.hasOwn(this.sites, site) ? this.sites[site] : ""; }
  tell(t) { if (this.told.length < 20 && !this.told.includes(t)) this.told.push(t); }
  /** To Kural's page: ten times a second at most, however loud the page is. */
  state() { if (this.later) return; const wait = 100 - (Date.now() - (this.last || 0)); if (wait <= 0) return this.say(); this.later = setTimeout(() => { this.later = null; this.say(); }, wait); }
  say() { clearTimeout(this.later); this.later = null; this.last = Date.now(); this.x.ui(this.now()); }
  now() { const wc = this.wc; return ({ page: this.id, url: this.at.url || this.want || "", title: this.at.url && !this.new ? wc?.getTitle() || "" : "", loading: !!wc?.isLoading(), errors: this.errs.map((e) => e.t).slice(-20), hand: this.hand, width: this.width, app: this.mine, ...(this.error ? { error: this.error } : {}) }); }

  /** The project's app on this computer, not a website: Design may work on it. */
  get mine() { return this.kind === "app" && this.at.place === "here"; }
  /** Is this the key Kural presses itself at this moment? It comes by at Kural's own shortcuts, too: Control+q of an AI would close Kural. */
  ourKey(i) { const now = Date.now(); return this.keys.findIndex((k) => now - k.at < 2000 && k.key.toLowerCase() === String(i.key).toLowerCase()); }

  // ---------- the view
  async make(kind) {
    this.drop(); this.kind = kind; const { electron, frame } = this.x, ses = electron.session.fromPartition(PARTS[kind]); this.x.guard(ses);
    const view = (this.view = new electron.WebContentsView({ webPreferences: { session: ses, sandbox: true, contextIsolation: true, nodeIntegration: false, webviewTag: false, spellcheck: false, backgroundThrottling: false, focusOnNavigation: false /* a page that comes by itself never takes the keyboard */ } })), wc = view.webContents; view.setBackgroundColor("#ffffff"); if (kind === "web") wc.setWebRTCIPHandlingPolicy("disable_non_proxied_udp");      // (a call of a website could reach this network past the gate)
    this.x.keys(wc, (i) => this.ourKey(i) >= 0); this.hear(wc); frame.add(view, 2); await wc.loadURL("about:blank"); this.drive = new Drive(wc, { asks: () => this.dialog, busy: () => this.hand === "ai" && this.turn === this.run, held: () => this.gate.held(), loading: () => wc.isLoadingMainFrame() || Date.now() - this.coming < 10000, calm: () => this.x.calm(), press: (x, y) => this.presses.push({ x, y, at: Date.now() }), typed: (key) => this.keys.push({ key, at: Date.now() }), event: (m, p, sid) => this.heard(m, p, sid) });
    await this.drive.attach(); await this.drive.send("Fetch.enable", { patterns: [{ urlPattern: "*", resourceType: "Document" }] }); wc.debugger.on("detach", () => (this.broken = true)); this.broken = false; this.new = true; this.empty = true; await this.layout(); if (this.shown) { await frame.show(view, { focus: false }); this.veil(); }
  }
  drop() { const v = this.view; if (!v) return; this.view = this.drive = null; this.gate.fresh(); this.dialog = null; this.lines = null; try { this.x.frame.remove(v); v.webContents.close(); } catch { /* it is gone */ } }
  hear(wc) {
    const { electron, frame, openUrl } = this.x; wc.removeAllListeners("will-navigate"); for (const e of ["will-navigate", "will-redirect"]) wc.on(e, (ev) => { if (!web(ev.url)) { ev.preventDefault(); if (this.watched) this.tell("The page wanted to start another program. Kural never does that."); } });      // (VS Code stops every page that wants to go somewhere)
    let click = 0; wc.on("input-event", (_, i) => { if (/^(mouseDown|rawKeyDown|keyDown|mouseUp)$/i.test(i.type)) click = Date.now(); });
    wc.setWindowOpenHandler(({ url, postBody }) => { if (!this.watched) { if (Date.now() - click < 1000) { click = 0; openUrl(url); } } else if (postBody || !web(url)) this.tell("The page wanted to open a window of its own. Kural didn't open it."); else { this.coming = Date.now(); setImmediate(() => this.wc === wc && wc.loadURL(url).catch(() => {}).finally(() => (this.coming = 0))); } return { action: "deny" }; });       // a new window opens in the same page
    // A press Kural didn't announce, or a key: the person's. Moving and scrolling is only looking
    wc.on("before-mouse-event", (_, e) => { if (e.type !== "mouseDown") return; const now = Date.now(); this.presses = this.presses.filter((p) => now - p.at < 3000); let i = this.presses.findIndex((p) => Math.abs(p.x - e.x) <= 2 && Math.abs(p.y - e.y) <= 2); if (i < 0) i = this.presses.findIndex((p) => now - p.at < 200); /* in a frame it counts from there. A person's at this very moment takes the place of Kural's, and Kural's counts as theirs then */ if (i >= 0) this.presses.splice(i, 1); else this.person(); });
    wc.on("before-input-event", (e, i) => { const now = Date.now(); this.keys = this.keys.filter((k) => now - k.at < 2000); const n = this.ourKey(i); if (i.type === "keyDown") wc.setIgnoreMenuShortcuts(n >= 0); /* (nor the menu's: Quit is one) */ if (i.type === "keyDown" && n >= 0) return void this.keys.splice(n, 1); /* Kural's own: one with Control comes by here, too */ if (!e.defaultPrevented && i.type === "keyDown" && !/^(Shift|Control|Alt|Meta|AltGraph|CapsLock|NumLock|Dead|Unidentified)$/.test(i.key)) this.person(); });
    // Its own questions. Electron's box is taken away: nothing of a page nobody looks at comes up on the screen
    wc.removeAllListeners("-run-dialog"); wc.on("-run-dialog", (d, cb) => {
      let open = true; const done = (ok) => { if (!open) return; open = false; if (this.dialog === me) this.dialog = null; cb(!!ok, ""); }, me = { type: d.dialogType, message: String(d.messageText || ""), asked: this.graves > Date.now(), done };
      if (this.hand !== "ai") return void (this.shown ? this.box(me) : setTimeout(done, 200, false)); /* (a page nobody sees asks nobody, and in a loop it doesn't eat the computer) */ if (this.leaving && d.dialogType !== "alert") return done(false); if (d.dialogType === "alert") { this.tell(`The page said: ${JSON.stringify(one(me.message, 300))}`); return done(true); } this.dialog = me; this.state();
    });
    wc.on("will-prevent-unload", (e) => { if (this.hand === "ai") { if (this.leave > Date.now() || this.at.place === "here") e.preventDefault(); else this.tell("The page stayed: something in it isn't saved."); } else if (!this.shown) e.preventDefault(); else if (electron.dialog.showMessageBoxSync(frame.win, { type: "question", message: "Leave this page?", detail: "What you typed there is lost.", buttons: ["Leave", "Stay"], defaultId: 1, cancelId: 1 }) === 0) e.preventDefault(); });
    wc.on("select-client-certificate", (e, _u, _l, cb) => { e.preventDefault(); cb(); });      // (Chromium would take the first one of the person's by itself)
    wc.on("enter-html-full-screen", () => { if (this.hand === "ai") wc.executeJavaScript("document.exitFullscreen();0", true).catch(() => {}); });
    wc.on("did-start-loading", () => { this.error = ""; this.state(); }); wc.on("did-stop-loading", () => (this.coming = 0)); for (const e of ["did-stop-loading", "page-title-updated", "did-navigate-in-page"]) wc.on(e, () => { if (e === "did-navigate-in-page") this.at.url = wc.getURL(); this.state(); });
    wc.on("did-navigate", (_, url) => { if (url === "about:blank") return; this.came = true; this.empty = false; this.veil(); this.leaving = false; if (this.new) { this.new = false; wc.navigationHistory.clear(); } const site = siteOf(url), g = this.going, place = g && siteOf(g.url) === site ? g.place : this.at.site === site ? this.at.place : "far"; if (site !== this.at.site) this.gate.fresh(); this.at = { url, site, place }; this.typed = false; this.lines = null; this.motion = false; this.errs = this.errs.filter((e) => e.next); for (const e of this.errs) e.next = false; this.state(); });
    wc.on("dom-ready", () => { this.live = true; if (this.zoomed !== wc.getZoomFactor()) this.layout().catch(() => {}); });
    wc.on("console-message", (e, level, message) => { if ((e.level ?? level) === "error" || level === 3) this.err(String(e.message ?? message)); });
    wc.on("did-fail-load", (_, code, text, url, main) => { if (main && code !== -3) { this.error = text || String(code); this.empty = true; this.veil(); this.state(); } });
    wc.on("render-process-gone", (_, d) => { if (this.wc !== wc) return; this.error = d.reason === "oom" ? "It needed too much memory." : "It crashed."; this.broken = true; this.dialog = null; this.gate.end(false); this.state(); });
  }
  err(t) { const e = { t: one(t, 300) }; this.errs.push(e); if (this.errs.length > 50) this.errs.shift(); this.fresh = [...(this.fresh || []), e.t].slice(-10); this.state(); }
  /** Is it the page of a machine? Kept until another page comes: a request that comes between two looks asks for it, too. */
  get moves() { return this.at.place === "here" && !!this.motion; }
  /** A question of the page to the person, who has the page. */
  async box(d) {
    const now = Date.now(); this.boxes = [...this.boxes.filter((t) => now - t < 20000), now]; if (this.boxes.length > 4) { if (this.boxes.length === 5) this.err("The page asked again and again. Kural doesn't show it any more for a moment."); return void setTimeout(d.done, 200, false); }      // (a loop would keep all of Kural behind its boxes)
    const alert = d.type === "alert", { electron, frame } = this.x, r = await electron.dialog.showMessageBox(frame.win, { type: alert ? "info" : "question", title: this.at.site, message: one(d.message, 1000) || this.at.site, detail: this.at.site, buttons: alert ? ["OK"] : ["OK", "Cancel"], defaultId: 0, cancelId: alert ? 0 : 1 }).catch(() => ({ response: 1 })); d.done(r.response === 0); }
  /** What CDP tells besides: a page that wants to load another one. Answered with an empty 204 it stays as it is, with everything that was typed. */
  heard(m, p, sid) {
    if (m !== "Fetch.requestPaused") return; const d = this.drive, go = () => d.send("Fetch.continueRequest", { requestId: p.requestId }, sid).catch(() => {}), stay = () => { this.coming = 0; return d.send(...(p.redirectedRequestId ? ["Fetch.failRequest", { requestId: p.requestId, errorReason: "Aborted" }] /* (a 204 at the end of a redirect would put an empty page at the new address) */ : ["Fetch.fulfillRequest", { requestId: p.requestId, responseCode: 204 }])).catch(() => {}); }; if (sid || p.frameId !== d.main) return void go(); const first = this.first; this.first = false; this.coming = Date.now();
    (async () => { const r = { method: p.request.method, url: p.request.url, body: p.request.postData || "" }, ok = await this.gate.document(r, { first, sites: (s) => !!this.has(s), ...(p.redirectedRequestId && this.going ? { from: this.going } : {}) }), place = await this.x.names.place(r.url); if (!ok) { this.kept = true; await stay(); return; } this.going = { url: r.url, place }; await go(); })().catch(stay);
  }
  /** Where it stands, or how big it is while nobody sees it. */
  async layout(inside) {
    const wc = this.wc; if (!wc || !this.drive) return; const [W, H] = SIZES[this.width], r = this.rect, z = (this.zoomed = wc.getZoomFactor() || 1); let w = W, h = H, s = 1;
    if (this.shown && r) { if (this.width === "full") { w = Math.max(LEAST, Math.round(r.w)); s = r.w / w; h = Math.round(r.h / s); if (h < 400) { h = 400; s = r.h / h; w = Math.round(r.w / s); } /* (in a low window all of it is drawn smaller: nothing hangs out below) */ this.x.frame.place(this.view, r); } else { s = Math.min(1, r.w / W, r.h / H); const vw = Math.floor(W * s), vh = Math.floor(H * s); this.x.frame.place(this.view, { x: r.x + (r.w - vw) / 2, y: r.y + (r.h - vh) / 2, w: vw, h: vh }); } s *= this.x.frame.zoom; }
    const now = `${w} ${h} ${s} ${z} ${this.width}`; if (now === this.laid && this.lay === this.drive) return; this.laid = now; this.lay = this.drive; await this.drive[inside ? "sized" : "resize"]({ w, h, scale: s, zoom: z, phone: this.width === "phone" });
  }
  async show(rect) { this.rect = rect || this.rect; const was = this.shown; this.shown = true; if (!this.view) return false; const come = async () => { await this.layout(true).catch(() => {}); if (!was || !this.x.frame.isShown(this.view)) await this.x.frame.show(this.view, { focus: false }); this.veil(); if (this.drive) this.drive.shown = this.shown; }; await (this.drive ? this.drive.alone(come) : come()); this.state(); return true; }
  /** Nothing is there yet, or it didn't come: Kural's own ground stands there, not a white room. */
  veil() { if (this.view && this.shown && this.x.frame.isShown(this.view)) this.view.setVisible(!this.empty); }
  hide() { if (!this.shown) return; this.shown = false; if (!this.view) return; if (this.drive) { this.drive.shown = false; this.drive.clear(); } this.x.frame.hide(this.view); this.layout().catch(() => {}); }

  // ---------- whose it is
  /** One call at a time. Stop and the person's hand end the waiting at once, also when the page itself never answers. A step that was ended must be over before the next begins (its checks would
   *  take the new one's leave for its own), and a page that is still busy with nothing after five seconds is ended. */
  async run1(name, a) {
    while (this.before && !this.before.ended) await Promise.race([this.before, new Promise((r) => { this.before.go = r; })]);      // (two calls of one answer: one after the other)
    if (this.before && !(await Promise.race([this.before.then(() => true), sleep(5000)]))) { this.before = null; if (this.wc && !this.wc.isDestroyed()) { this.wc.forcefullyCrashRenderer(); for (let i = 0; i < 40 && !this.broken; i++) await sleep(50); } if (name === "act") throw new Stop("The page didn't answer any more, so Kural ended it. Open it again."); }
    if (this.wc && (name !== "about" || a.name === "browser_act")) await this.x.leave?.(this.wc);      // what they tried on it by hand isn't the page the AI should see
    let end; const over = new Promise((_, no) => { end = (t) => { done.ended = true; done.go?.(); no(new Stop(t)); }; }), p = this[name](a); this.end = end; const done = p.then(() => {}, () => {}); this.before = done; done.then(() => { if (this.before === done) this.before = null; });
    try { return await Promise.race([p, over]); } finally { if (this.end === end) this.end = null; }
  }
  /** Another width, by the person. */
  async wide(w) { this.width = w; this.state(); await this.layout(); }
  person() { this.ours = false; if (this.hand !== "ai") { this.used = true; return; } this.hand = "person"; this.used = true; this.end?.("The user has the page now."); this.gate.end(false); const d = this.dialog; this.drive?.clear(); this.x.say("hand", { page: this.id, hand: "person" }); this.state(); if (d) { this.dialog = null; this.box(d); } }
  give() { if (this.hand === "person") { this.hand = "ai"; this.used = true; this.state(); } }
  /** The answer of the chat ended, or it was stopped. */
  rest() { this.run++; this.turn = -1; this.end?.("It was stopped."); const d = this.dialog; this.hand = ""; this.gate.end(false); if (d) d.done(false); this.drive?.clear(); this.state(); }
  close() { this.was = this.at.url || this.was; this.run++; this.drop(); this.at = { url: "", place: "far", site: "" }; this.hand = ""; this.error = ""; this.typed = false; this.x.ui({ page: this.id, url: "", title: "", loading: false, errors: [], hand: "", gone: true }); }

  // ---------- what the host asks for. The rule has said yes already
  /** What this call would touch (policy/browser.js reads it). */
  async about({ name, input: a, to, sites }) {
    if (sites) this.sites = sites; const at = this.at, open = !!this.wc && !this.broken && !!at.url, f = { url: open ? at.url : "", site: at.site, place: at.place, title: one(this.wc?.getTitle() || "", 200), typed: this.typed, dialog: null, ...(open ? {} : { was: at.url || this.was }) };
    if (name === "browser_open") { if (to) f.to = { url: to, site: siteOf(to), place: await this.x.names.place(to) }; return f; } if (name !== "browser_act" || !open) return f;
    const was = this.hand; if (was === "") { this.hand = "ai"; this.ours = true; this.turn = this.run; } const x = await this.drive.about(a), sig = this.sig(x); Object.assign(f, x); for (const l of [f.act, f.act?.focus]) if (l?.href && l.kind === "link") { const u = l.href; if (web(u)) l.to = { url: u, site: siteOf(u), place: await this.x.names.place(u) }; }
    if (at.place === "here" && !x.dialog) { if (!this.lines) await this.read(); else if (!this.motion && Date.now() - this.readAt > 1500) this.word = (await this.drive.outline()).word; /* what came since then counts */ f.machine = this.isMachine(); } f.sig = sig; return f;
  }
  sig(x) { return crypto.createHash("sha1").update(JSON.stringify([this.at.url.split("#")[0], x.dialog, x.fill, x.act, x.gone])).digest("hex"); }
  isMachine() { const { word } = require("./drive"); return this.motion = !!(this.motion || this.word || this.gate.machine || word(this.wc?.getTitle() || "") || word(decodeURIComponent(String(new URL(this.at.url).pathname).replace(/%(?![\da-f]{2})/gi, "%25")))); }
  async read() { const { lines, word } = await this.drive.outline(); this.lines = lines; this.word = word; this.readAt = Date.now(); if (this.at.place === "here") this.isMachine(); return lines; }
  begin() { this.hand = "ai"; this.ours = true; this.turn = this.run; if (this.drive) this.drive.shown = this.shown; this.state(); }
  check() { if (this.turn !== this.run) throw new Stop("It was stopped."); if (this.hand !== "ai") throw new Stop("The user has the page now."); }
  /** What happened besides, since the last time it was told: for the AI. */
  news() { const l = [...this.told.splice(0)], e = (this.fresh || []).splice(0); if (this.used) l.unshift("The user used the page themselves since then."); this.used = false; const d = this.dialog; if (d) l.push(`The page asks (${d.type}): ${JSON.stringify(one(d.message, 300))}. Answer it with {answer: "ok"} or {answer: "cancel"}.`); if (this.gate.holds) l.push("Something the page wants waits for the user's answer."); return { notes: l, errors: e }; }
  back(text, more = {}) { return { url: this.at.url, site: this.at.site, place: this.at.place, title: one(this.wc?.getTitle() || "", 200), text, size: [this.drive?.size.w, this.drive?.size.h], ...this.news(), ...more }; }

  async open({ url, go, width, sites, retry }) {
    this.kept = false; if (sites) this.sites = sites; if (go === "close") { this.close(); return { closed: true, notes: [], errors: [], text: "" }; } if (width) this.width = width; this.begin(); this.leave = Date.now() + 8000; const wc0 = this.wc; if (this.dialog) this.dialog.done(false);
    if (url) { const place = await this.x.names.place(url), kind = place === "here" ? "app" : "web"; this.want = url; if (!wc0 || kind !== this.kind || this.broken) await this.make(kind); else if (width) await this.layout(); this.check(); this.at.url || (this.at = { url: "", place, site: siteOf(url) }); this.going = { url, place }; this.first = true; this.fresh = []; await this.go(() => this.wc.loadURL(url)); }
    else if (!wc0) throw new Stop("No page is open."); else if (this.broken) return this.open({ url: this.at.url }); else { if (width) await this.layout(); if (go) { this.first = true; const h = wc0.navigationHistory; if (go === "back" && (this.new || !h.canGoBack())) throw new Stop("There is no page before this one. Open the one you want by its address."); this.fresh = []; await this.go(() => new Promise((r) => { wc0.once("did-stop-loading", r); go === "back" ? h.goBack() : wc0.reloadIgnoringCache(); })); } }
    this.first = false; this.check(); if (this.new && this.kept) { this.at = { url, site: siteOf(url), place: this.going?.place || "far" }; this.typed = false; this.lines = null; this.error = "The address led somewhere else, and Kural stayed."; this.state(); return this.back("", { failed: this.error }); } await this.drive.settle(); this.check(); if (this.error || !web(this.wc.getURL())) { const why = this.error || "It sent nothing that can be shown."; if (url) { this.at = { url, site: siteOf(url), place: this.going.place }; this.typed = false; this.lines = null; } /* the address that failed, not the one before */ if (!retry) { this.error = why; this.state(); } return this.back("", { failed: why }); } if (this.dialog) return this.back(""); return this.back(O.cut(await this.read()));
  }
  /** Nothing came at all. */
  mute(wc) { if (wc.isDestroyed()) return; wc.stop(); this.error = "ERR_TIMED_OUT"; this.empty = true; this.veil(); this.state(); }
  /** Loading, 20 seconds at most: then the page is taken as it is. One of which nothing came by then is a page that doesn't answer. */
  async go(f) { let t; this.came = false; const wc = this.wc; this.leaving = true; /* (what the page before asks meanwhile holds nothing up) */ await Promise.race([Promise.resolve(f()).catch(() => {}), new Promise((r) => { t = setTimeout(() => { if (this.came || this.dialog) this.tell("The page still loads."); else this.mute(wc); r(); }, this.patience || 20000); }), (async () => { while (this.turn === this.run && this.hand === "ai" && !this.dialog && t !== null) await sleep(50); })()]); clearTimeout(t); t = null; this.leaving = false; }
  async look({ find, picture, wait, sites }) {
    if (sites) this.sites = sites; if (!this.wc || !this.at.url || this.broken) throw new Stop(this.broken ? `The page is gone: ${this.error} Open it again.` : "No page is open."); this.begin(); let note = ""; if (wait) { if (!(await this.drive.wait(wait))) { this.check(); note = `${JSON.stringify(one(wait, 100))} didn't come in 15 seconds.`; } } else await this.drive.settle(600); this.check();
    if (this.dialog) return this.back(""); const lines = await this.read(), text = find ? O.find(lines, find) : O.cut(lines, 12000, lines.length > 150 ? await this.drive.top(lines) : 0), r = this.back(text); if (note) r.notes.unshift(note); if (picture) { const p = await this.drive.picture(); if (p) { r.picture = p.jpeg; r.notes.unshift(`The picture is ${p.w} x ${p.h}: "at" counts in it.`); this.drive.seen = { ...this.drive.size, px: p.w }; } } return r;
  }
  /** yes: what the person's answer or the rule allows {machine, submit, leave, grave, file}. sig: the facts it was given for. */
  async act({ input: a, sig, yes = {}, sites }) {
    if (sites) this.sites = sites; if (!this.wc || !this.at.url || this.broken) throw new Stop("No page is open."); this.begin(); const was = this.lines || (this.dialog ? [] : await this.read()); const x = await this.drive.about(a); if (this.sig(x) !== sig) throw new Stop(x.gone || "The page changed meanwhile, so nothing was done. Look again.");
    this.check(); this.gate.allow({ machine: yes.machine, submit: yes.submit }); this.leave = yes.leave ? Date.now() + 8000 : 0; this.graves = yes.grave || yes.machine ? Date.now() + 8000 : 0; const old = this.at.url; let done; try { done = await this.drive.act(a, { answer: (ok) => this.dialog?.done(ok), file: yes.file, facts: x }); } finally { this.typed ||= !!a.fill?.length; } if (yes.submit && a.click !== undefined) this.typed = false; await this.drive.settle(); this.check();
    if (this.dialog) return this.back(done); if (this.error) return this.back(done, { failed: this.error }); const moved = this.at.url !== old, now = await this.read(), t = moved ? `Now on ${this.at.url}\n${O.cut(now)}` : a.scroll !== undefined ? O.cut(now, 4000, now.length > 60 ? await this.drive.top(now) : 0) : O.changed(was, now); return this.back(`${done} ${t || "Nothing changed on the page that can be read."}`, { much: moved || t.startsWith("The page now") || t.length > 600 });
  }
  /** A small picture for the chat. */
  async snap(width = 480) { return this.wc && !this.broken && !this.error && !this.empty && this.at.url ? this.drive.picture({ width, quality: 70 }).then((p) => p?.jpeg || null).catch(() => null) : null; }

  // ---------- a file the page gives
  download(item) {
    const name = path.basename(item.getFilename() || "file"), dir = this.x.downloads(); if (this.hand !== "ai") { if (this.watched || !this.shown) item.cancel(); return; }      // the person's own: the system asks them where
    // A small file is whole before anybody could answer, also a paused one: it waits in Kural's own folder and comes into Downloads after the yes
    this.coming = 0; const q = JSON.stringify(one(name, 80)), held = path.join(this.x.held(), crypto.randomUUID()), gone = () => fs.rm(held, { force: true }, () => {}); fs.mkdirSync(path.dirname(held), { recursive: true, mode: 0o700 }); item.setSavePath(held); item.pause(); const end = new Promise((r) => item.once("done", (_, how) => r(how)));
    if ([...this.gate.waits.values()].some((w) => w.what.what === "download")) { item.cancel(); end.then(gone); return this.tell(`${q} was not downloaded: one after the other.`); }
    this.gate.hold({ what: "download", host: siteOf(item.getURL()) || this.at.site, name: one(name, 80), size: item.getTotalBytes() }).then(async (ok) => {
      if (!ok) { item.cancel(); end.then(gone); return this.tell(`${q} was not downloaded: the user said no.`); } let more = 3; const on = () => { if (item.getState() === "interrupted") setTimeout(() => { try { if (item.getState() === "interrupted") more-- > 0 ? item.resume() : item.cancel(); } catch { /* it has ended meanwhile */ } }, 1000); }; item.on("updated", on); on(); if (item.getState() === "progressing") item.resume(); /* (a line that breaks is no end for Electron: it waits to be told) */ const how = await end; if (how !== "completed") { gone(); return this.tell(`${q} could not be downloaded (${more < 0 ? "interrupted" : how}).`); }
      try { let file = path.join(dir, name); for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${path.parse(name).name} (${i})${path.extname(name)}`); await fs.promises.mkdir(dir, { recursive: true }); await fs.promises.rename(held, file).catch(async (e) => { if (e.code !== "EXDEV") throw e; await fs.promises.copyFile(held, file, fs.constants.COPYFILE_EXCL); gone(); }); this.tell(`Downloaded to ${JSON.stringify(one(file, 400))}`); } catch (e) { gone(); this.tell(`${q} could not be put into Downloads (${e.code || "error"}).`); }
    });
  }
}
module.exports = { Page, Stop, bodyOf };
