// A chat (or an agent) and its page: what it asks before a call, the call itself, the line in the chat, and whose turn it is. One of these per chat (../claude/chat.js).
// The rule is ../claude/policy/browser.js. Before every call the page says what it would touch; a yes is for exactly that (sig), and the page looks again before it does it.
//   item   {k: "page", t, site, url, state: works | waits | yours | done | stopped | failed, steps: [t], n, pics: [path], why?, ms}     one for each piece of work: until the AI writes text or changes files
//   chat   web: {sites: {host: "yes" | "web"}}: what he said yes to. An agent uses those of the chat that leads it
const fs = require("fs"), path = require("path"), W = require("./words"), { tidy } = require("./tools"), { browserTool, webUrl, siteOf, wrong } = require("../claude/policy/browser"), { folder } = require("../claude/added");
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon)}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`)}}` : JSON.stringify(v)), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const STOP = "The user pressed Stop.", CLOSED = "The user closed the project, and the page went with it. Go on without a page.", USED = "The user has just used the page themselves, so nothing was done. Look at it again with browser_look: it may be different.", STEPS = 60, PICS = 12;

/** An app is a repository or a folder in one ("shop/web"): which repository, the rest, and what he calls it. */
const repoOf = (a) => a.repo.split("/")[0], underOf = (a) => a.repo.slice(repoOf(a).length + 1), nameOf = (a, r) => [r?.name || repoOf(a), underOf(a)].filter(Boolean).join("/");

class Browse {
  constructor(chat) { this.k = chat; this.yes = []; this.hand = ""; this.item = ""; this.runs = new Set(); this.waits = new Set(); this.holds = new Set(); this.last = null; this.used = false; this.idle = null; this.names = []; }
  get A() { return this.k.ctx.areas.browser; }
  /** Is there a browser? Without one its tools are left out. */
  get on() { return !!this.A?.on; }
  /** The chat whose answers count: an agent asks nothing twice that the chat was asked. */
  get top() { return this.k.lead || this.k; }
  /** The mode that counts: the chat that leads, or a spoken message may make it stricter. */
  get mode() { return this.k.c ? this.k.as : ""; }
  get sites() { return this.top.c?.web?.sites || {}; }
  call(name, a, signal) { this.A.join(this); return this.A.call(this.k.id, name, a, signal); }

