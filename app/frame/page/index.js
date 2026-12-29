// The pages of the AIs, by chat (docs/2.0/browser.md). The host asks for them over a line of its own ({port: "browser"}); Kural's page only says which one stands at the right.
//   host -> frame   {id, call, page, a}     frame -> host   {id, r} | {id, err}      and by itself   {ev: "held" | "hand" | "gone", ...}
const fs = require("fs"), path = require("path"), { Page, bodyOf } = require("./page"), { Names } = require("./gate"), { Stop } = require("./drive"), { siteOf } = require("../../host/claude/policy/browser");
const CALLS = new Set(["open", "about", "look", "act", "snap", "close", "rest", "give", "release"]);

module.exports = function pages(electron, frame, { emit, keys, openUrl, leave, log = () => {}, far = [], calm }) {
  const all = new Map(), guarded = new WeakSet(), { session, app } = electron, still = calm || (() => { try { return !!electron.systemPreferences.getAnimationSettings().prefersReducedMotion; } catch { return false; } }); let line = null, on = null;
  const say = (ev, a) => line?.postMessage({ ev, ...a }), names = new Names(async (h) => (await session.fromPartition("kural-web").resolveHost(h)).endpoints.map((e) => e.address), { far });
  const of = (wc) => (wc ? [...all.values()].find((p) => p.wc === wc) : null), byId = (id) => [...all.values()].find((p) => p.wc?.id === id), http = /^(https?|wss?):/;
  /** What both sessions need. The preview sets its own answers when it is made, so this is called after that, too: they count for its page, these for the AI's. */
  function guard(ses) {
    const own = (p) => p === "clipboard-sanitized-write" || p === "fullscreen", may = (wc, p) => own(p) && !(of(wc)?.watched && (p === "fullscreen" || of(wc).kind === "web")) /* (and a website doesn't change their clipboard meanwhile) */; ses.setPermissionRequestHandler((wc, p, cb) => cb(may(wc, p))); ses.setPermissionCheckHandler((wc, p) => may(wc, p));
    ses.removeAllListeners("will-download"); ses.on("will-download", (e, item, wc) => { const p = of(wc); if (p) p.download(item); else e.preventDefault(); }); if (guarded.has(ses)) return; guarded.add(ses);
    const whose = (d) => (d.webContentsId > 0 ? byId(d.webContentsId) : [...all.values()].filter((p) => p.wc?.session === ses && p.watched).sort((a, b) => (siteOf(b.at.url) === siteOf(d.referrer || d.url)) - (siteOf(a.at.url) === siteOf(d.referrer || d.url)))[0]);      // (a service worker has no page: the one of its site)
    ses.webRequest.onBeforeRequest({ urls: ["<all_urls>"] }, (d, cb) => { const p = http.test(d.url) && d.resourceType !== "mainFrame" && whose(d); if (!p || !p.watched) return cb({}); p.gate.request({ method: d.method, url: d.url, body: bodyOf(d.uploadData), type: d.resourceType }).then((ok) => cb(ok ? {} : { cancel: true }), () => cb({ cancel: true })); });
    ses.webRequest.onCompleted({ urls: ["<all_urls>"] }, (d) => { if (d.statusCode >= 400) byId(d.webContentsId)?.err(`${d.method} ${d.url.slice(0, 200)}: ${d.statusCode}`); }); ses.webRequest.onErrorOccurred({ urls: ["<all_urls>"] }, (d) => { if (!/ABORTED|BLOCKED_BY_CLIENT/.test(d.error) && d.resourceType !== "mainFrame") byId(d.webContentsId)?.err(`${d.method} ${d.url.slice(0, 200)}: ${d.error.replace("net::", "")}`); });
  }
  fs.rm(path.join(app.getPath("userData"), "held"), { recursive: true, force: true }, () => {});      // (of a Kural that was ended while a question waited)
  const x = { electron, frame, names, ui: (s) => emit("preview.state", s), emit, say, calm: still, openUrl, keys, leave, guard, downloads: () => app.getPath("downloads"), held: () => path.join(app.getPath("userData"), "held") }, page = (id) => { let p = all.get(id); if (!p) all.set(id, (p = new Page(id, x))); if (on === id) p.shown = true; return p; };
  const drop = (id) => { const p = all.get(id); if (!p) return; p.close(); all.delete(id); };
  async function call({ id, call: name, page: who, a = {} }) {
    const back = (m) => line?.postMessage({ id, ...m }); try { if (!CALLS.has(name)) throw new Stop("Kural doesn't know that."); if (name === "close") { const p = all.get(who); if (a.idle && p?.shown) return back({ r: { shown: true } }); if (a.end) drop(who); else p?.close(); return back({ r: {} }); } if (name === "release") { all.get(who)?.gate.answer(a.id, a.ok); return back({ r: {} }); } if ((name === "rest" || name === "give" || name === "snap") && !all.has(who)) return back({ r: null }); const p = page(who), r = await (/^(open|look|act|about)$/.test(name) ? p.run1(name, a) : p[name](name === "snap" ? a.width : a)); back({ r: r ?? null }); }
    catch (e) { if (!(e instanceof Stop)) log(`page ${name}: ${e.stack}`); back({ err: e instanceof Stop ? e.message : "The page didn't answer. Open it again.", stop: e instanceof Stop }); }
  }
  return {
    /** A new host: the pages of the one before go. */
    line(port) { for (const id of [...all.keys()]) drop(id); line = port; port.on("message", (e) => call(e.data)); port.start(); port.postMessage({ ev: "ready" }); },
    guard, has: (id) => !!all.get(id)?.wc, get(id) { return all.get(id); },
    async show({ page: id, rect }) { if (on && on !== id) all.get(on)?.hide(); on = id; const p = page(id); await p.show(rect); return p.wc ? {} : { ok: false, why: "gone", t: "This page isn’t open any more." }; },
    place({ rect }) { const p = all.get(on); if (p) { p.rect = rect; p.layout().catch(() => {}); } }, hide() { all.get(on)?.hide(); on = null; }, get on() { return on; }, /** The page that is shown, and the same when Design may work on it. */ get wc() { return all.get(on)?.wc || null; }, get mine() { const p = all.get(on); return p?.mine && p.at.url && !p.error ? p.wc : null; },
    /** Design begins on it while Kural works in it: the person has it now, as after a press. */ take() { const p = all.get(on); if (p?.hand === "ai") p.person(); }, zoom() { all.get(on)?.layout().catch(() => {}); },
    do(what, id) { const p = all.get(id || on), wc = p?.wc; if (!wc) return; const h = wc.navigationHistory; if (what === "goon") { p.give(); return say("hand", { page: p.id, hand: "ai" }); } if (what === "tools") return wc.isDevToolsOpened() ? wc.closeDevTools() : wc.openDevTools({ mode: "detach" }); if (/^(full|tablet|phone)$/.test(what)) return void p.wide(what).catch(() => {}); if (/^(reload|back|forward)$/.test(what)) { if (!id) p.person(); /* (with id it is Kural that loads it anew, after the code changed) */ if (what === "reload") p.broken || p.error ? again(p) : wc.reloadIgnoringCache(); else if (what === "back") h.goBack(); else h.goForward(); } },
    list: () => [...all.values()].filter((p) => p.wc && p.at.url).map((p) => p.now()),
    close() { for (const id of [...all.keys()]) drop(id); },
  };
  /** Try again, by the person: with everything new when it crashed. */
  async function again(p) { const url = p.at.url || p.want; if (!url) return; if (p.broken) await p.make(p.kind); p.at = { ...p.at, url }; p.came = false; const wc = p.wc, t = setTimeout(() => { if (p.wc === wc && !p.came && !p.error) p.mute(wc); }, p.patience || 20000); wc.loadURL(url).catch(() => {}).finally(() => clearTimeout(t)); }
};
