// What a page may ask of the network while the AI has it (docs/2.0/browser.md, 5 and 6). Off as soon as the person takes the page: their own click on Share works at once.
//   stopped   what publishes, whatever was clicked. A website that wants something of this computer or this network
//   held      until the person answered: the project's app asks a computer in the network for the first time; something that writes and may move a machine; a form that sends itself
// Kural can't know every site: the words on the button (policy/clicks.js) count first, this is the second look.
const C = require("../../host/claude/policy/clicks"), { where } = require("../../host/claude/policy/hosts"), { siteOf } = require("../../host/claude/policy/browser");
const YES = 5000, NAMES = 3000 /* shorter than Chromium keeps a name: a name that leads to another computer a moment later isn't one that was looked at */, MOST = 4, WEB = /^(https?|wss?):$/;
const PASSIVE = /^(script|stylesheet|font|media|subFrame|cspReport)$/;      // loaded to be shown: such a GET starts nothing
const hostOf = (u) => { try { return new URL(u).hostname; } catch { return ""; } };

/** One request of a page. p: {url, place, web: its near site is "only a website"}. near: names of the network with a yes. yes: a click of this moment had one. -> null: it may go; {stop, t} or {hold, host, word} */
function judge({ method = "GET", url, body = "", place, type = "" }, p, { near = new Set(), yes = false } = {}) {
  let u; try { u = new URL(url); } catch { return null; } if (!WEB.test(u.protocol)) return null; const own = u.hostname === hostOf(p.url), word = C.publishes(method, url, body, place !== "here");
  if (word) return { stop: "publish", word, t: `The page wanted to publish something (${word}). Kural stopped it: only the user does that.` };
  if (place !== "far" && (!own || p.place === "far") && p.place !== "here") return p.place === "near" && place === "near" && !p.web ? (near.has(u.hostname) ? null : { hold: "near", host: u.host }) : { stop: "inside", t: `${siteOf(p.url)} wanted something of ${place === "here" ? "this computer" : `${u.host}, a computer in the user's network`}. Kural stopped it.` };
  if (p.place === "far") return null; const writes = C.writes(method), jump = !writes && place !== "far" && !PASSIVE.test(type) && C.jumps(url, { near: place === "near" }); if (jump) return yes ? null : { hold: "machine", host: u.host, word: jump };
  if (p.web) { const m = writes && !yes && C.moves(method, url, body); return m ? { hold: "machine", host: u.host, word: m } : null; }
  if (place === "near" && !own) { if (writes && !yes) return { hold: "machine", host: u.host, word: C.moves(method, url, body) }; return near.has(u.hostname) || (writes && yes) ? null : { hold: "near", host: u.host }; }
  const m = place !== "far" && writes && !yes && (C.moves(method, url, body) || (p.machine && C.mayMove(method, url, body))); return m ? { hold: "machine", host: u.host, word: m } : null;
}

/** Where a name leads. A name that looks public and leads into the network is near. */
class Names {
  constructor(resolve, { far = [] } = {}) { this.resolve = resolve; this.far = new Set(far); this.known = new Map(); }                  // far: made-up names of a test
  async place(url) {
    const h = hostOf(url); if (!h) return "far"; if (this.far.has(h)) return "far"; const w = where(h); if (w !== "far" || /^[\d.]+$|:/.test(h)) return w; const k = this.known.get(h); if (k && Date.now() - k.at < NAMES) return k.w;
    let l = []; try { l = await Promise.race([this.resolve(h), new Promise((r) => setTimeout(r, 3000, []))]); } catch { /* no such name, or a proxy knows it */ } const at = (l || []).some((a) => where(a) !== "far") ? "near" : "far"; if (this.known.size > 500) this.known.clear(); this.known.set(h, { w: at, at: Date.now() }); return at;
  }
}

/** The gate of one page. o: {page(): {on: the gate counts, asks: somebody can be asked now, url, place, web, machine: it is the page of one}, names, ask({what, host, word, method, url}): -> promise of a yes, told(text)} */
class Gate {
  constructor(o) { this.o = o; this.near = new Set(); this.waits = new Map(); this.n = 0; this.yes = null; this.machine = false; this.rest = []; this.went = new Set(); }
  /** What the click that comes now had a yes for; the one before counts no more. submit: a form that loads a page. */
  allow({ machine, submit } = {}) { const until = Date.now() + YES; this.yes = machine ? until : null; this.form = submit ? until : null; }
  /** Another site, or the page is gone: its yes is gone, too. */
  fresh() { this.near.clear(); this.went.clear(); this.yes = this.form = null; this.machine = false; this.end(false); }
  /** Everything that waits: go on, or not. */
  end(ok) { for (const w of [...this.waits.values()]) w(ok); }
  answer(id, ok) { this.waits.get(id)?.(ok); }
  get holds() { return this.waits.size; }
  held() { return this.waits.size ? new Promise((r) => this.rest.push(r)) : Promise.resolve(); }
  hold(what) {
    if (this.o.page().asks === false) return Promise.resolve(false); if (this.waits.size >= MOST) { this.o.told("The page wanted many things at once: the rest was refused."); return Promise.resolve(false); }
    const id = ++this.n; return new Promise((done) => { const end = (ok) => { if (!this.waits.delete(id)) return; if (!this.waits.size) for (const r of this.rest.splice(0)) r(); done(ok); }; end.what = what; this.waits.set(id, end); this.o.ask({ id, ...what }); });
  }
  /** -> may it go? */
  async request(r) {
    const p = this.o.page(); if (!p.on) return true; const place = await this.o.names.place(r.url); if (place === "near" && p.place === "here") this.machine = true; if (/:9090$/.test(hostPort(r.url)) || /roslib/i.test(r.url)) this.machine = true; if (!this.o.page().on) return true;
    const yes = this.yes > Date.now(), v = judge({ ...r, place }, p, { near: this.near, yes }), h = hostOf(r.url), jumps = (x = r) => !C.writes(x.method) && !PASSIVE.test(x.type) && C.jumps(x.url, { near: place === "near" });
    // The end of a movement never waits: not after a start that went, and a start that still waits when its button is let go doesn't go any more
    if (v?.hold === "machine" && place !== "far" && C.halts(r.url, r.body)) { const w = [...this.waits.values()].filter((e) => e.what.what === "machine" && hostOf(e.what.url) === h); if (w.length) { for (const e of w) e(false); this.o.told("The page wanted to stop before the answer came, so it didn't start."); return true; } if (this.went.has(h)) return true; }
    if (!v) { if (yes && p.place !== "far" && !C.halts(r.url, r.body) && (jumps() || (C.writes(r.method) && (place === "near" || C.moves(r.method, r.url, r.body) || (p.machine && C.mayMove(r.method, r.url, r.body)))))) { this.yes = null; this.went.add(h); } return r.type === "subFrame" && C.writes(r.method) && p.place !== "here" ? this.sends(r, siteOf(r.url)) : true; }      // (a yes counts once)
    if (v.stop) { this.o.told(v.t); return false; }
    const same = v.hold === "near" && this.asking?.get(h); if (same) return same; const q = this.hold({ what: v.hold, host: v.host, word: v.word || "", method: r.method, url: r.url }).then((ok) => { if (ok && v.hold === "near") this.near.add(h); else if (ok) this.went.add(h); else if (!ok) this.o.told(`The page wanted something of ${v.host} and didn't get it: ${this.o.page().on ? "the user said no" : "the user stopped it"}.`); return ok; });
    if (v.hold === "near") { (this.asking ||= new Map()).set(h, q); q.finally(() => this.asking.delete(h)); } return q;
  }
  /** A page that a frame or the page itself wants to load, with a body: a form. sites: hosts with a yes. -> "go", or why not */
  async document(r, { sites, first, from }) {
    const p = { ...this.o.page(), ...from }; /* (from: the address that led on, which isn't the page yet) */ if (!p.on) return true; const site = siteOf(r.url), to = await this.o.names.place(r.url), where = one(r.url);
    const word = C.publishes(r.method, r.url, r.body, to !== "here"); if (word) { this.o.told(`The page wanted to publish something (${word}). Kural stopped it: only the user does that.`); return false; }
    if (!first && (p.place === "here") !== (to === "here")) { this.o.told(to === "here" ? `The page wanted to go to ${site} on this computer. Kural stopped it.` : `The page wanted to go to ${site}. The app and websites are kept apart, with their own sign-ins, so it stayed. For a sign-in the user can take the page and do it there. Else open it with browser_open: ${where}`); return false; }
    if (!first && site !== siteOf(p.url) && !(p.place === "here" && to === "here") && !sites(site, to)) { this.o.told(`The page wanted to go to ${site}. Open it with browser_open: ${where}`); return false; }
    if (!C.writes(r.method)) return true; if (p.place === "far" || p.web) { const v = p.web && judge({ ...r, place: to }, p, { yes: this.yes > Date.now() }); return v ? this.request(r) : this.sends(r, site); } return this.request(r);
  }
  /** A form of a website: with the yes of its click, or asked for. */
  async sends(r, site) { if (this.form > Date.now()) { this.form = null; return true; } const ok = await this.hold({ what: "form", host: site, method: r.method, url: r.url }); if (!ok) this.o.told("The form was not sent: the user didn't say yes."); return ok; }
}
const one = (u) => u.slice(0, 500).replace(/[^\x21-\x7e]/g, "");
const hostPort = (u) => { try { return new URL(u).host; } catch { return ""; } };
/** The beginning of what a request sends, as text. */
const bodyOf = (d) => { let t = ""; for (const x of d || []) { if (x.bytes) t += Buffer.from(x.bytes).toString("utf8", 0, 65536); if (t.length > 65536) break; } return t; };
module.exports = { Gate, Names, judge, hostOf, bodyOf };