  // ---------- before a call
  /** The app of the project: one that runs, else the first one whose folder he trusts. */
  app() {
    const k = this.k, repos = k.project?.repos || [], l = (k.ctx.S.apps[k.project?.id] || []).map((a) => ({ a, r: repos.find((r) => r.id === repoOf(a)) })).filter((x) => x.r?.trust === "yes" && !x.r.missing), x = l.find((x) => x.a.state === "run" && x.a.url) || l.find((x) => x.a.state === "start") || l[0];
    return x ? { id: x.a.id, name: nameOf(x.a, x.r), url: x.a.url, state: x.a.state, cmd: x.a.cmd, dir: path.join(x.r.dir, underOf(x.a)) } : null;
  }
  appAt(site) { const k = this.k, a = site && (k.ctx.S.apps[k.project?.id] || []).find((x) => x.url && siteOf(x.url) === site); return a ? { name: nameOf(a, k.project.repos.find((r) => r.id === repoOf(a))), url: a.url } : null; }
  /** What it would touch, and what the rule says. left: he said yes already to leave what was filled in. */
  async look(tool, i, cwd, signal, left) {
    const t = browserTool(tool), at = t === "browser_open" && i.url ? webUrl(i.url) : "", f = await this.call("about", { name: t, input: i, ...(at ? { to: at } : {}), sites: this.sites }, signal); let app = null;
    if (t === "browser_open" && !i.url && !i.go && !(f.url && i.width)) { app = this.app(); if (app) { const url = app.url || "http://localhost/"; f.to = { url, site: siteOf(url), place: "here" }; } } if (left) f.typed = false;
    const pc = this.top.computer, out = (f.to && t === "browser_open" ? f.to.place : f.place) === "far" && this.leaks(t, i); if (out) return { t, i, f, v: { deny: true, message: out }, app: null, to: "" }; const v = this.k.judge(tool, i, cwd, { facts: f, sites: this.sites, app: app ? { name: app.name, url: app.url, state: app.state, cmd: app.cmd } : this.appAt(f.site), moves: !!pc && pc.moves !== false }); return { t, i, f, v, app, to: f.to?.url || "" };
  }
  /** A value Kural knows as secret (from the project's .env files) never goes to a website: not in an address, not in a field. */
  leaks(t, i) { const all = t === "browser_open" ? [String(i.url || "").replace(/^(?:https?:\/\/)?(?:[^/?#@]*@)?[^/?#@]*/i, (x) => (x.match(/^(?:https?:\/\/)?([^/?#]*)@/i) || [])[1] || "") /* (whose website it is isn't the secret) */] : (i.fill || []).map((x) => x.value), known = (v) => { let d = v; try { d = decodeURIComponent(v); } catch { /* as it is */ } return [v, d].some((x) => this.k.E.hide.text(x) !== x); }; return all.some((v) => known(String(v ?? ""))) ? "This holds a secret value of the project (a password or a key). Kural never gives one to a website." : ""; }
  /** Must the app be started, and may it be? The same question as for its command in Bash. */
  start(x) { const a = x.app; if (!a || (a.state === "run" && a.url) || a.state === "start") return null; const v = a.cmd ? this.k.judge("Bash", { command: a.cmd }, a.dir) : { allow: true }; return v.deny ? { deny: `${a.name} doesn’t run, and Kural may not start it now. ${v.message}` } : v.allow ? { allow: true } : { ask: v }; }
  pass(x, page = {}) { if (page.site && page.what === undefined && !this.sites[page.site]) this.allowed(page.site, "yes"); /* (Auto) */ const m = !!page.held; this.yes = [...this.yes.slice(-19), { name: x.t, key: canon(x.i), i: x.i, f: x.f, to: x.to, app: x.app, start: !!x.app && !(x.app.state === "run" && x.app.url), sig: x.f.sig, mode: this.mode, yes: { machine: m, submit: !!page.submit || m, leave: !!page.leave || page.what === "commit" || m, grave: !!page.grave || m, ...(page.file ? { file: page.file } : {}) } }]; }

  /** Before the tool, from the hook. */
  async pre({ tool, input, cwd }) {
    const no = (reason) => ({ decision: "deny", reason: W.calm(reason) }), i = tidy(input), bad = wrong(browserTool(tool), i); if (!this.on) return no("There is no browser here now."); if (bad) return no(bad); if (this.hand === "person") return { decision: "ask", reason: "The user has the page." };
    try { await this.busy; const x = await this.look(tool, i, cwd), s = x.v.allow && this.start(x); if (x.v.deny || s?.deny) return no(x.v.message || s.deny); if (!x.v.allow || s?.ask) return { decision: "ask", reason: "Kural asks the user." }; this.pass(x, x.v.page); return { decision: "allow" }; } catch (e) { return no(this.fault(e)); }
  }
  fault(e) { if (!e.stop) this.k.ctx.log(`browser: ${e.stack}`); return e.stop ? W.calm(e.message) : "Kural could not do this."; }
  /** He is asked, as often as it takes. Returns what a permission question gets. */
  async ask({ tool, input, cwd, signal }) {
    const k = this.k, no = (message) => ({ allow: false, message: W.calm(message) }), i = tidy(input), t = browserTool(tool), over = () => !k.turn || k.turn.ended || k.halting || this.away || signal?.aborted; let left = false; const bad = wrong(t, i); if (bad) return no(bad);
    try {
      for (;;) {
        if (over()) return no(this.stopped); if (this.hand === "person") { if (!(await this.given(signal))) return no(this.stopped); if (t === "browser_act") return no(USED); continue; }
        const x = await this.look(tool, i, cwd, signal, left), v = x.v; if (over()) return no(this.stopped); if (v.deny) return no(v.message); let p = v.page || {}, item = v.ask ? W.card(p) : null;
        if (v.allow) { const s = this.start(x); if (s?.deny) return no(s.deny); if (!s?.ask) { this.pass(x, p); return { allow: true, input }; } p = { what: "start" }; item = { what: s.ask.remote ? "robot" : "permission", page: "start", t: `Start ${x.app.name}?`, s: s.ask.remote ? "Its command may reach another computer." : "Its command runs until you stop it in the preview.", code: x.app.cmd, ...(s.ask.remote ? { verb: "start it" } : {}), buttons: [["Start", "yes"], ["Not now", "no"]] }; }
        const was = this.show("waits"), a = await k.card(item, signal); this.show(was); if (!a || over()) return no(this.stopped); if (a.key === "again") continue; if (a.words && !a.key) return no(`The user answered in their own words instead of yes or no: ${a.words}`);
        if (p.what === "type") { this.call("give", {}).catch(() => {}); this.hand = "ai"; this.settled(true); return no(a.key === "yes" ? "The user has typed it themselves. Kural didn't see it. Look at the page again and go on from there." : "The user doesn't want to type it now. Go on without it, and say what is missing."); }
        if (a.key === "web") { this.allowed(p.site, "web"); continue; } if (a.key !== "yes") return no(p.what === "start" ? "The user doesn't want the app started now." : p.what === "site" || p.what === "near" ? `The user doesn't want ${p.site} opened. Go on without it, and don't try another way.` : "The user said no. Don't try it another way.");
        if (p.what === "site") { this.allowed(p.site, "yes"); continue; } if (p.what === "commit" && t === "browser_open") { left = true; if (x.f.to && x.f.url !== x.f.to.url) continue; } this.pass(x, p); return { allow: true, input };
      }
    } catch (e) { return no(over() ? this.stopped : this.fault(e)); }
  }
  /** His yes to a site counts for the chat and all its agents: who asks the same at this moment has it, too. */
  allowed(site, what) { const top = this.top; top.set({ web: { ...top.c.web, sites: { ...this.sites, [site]: what } } }); for (const b of this.A.all) if (b !== this && b.k.c && b.top === top) for (const i of b.k.openAsks()) if (i.page === "site" && i.site === site && b.k.asks.has(i.id)) b.k.settle(i.id, { key: "yes" }, "Allowed"); }

  // ---------- the person has it
  /** Until they give it back (true), or nobody waits any more (false). */
  given(signal) { if (this.hand !== "person") return Promise.resolve(true); const was = this.show("yours"); this.k.sub("You have the page"); return new Promise((r) => { const end = (ok) => { this.waits.delete(end); signal?.removeEventListener("abort", off); this.show(was === "yours" ? "works" : was); r(ok); }, off = () => end(false); this.waits.add(end); signal?.addEventListener("abort", off); }); }
  settled(ok) { for (const w of [...this.waits]) w(ok); }
  /** "Go on", or their next message. */
  goOn() { const l = this.k.c ? this.k.openAsks().filter((i) => i.page === "type" && this.k.asks.has(i.id)) : []; if (this.hand === "person") { this.hand = "ai"; this.call("give", {}).catch(() => {}); this.settled(true); } for (const i of l) this.k.settle(i.id, { key: "yes" }, "Go on"); }
  heard(m) {
    if (m.ev === "held") return void this.held(m).catch((e) => { this.k.ctx.log(`browser: ${e.stack}`); this.call("release", { id: m.id, ok: false }).catch(() => {}); }); if (m.ev !== "hand") return;
    if (m.hand === "person") { this.hand = "person"; for (const c of this.holds) c.abort(); } else this.goOn();
  }
  /** Something the page wants by itself. It waits in the frame until he has said it. */
  async held(m) {
    const k = this.k, end = (ok) => this.call("release", { id: m.id, ok }).catch(() => {}); if (!k.turn || k.halting || k.turn.ended) return end(false); const c = new AbortController(), was = this.show("waits"); this.holds.add(c); let a;
    try { do a = await k.card(W.held(m, this.name || this.names.at(-1) || "The page"), c.signal); while (a?.key === "again" && k.turn && !k.halting); } finally { this.holds.delete(c); this.show(was); } await end(a?.key === "yes");
  }

  // ---------- the call
  /** From the tool server, or from ChatGPT's tools: only one that was just let through, word for word, and once. One after the other. */
  take(tool, args, gone) {
    const k = this.k, t = browserTool(tool), key = canon(tidy(args)), n = this.yes.findIndex((x) => x.name === t && x.key === key && x.mode === this.mode); if (n < 0 || !k.turn || k.turn.ended || k.halting) return Promise.resolve({ text: "Kural did not let this through. Call the tool by itself.", isError: true }); const [x] = this.yes.splice(n, 1);
    const p = Promise.resolve(this.busy).then(() => this.go(x, gone)); this.busy = p.catch(() => {}); return p;
  }
  async go(x, gone) {
    const k = this.k, c = new AbortController(), signal = gone ? AbortSignal.any([c.signal, gone]) : c.signal, bad = (text) => ({ text, isError: true }), act = x.name === "browser_act"; if (!k.turn || k.turn.ended || k.halting || this.away) return bad(this.stopped); this.runs.add(c); clearTimeout(this.idle); let r = null, more = [];
    try {
      if (this.hand === "person") { if (act) return bad(USED); if (!(await this.given(signal))) return bad(this.stopped); } this.used = true; if (x.start) this.begin(x, `Starts ${x.app.name}`); const to = x.start ? await this.started(x.app, signal) : x.to; this.begin(x, "", to);
      if (x.name === "browser_open") { for (let n = 0; ; n++) { r = await this.call("open", { ...(to ? { url: to } : {}), ...(x.i.go ? { go: x.i.go } : {}), ...(x.i.width ? { width: x.i.width } : {}), sites: this.sites, ...(x.start && n < 20 ? { retry: true } : {}) }, signal); if (!x.start || n >= 20 || !/CONNECTION_REFUSED|EMPTY_RESPONSE/.test(r.failed || "")) break; await wait(500); if (signal.aborted) return bad(this.stopped); } }
      else r = await this.call(act ? "act" : "look", act ? { input: x.i, sig: x.sig, yes: x.yes, sites: this.sites } : { ...x.i, sites: this.sites }, signal);
      if (this.hand !== "person") this.hand = "ai"; if (r.closed) { this.put({ url: "" }); this.fresh = null; } else { this.named(r.site); this.put({ url: r.url, site: r.site, why: r.failed ? W.failed(r.failed) : undefined }); this.fresh = !r.failed && (x.name === "browser_open" || (act && r.much)) ? (await this.pic(signal), null) : act && !r.failed ? true : this.fresh; }
      if (r.failed && /CONNECTION_REFUSED/.test(r.failed) && r.place === "here" && this.app() && (!this.app().url || this.app().state !== "run")) more = ["The project's app doesn't run. Call browser_open without url: then Kural starts it."];
      const pic = r.picture ? [{ type: "image/jpeg", data: Buffer.from(r.picture).toString("base64") }] : []; return { text: W.told(r, { hide: (t) => k.E.hide.text(t), more }), ...(pic.length ? { pics: pic } : {}), ...(r.failed ? { isError: true } : {}) };
    } catch (e) { const t = signal.aborted || k.halting ? this.stopped : this.fault(e); if (!signal.aborted && !k.halting && (x.start || x.name === "browser_open") && !r) this.put({ why: t }); return bad(e.out ? `${t}\n<kural_added name=${JSON.stringify(`output of ${x.app.name}`)}>\n${W.calm(k.E.hide.text(e.out))}\n</kural_added>` : t); }
    finally { this.runs.delete(c); if (k.turn && !k.turn.ended && !k.halting && !this.runs.size && !this.waits.size && !k.openAsks().length) k.sub("Thinking"); }
  }
  /** The app runs and has an address. */
  async started(a, signal) {
    const k = this.k, apps = k.ctx.areas.projects, of = () => (k.ctx.S.apps[k.project?.id] || []).find((x) => x.id === a.id), fail = (t, out = "") => Object.assign(new Error(t), { stop: true, out }), t0 = Date.now(); if (a.state !== "start") try { await apps.handlers["app.start"]({ project: k.project.id, app: a.id }); } catch (e) { throw e.why ? fail(e.message) : e; } await wait(200);
    for (;;) { const s = of(); if (signal.aborted) throw fail(this.stopped); if (s?.state === "run" && s.url) return s.url; if (!s || s.state === "crash" || s.state === "off") throw fail(`${a.name} didn’t start. ${s?.note || ""}`.trim(), s?.out.slice(-20).join("\n")); if (Date.now() - t0 > this.A.opt.start) throw fail(`${a.name} has no address yet. ${s.note || ""}`.trim(), s.out.slice(-20).join("\n")); await wait(150); }
  }

  // ---------- its line in the chat
  named(site) { const n = this.appAt(site)?.name || site; if (!n) return; this.name = n; if (this.names.at(-1) !== n) this.names = [...this.names.filter((x) => x !== n && x !== site) /* the app was only an address before it ran */, n]; const i = this.it; if (i && !["done", "stopped", "failed"].includes(i.state)) this.put({ t: `${this.acts ? "Uses" : "Looks at"} ${W.and(this.names.slice(-2))}` }); }
  get it() { return this.item && this.k.c ? this.k.item(this.item) : null; }
  put(set) { if (this.it) this.k.put(this.item, set); }
  /** Another state, and which one it was. */
  show(state) { const i = this.it, was = i?.state || "works"; if (i && was !== state && !["done", "stopped", "failed"].includes(was)) this.k.put(this.item, { state }); return was; }
  begin(x, words, to = "") {
    const k = this.k, site = siteOf(to || x.f.url || ""), name = x.app?.name || this.appAt(site)?.name || site || "the page", t = words || W.step(x.name, x.i, x.f, name); k.sub(t); if (x.name === "browser_act" && (x.i.click !== undefined || x.i.fill || x.i.key || x.i.at || x.i.file)) this.acts = true;
    const i = this.it; if (!i) { k.closeAns(); k.closeStep(); this.names = [name]; this.name = name; this.t0 = Date.now(); this.item = k.add({ k: "page", t: `${this.acts ? "Uses" : "Looks at"} ${name}`, site, url: to || x.f.url || "", state: "works", steps: [t], n: 1, pics: [] }); return; }
    const steps = [...i.steps, t]; this.put({ state: "works", steps: steps.slice(-STEPS), n: (i.n || i.steps.length) + 1, why: undefined }); if (!i.steps.length || to) this.named(site);
  }
  /** A small picture of it, in the chat's own folder. */
  async pic(signal, item = this.item) {
    const i = item && this.k.c && this.k.item(item); if (!i) return; const b = await this.call("snap", {}, signal).catch(() => null); if (!b?.length || !this.k.c || !this.k.item(item)) return; const dir = path.join(folder(this.k.ctx.data, this.k.id), "..", "page"), f = path.join(dir, `${Date.now().toString(36)}-${(this.nth = (this.nth || 0) + 1)}.jpg`);
    try { fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.writeFileSync(f, Buffer.from(b), { mode: 0o600 }); } catch (e) { return void this.k.ctx.log(`page picture: ${e.message}`); } const l = [...(this.k.item(item).pics || []), f]; for (const old of l.length > PICS ? l.splice(1, l.length - PICS) : []) fs.rm(old, { force: true }, () => {}); this.k.put(item, { pics: l });
  }
  /** This piece of work is over: the AI writes text, or changes files. */
  over(state) {
    const i = this.it, item = this.item; if (!i) { this.item = ""; this.acts = false; return null; } this.k.put(item, { state: state || (i.why ? "failed" : "done"), t: `${i.why && !i.pics.length && !this.acts ? "Couldn’t open" /* it never saw one */ : this.acts ? "Used" : "Looked at"} ${W.and(this.names.slice(-2))}`, ms: Date.now() - (this.t0 || Date.now()) }); this.item = ""; this.acts = false; const p = this.fresh === true ? this.pic(undefined, item) : null; this.fresh = null; return p;
  }
  /** The answer ended. The page stays, and is an ordinary page of theirs; ten minutes later it closes when nobody looks at it. An agent's closes with it. */
  end(stopped) {
    this.yes = []; for (const c of [...this.holds]) c.abort(); this.settled(false); const p = this.over(stopped ? "stopped" : ""); if (!this.used) return; this.used = false; this.hand = ""; const go = () => { if (this.k.agent) return this.close(); this.call("rest", {}).catch(() => {}); this.later(); }; if (p) p.finally(() => { if (!this.k.turn || this.k.turn.ended) go(); }); else go();
  }
  later() { clearTimeout(this.idle); this.idle = setTimeout(async () => { if (this.k.busy) return; const r = await this.call("close", { idle: true }).catch(() => ({})); if (r?.shown && !this.k.busy) this.later(); }, this.A?.opt.idle || 600000); this.idle.unref?.(); }
  /** What the AI hears when its work with the page ends. Its chat goes on after the project was closed. */
  get away() { return !!(this.k.c && this.k.ctx.S.projects.find((x) => x.id === this.k.c.project)?.closed); }
  get stopped() { return this.away && this.k.turn && !this.k.turn.ended && !this.k.halting ? CLOSED : STOP; }
  /** Stop: what runs ends now. */
  halt() { this.yes = []; for (const c of [...this.runs]) c.abort(); this.runs.clear(); for (const c of [...this.holds]) c.abort(); this.settled(false); if (this.used && this.on) this.call("rest", {}).catch(() => {}); if (this.hand) this.hand = ""; }
  /** The chat goes away. */
  close() { clearTimeout(this.idle); this.halt(); if (this.on && this.A.all.includes(this)) { this.call("close", { end: true }).catch(() => {}); this.A.leave(this); } this.hand = ""; }
}
module.exports = { Browse, browserTool };
