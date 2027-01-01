// One chat with its `claude`: what he sends, what comes back, what is asked. Everything he sees goes through ctx.chats.ev(), so it
// is on disk before a page hears of it. One answer is a "turn". Events of Claude are handled one after another (this.q).
//
// Agents (agents.js) are chats with `parent`. Private fields of a chat (never in the list): claude {id, ok, cwd, turn, told, stands} · allow [repositories he allowed in this chat] ·
// always {key, kinds} · named "auto" | "his".
const fs = require("fs"), path = require("path"), os = require("os"), crypto = require("crypto");
const { family, ofCmds, end, born } = require("./family"), B = require("./bound"), { Claude } = require("./process"), { killTree } = require("./killtree"), { Tail, clean } = require("./tail"), S = require("./steps"), P = require("./prompt");
const { TOOL: THERE } = require("./policy/computer"), { GUARDED, hosts } = require("./policy/far"), { decide, allowKind } = require("./policy/permission-policy"), { within, isHomeOrAbove, runsLater, real, expand } = require("./policy/paths"), { inside } = require("../projects/paths"), { plainRead, secretAt } = require("./policy/plain"), leaveOut = require("./policy/grep"), usage = require("./context"), { isAtlassianRead } = require("./policy/atlassian"), { NAMES, CREW_NAMES } = require("./policy/agents"), { branch: branchOf, where: gitOf, stands } = require("../changes/git");
const { InChat, OTHER } = require("../ai/in-chat");       // another AI helps: its card, its line, its pictures
const { TABLE: AIS, aiOf } = require("../ai/table"), { ChatGPT } = require("../chatgpt/process"), G = require("../chatgpt/prompt"), { hisPath } = require("../core/path");      // the chat runs on ChatGPT: the same messages from another program
const { Browse, browserTool } = require("../browser/in-chat"), { NAMES: PAGES } = require("../browser/tools");      // the AI uses a page: its questions, its line, whose turn it is
const { added, folder, madeIn, ready } = require("./added"), { Team } = require("./agents");      // helpers that work for a chat, each a chat of its own
const { effortOf } = require("../../protocol/efforts.mjs"), { kindOf: troubleOf } = require("./account"), { Written, WRITES } = require("./written"), { isSecret } = require("../core/secrets");
const TOOLS = ["Read", "Grep", "Glob", "Edit", "Write", "NotebookEdit", "Bash", "WebSearch", "WebFetch", "AskUserQuestion", "Skill", "ToolSearch", "TaskStop"], QUIET = new Set(["ToolSearch", "TaskStop", "Skill"]);
const YES = /^(yes|yep|ok|okay|sure|do it|go ahead|run it|ja|klar)[.! ]*$/i, FLUSH = 66, THOUGHT = 8000 /* letters of thinking kept per answer, the newest */, TELLS = 250;
// An answer's summary at its top: what a notification says.
const inShort = (t) => /^\s*\*\*In short:?\*\*:?\s*([^]*?)(?:\n\s*\n|$)/.exec(t || "")?.[1] || t;
const plainText = (t) => S.short(String(inShort(t) || "").replace(/```[\s\S]*?```/g, " ").replace(/^\s*\|.*$/gm, (l) => l.replace(/\|/g, " ")).replace(/`|\*\*|^\s*[#>]+ /gm, "").replace(/(^|\s)\*([^*\s][^*]*)\*/g, "$1$2").replace(/!?\[([^\]]*)\]\([^)]*\)/g, "$1"), 140);

/** The message (or plan) an answer belongs to. */
const askedBy = (c) => c.items.findLast((x) => (x.k === "me" && !x.wait && !x.joined) || (x.k === "plan" && x.state === "built"));
/** What an answer that goes on by itself counts from. After a stop its next part counts from 0: the stopped part keeps its time (3C14). */
const sofar = (c) => { const i = askedBy(c); return i && !c.items.slice(c.items.indexOf(i)).some((x) => x.k === "stop") ? i.spent || 0 : 0; };
/** The time of an answer, without the time it waited for him. It also stands on the message it belongs to: the chat itself only knows
 *  the last one. until: now, or 0 when the clock already stands still. */
function worked(ctx, c, until) {
  const spent = (c.spent || 0) + (until ? Math.max(0, until - c.t0) : 0), i = askedBy(c); if (i) ctx.chats.ev(c, { k: "set", id: i.id, set: { spent } }); return { spent };
}
/** What "Always" on a card would hold for, or null: what is dangerous or leaves the computer is asked each time. */
const kindOf = (tool, v) => (v.allow || v.main || v.risky || v.access || v.private || v.secret ? null : allowKind(tool));
class Chat {
  constructor(E, id) { this.E = E; this.ctx = E.ctx; this.id = id; this.p = null; this.turn = null; this.sent = new Map(); this.asks = new Map(); this.running = new Map(); this.wrote = new Map(); this.passed = new Map(); this.back = new Map(); this.early = new Map(); this.knew = new Map(); this.known = new Map(); this.suites = new Map(); this.later = new Map(); this.senders = new Map(); this.disarmed = new Set(); this.tale = new Map() /* what the AI hears after a call (Plan) */; this.helps = new InChat(this); this.rules = this.ctx.areas.rules?.chat(this) || null; /* what always holds for the project: ../rules */ this.team = new Team(this); this.web = new Browse(this); this.q = Promise.resolve(); this.halting = false; }
  get c() { return this.ctx.chats.get(this.id); }
  /** Which AI it runs on: the one that works on the answer now, else the one of its model. acc: what may stop it (account.js of each). N: its name. */
  get ai() { return this.turn?.ai || aiOf(this.c?.model); }
  get acc() { return this.ai === "codex" ? this.E.gpt : this.E.account; }
  get N() { return AIS[this.ai].name; }
  /** Is it an agent, and which chat leads it (./agents.js)? */
  get agent() { return !!this.c?.parent; }
  /** Does it take part in a conversation of agents (./group.js)? */
  get speaks() { return !!this.c?.agent?.group; }
  get lead() { const id = this.c?.parent; return id && this.ctx.chats.get(id) ? this.E.chat(id) : null; }
  get project() { return this.ctx.S.projects.find((p) => p.id === this.c.project); }
  /** The folders that are there. Claude starts in the first one, so one whose authors he trusts stands there if there is any. */
  get repos() { const l = (this.project?.repos || []).filter((r) => !r.missing && fs.existsSync(r.dir)), yes = l.filter((r) => r.trust === "yes"); return [...yes, ...l.filter((r) => r.trust !== "yes")]; }
  /** How Claude starts. A folder without his yes to "Do you trust the authors?" (not asked counts as no) gives Claude nothing of its own: it is
   *  not named at the start, so its hooks, servers and skills stay out, and the others work as always. When Claude has to stand in such a
   *  folder, or one lies inside a trusted one, no folder's own settings count. */
  get start() { const l = this.repos, yes = l.filter((r) => r.trust === "yes"), no = l.filter((r) => r.trust !== "yes"), trusted = !!yes.length && !no.some((n) => yes.some((y) => within(n.dir, [y.dir]))); return { cwd: l[0]?.dir, dirs: (trusted ? yes : l).slice(1).map((r) => r.dir), trusted }; }
  /** The role that answers here (../roles), or null. as: the mode that counts. An agent never has more than the chat that leads it. */
  get role() { return this.ctx.areas.roles?.of(this.c) || null; }
  get as() { const lead = this.lead; const own = lead ? lead.team.mode(this) : this.c.mode; return own === "auto" && (this.spoken() || lead?.spoken()) ? "agent" : own; }
  /** How hard it works: as he chose it here, an agent as the chat that leads it; what its model has of that (protocol/efforts.mjs). "": the model has no such setting, or his program doesn't know it. */
  get effort() { return effortOf(this.model, this.c?.effort || this.lead?.c.effort || ""); }
  /** The entry of the model that answers here: {id, name, efforts, usual}, or undefined. */
  get model() { const g = aiOf(this.c?.model) === "codex", s = g ? this.ctx.S.ais?.codex : this.ctx.S.claude, l = s?.models || []; return [...l, ...(s?.more || [])].find((m) => m.id === this.c?.model) || l[0]; }
  /** Ultracode: big work is planned and shared among agents by itself. Only in a chat that may lead some, with a model that has efforts. */
  get ultra() { return !!this.c?.ultra && !this.agent && !!this.effort; }
  /** What it must hear about its role, or "" when it knows. The chat says who answers from here, once somebody did. */
  plays(told) {
    const R = this.ctx.areas.roles, r = this.role, key = R?.keyOf(r) || "", was = this.c.claude?.face || null, face = r && { name: r.name, sign: r.sign, color: r.color }; if (!R) return ["", key, was];
    if ((was?.name || "") !== (face?.name || "") && !this.agent && this.c.items.some((i) => i.k === "ans" || i.k === "plan")) this.add({ k: "line", t: face ? `${face.name} answers from here.` : `Kural answers from here, without the role ${was.name}.` });
    return [(told.role || "") === key ? "" : r ? R.text(r, this.agent && !this.speaks) : R.over(was?.name), key, face];
  }
  /** The other computer this chat works on: {id, name, moves, ...} or null. */
  get computer() { return (this.c?.device && this.ctx.areas.devices?.get(this.c.device)) || null; }
  /** What a running process was started with. Another one needs a new process (the conversation goes on). */
  get shape() { const x = this.start; return JSON.stringify([x.cwd, x.dirs, x.trusted, this.computer?.id || "", aiOf(this.c?.model)]); }
  /** Another effort counts from the next message on, in the running program: the conversation and what runs in the background go on. false: an older Claude Code can't, so it is started anew. */
  async works(p) { const e = this.effort; if (p.ai === "codex" || (p.effort || "") === e) return true; if (!(await p.ask({ subtype: "apply_flag_settings", settings: { effortLevel: e || null } }, 5000))) return false; p.effort = e; return true; }
  /** What he set up for Claude (../skills, ../plugins): the program is started with it. Another one is started anew for his next message, but not while a command runs in the background: that would end with it. */
  get setup() { return this.ai === "codex" ? "" : `${this.E.setup || 0} ${this.ctx.areas.skills?.mark(this.start) || ""}`; }
  setupOld() { const p = this.p; if (p.setup === this.setup) return false; if (!this.back.size) return true; if (!p.saidSetup) { p.saidSetup = true; this.add({ k: "line", t: "What you changed in Skills or Connectors counts here once the command in the background has ended. What you switched off is off now." }); } return false; }
  /** A skill Kural just wrote or deleted: the program that runs sees such a file only after a moment, and his message may name it. */
  async reread(t) { const p = this.p, n = this.ctx.areas.skills?.n; if (t.ai !== "codex" && p.skills !== n) { p.skills = n; await p.ask({ subtype: "reload_skills" }, 4000); } return t.ended || this.p !== p || p.gone ? null : ""; }
  /** The chat leaves that computer, or its answer was stopped: what still runs there ends, and the token with it. */
  unlink() { const d = this.dev; this.dev = null; d?.end(); for (const [id, x] of this.asks) if (x.v?.computer && x.v.computer.id !== this.c?.device) { const n = x.v.computer.name; this.settle(id, { key: "gone", note: `The user took ${n} out of this chat, so this was not done there. Go on without it, and say what is left to do.` }); if (this.c && this.turn && !this.halting) this.add({ k: "line", t: `Not done: this chat doesn’t work on ${n} any more.` }); } }
  /** A call comes from the tools of that computer: it runs only when it is one that was just allowed, word for word, and only once. */
  may(tool, args, dev) {
    if (!this.turn || this.halting) return null; const same = (a = {}, b = {}) => ["command", "path", "content", "timeout_seconds"].every((k) => String(a[k] ?? "") === String(b[k] ?? "")); const x = [...this.running.values()].find((x) => x.tool === `mcp__device__${tool}` && !x.used && x.ready && same(x.input, args)); if (!x) return null;
    if (dev.moves !== false && !x.held && (tool === "run_command" || tool === "write_file")) return null; x.used = true; return x;      // (he said a moment ago that it can move)
  }
  /** The answer changed: an idle process was started with the old one. (After a new yes a command in the background may go on; the next message starts anew.) */
  trust() { const x = this.start; if (this.p && !this.p.gone && !this.busy && ((this.p.shape !== this.shape && !(x.trusted && this.back.size)) || (this.p.setup !== this.setup && !this.back.size))) this.free(); }
  get busy() { return !!this.turn; }
  get changes() { return this.ctx.areas.changes || {}; }
  ev(e) { return this.c ? this.ctx.chats.ev(this.id, e) : null; }
  add(item, sure) { return this.ctx.chats.add(this.id, item, sure); }
  put(id, set) { this.ev({ k: "set", id, set }); if (this.agent && ("done" in set || set.off)) this.lead?.team.asked(id, set); }
  set(set) { const c = this.c; if (c && Object.keys(set).some((k) => JSON.stringify(c[k]) !== JSON.stringify(set[k]))) { this.ev({ k: "chat", set }); if (c.parent) this.lead?.team.saw(this, set); } }
  item(id) { return this.c.items.find((i) => i.id === id); }
  waiting() { return this.c.items.filter((i) => i.k === "me" && i.wait); }
  do(f) { return (this.q = this.q.then(f).catch((e) => { this.ctx.log(`chat ${this.id}: ${e.stack}`); return this.broken(e); }).catch((e) => this.ctx.log(`chat ${this.id}: ${e.stack}`))); }      // (never a rejected promise: everything after it would get the old error)
  /** A mistake in Kural must not leave a chat that looks as if it worked. */
  async broken(e) {
    const t = this.turn; if (!t) return; const stop = this.noRoom(e) || { why: "error", t: "Kural made a mistake. Your message is kept.", raw: e.message }; try { this.free(); await this.end(t, stop); } catch (x) { this.ctx.log(`chat ${this.id}: ${x.stack}`); }
    if (this.turn !== t) return; this.turn = null; if (!this.c) return; const { held, ...line } = stop; this.add({ k: "stop", ...line }); this.set({ status: "idle", sign: "", writing: "", tail: "", cut: true, sub: "Stopped" });      // the end itself went wrong
  }
  /** Was it the disk? Then it goes on when there is room; the fourth time in a row he decides. null: something else. */
  noRoom(e, t = "") { const full = this.ctx.disk.failed(e); if (!full) return null; this.fulls = (this.fulls || 0) + 1; const held = this.fulls < 4; return { why: "error", t: (t !== full && t) || (held ? full : full.split(". ")[0] + "."), ...(held ? { held } : {}) }; }
  /** What the list of changes does after a tool. It must not keep an answer from ending: what it missed it finds at the end of the answer. */
  async kept(f) { try { return await f(); } catch (e) { if (!this.ctx.disk.failed(e)) this.ctx.log(`changes: ${e.stack}`); } }
  here() { return [].concat(this.ctx.S.place.shown || []).includes(this.id); }   // on his screen, in any pane, not only the one opened last
  tell(kind, t) { if (!this.agent && !this.here()) this.ctx.emit("tell", { chat: this.id, project: this.c.project, kind, t }); }
  sub(t) { if (this.turn && !this.halting && !this.openAsks().length) this.set({ sub: t }); }

  // ---------- sending
  /** from: another agent wrote it (group.js). */
  send(text, chips = [], by = "", keep = false, from = "") {
    this.secrets(); if (this.speaks) { const l = chips.filter((c) => c.k !== "open" && !(c.in && c.path)), bad = l.find((c) => !c.path && !(typeof c.data === "string" && c.k === "paste")); if (bad) throw this.ctx.no("chips", `${bad.t} can’t go into the conversation, only text and files of the project.`); text = [text.trim(), ...l.map((c) => (c.path ? `\`${c.path}\`` : c.data))].filter(Boolean).join("\n\n"); this.lead?.team.talk.say(this.c.agent.group, text, this.id); return void this.set({ draft: { text: "", chips: [] } }); } if (this.agent && !this.busy) this.lead.team.able(this.id);
    text = text.trim(); const open = this.open(chips.find((c) => c.k === "open")); chips = added(chips.filter((c) => c.k !== "open" && (!c.in || P.mentioned(text, c.t, c.k))), { dir: folder(this.ctx.data, this.id), rel: (f) => this.inRepo(f) }); if (!text && !chips.length) return; if (open) chips.push(open); if (!this.agent && !this.busy && this.acc.asks()) { this.E.held.delete(this.id); this.acc.yes(); } /* "free again. Continue?": a message is his answer */ const first = !this.c.items.some((i) => i.k === "me"), blocked = !this.agent && this.acc.blocked(), wait = this.busy || !!blocked || !!this.waiting().length;       // (what waits already goes first)
    const id = this.add({ k: "me", t: text, chips, ...(by === "voice" || by === "lead" ? { by } : {}), ...(from ? { from } : {}), ...(wait ? { wait: true } : {}) }, true); this.set({ ...(keep ? {} : { draft: { text: "", chips: [] } }), at: Date.now() });      // (keep: it didn't come from the box, 5A1)
    this.web.goOn(); if (this.agent) return this.busy ? this.pass(this.item(id)) : this.lead.team.again(this, id); if (first) this.E.name(this, P.meaning(text, chips) || chips[0].t);
    if (this.busy) return this.pass(this.item(id)); if (blocked) return this.hold(); this.over(); this.begin(wait ? this.waiting() : [this.item(id)]);
  }
  /** The file he has open in Code, with the lines he marked, as they are now: a message that waits is read when he has long moved on. */
  open(c) {
    const p = typeof c?.path === "string" ? c.path : "", abs = p && this.abs(p); if (!abs) return null; const name = path.basename(p); if (secretAt(abs, this.repos.map((r) => r.dir))) return { k: "open", path: p, t: name };
    const from = Number.isInteger(c.from) && c.from > 0 ? c.from : 0, to = from && Number.isInteger(c.to) && c.to > from ? c.to : from; let text = String(c.data?.text || ""); if (from && !text) try { text = String(this.ctx.areas.projects?.marked?.(this.c.project, p, from, to) || ""); } catch (e) { this.ctx.log(`marked: ${e.message}`); }
    return { k: "open", path: p, t: `${name}${from ? ` L${from}${to > from ? `-L${to}` : ""}` : ""}`, ...(from ? { from, to } : {}), ...(from && text ? { data: { text: text.slice(0, 20000) } } : {}) };
  }
  /** A path on the disk as "repo/path" when it lies in a repository, else "". top: the repository's own folder counts too. */
  inRepo(f, top = false) { const [r] = (path.isAbsolute(f) ? this.repos : []).map((x) => [x.id, inside(x.dir, f)]).filter((x) => x[1] || (top && x[1] === "")).sort((x, y) => x[1].length - y[1].length); return r ? [r[0], ...r[1].split(path.sep).filter(Boolean)].join("/") : ""; }
  /** It can't go out now (no internet, signed out, limit): it waits, and goes out by itself. */
  hold() { this.E.held.add(this.id); this.set({ cut: true, sub: "Waits" }); }
  over() { const s = this.c.items.filter((i) => i.k === "stop" && !i.over); for (const i of s) this.put(i.id, { over: true }); }
  /** It waits for nothing of its own, only for agents of its last answer. */
  crewOnly() { return !this.waiting().length && !this.c.items.some((i) => i.k === "stop" && !i.over); }
  /** self: Kural goes on by itself, with those that can work now. */
  goOn(self = false) {
    if (this.busy) return; if (this.speaks) return this.lead?.team.talk.go(this.c.agent.group); if (this.agent) return void this.lead.team.resume([this.lead.team.able(this.id)]); const talk = this.team.talk.cut(); if (talk && !this.waiting().length && !this.team.stopped(true).length) return this.team.talk.go(talk.id); const cut = this.team.stopped(true).filter((r) => !self || this.team.can(r)), l = this.waiting(), was = this.c.items.findLast((i) => i.k === "stop" && !i.over), asked = this.c.items.some((i) => i.k === "me" && !i.wait); this.over(); this.E.held.delete(this.id);
    // the model wasn't his: nothing was done yet, so the same message goes to the one he took instead
    const last = was?.why === "model" && !l.length ? this.c.items.findLastIndex((i) => i.k === "me" && !i.wait) : -1, same = last >= 0 && !this.c.items.slice(last).some((i) => ["ans", "step", "files"].includes(i.k)) ? [this.c.items[last]] : null;
    this.begin(same || l, same ? {} : was && asked ? { say: "Your last answer was cut off. Look at what is done already, then go on where you stopped." } : l.length ? {} : { say: "Go on." });
    if (cut.length) { const names = this.team.resume(cut); this.turn.first.more.say = [this.turn.first.more.say, `Your agents that were stopped with it work again: ${names.length > 20 ? `all ${names.length}` : names.map((n) => `"${n}"`).join(", ")}. Don't do their part and don't start them anew: call wait_for_agents.`].filter(Boolean).join("\n\n"); }
    if (talk) this.team.talk.go(talk.id);
  }
  /** "Compact now": Claude Code (or ChatGPT) summarises the conversation so far. It is no answer to anybody, so no message stands for it. */
  compact() {
    if (this.busy) throw this.ctx.no("busy", "Kural still works. Stop it first."); if (!this.c.claude?.ok) throw this.ctx.no("none", "There is nothing to compact yet."); if (this.acc.blocked()) throw this.ctx.no("blocked", `${this.N} can’t be used just now.`); if (this.ai === "codex" && !(this.p?.ai === "codex" && !this.p.gone)) throw this.ctx.no("none", "Nothing to compact: ChatGPT hears a short form of this conversation with your next message.");
    clearTimeout(this.idle); const n = (this.c.claude.turn || 0) + 1, t = (this.turn = this.fresh(n, aiOf(this.c.model))); t.compact = true; t.first = { ids: [], more: {} };
    this.set({ claude: { ...this.c.claude, turn: n }, status: "run", sub: "Compacting", sign: "", t0: t.t0 }); this.do(() => this.go(t));
  }
  compacted(t, failed = "") {
    if (t.ended) return; t.ended = true; this.turn = null; if (!this.c) return; this.set({ status: "idle", sub: "" }); if (failed) this.add({ k: "line", t: `Couldn’t compact the conversation. ${this.why(failed)}` });
    this.context(); const l = this.waiting(); if (l.length) this.begin(l); else this.rest();
  }
  /** What went wrong, in one plain sentence. */
  why(raw) { const k = troubleOf(raw); return k === "offline" ? "There is no internet." : k === "busy" ? `${this.N} doesn’t answer just now.` : k && this.ai !== "codex" ? this.acc.failed(raw).t : S.short(raw, 160); }
  /** How full the conversation is, from the running program. or: what to keep when it can't say. anew: another model answers now, its window is another one. */
  async context(or, anew) {
    const p = this.p, now = p && !p.gone && p.info ? usage.read(await p.ask({ subtype: "get_context_usage", detail: "full" }, 8000)) : null;
    if ((this.p === p || !p) && this.c && (now || or)) this.set({ context: (now && (p.knows || anew ? now : usage.steady(now, this.c.context))) || or });
  }
  /** While it works the message goes to Claude at once: it reads it at its next step. The echo says when. */
  pass(item) { const t = this.turn, up = t?.live && this.p && !this.p.gone; if (this.halting) return; if (t?.parked && !up) return this.team.wake(t, [item]); if (!up) return; t.parked = false; const was = this.c.claude, u = this.p.send(this.content([item])); this.knew.set(u, was); this.sent.set(u, item.id); this.team.heard(); }
  /** What Claude gets: his text, what he added, and what changed since it last heard from Kural. */
  content(items, { say = "", handover = "" } = {}) {
    items = items.map((i) => (i.from ? { ...i, t: P.heard(i, this.c.title) } : i));      // what another agent said
    const chips = items.flatMap((i) => (i.chips || []).filter((c) => !c.in || P.mentioned(i.t, c.t, c.k))).map((c) => { if (c.k === "chat") return this.said(c); const p = c.path || c.data?.path; const abs = p && this.abs(p); if (abs && c.k !== "open" && !fs.existsSync(abs)) return { ...c, gone: true }; return abs && c.k === "folder" ? { ...c, path: `${p}/` } : c; }), { text, images } = P.chipsOf(chips), s = this.c.claude || {}, told = s.told || {}, repos = this.project ? this.about(this.access()) : "", notes = [];
    if (handover) notes.push(handover); if (this.computer && chips.some((c) => c.k !== "open" && c.path)) notes.push(`What the user added lies on their own computer, not on ${P.calm(this.computer.name)}. When you need a file there and it isn't there, say so plainly.`); if (told.repos !== repos && told.repos) notes.push(`The project changed.\n${repos}`); const made = P.madeText(this.made); if (told.repos && made && told.made !== made) notes.push(made); const mode = this.as, [part, role, face] = this.plays(told); if ((told.mode || "agent") !== mode) notes.push(P.MODES[mode]); if (part) notes.push(part); if (!!told.ultra !== this.ultra) notes.push(P.ULTRA[this.ultra ? "on" : "off"]); if (s.put?.length) notes.push(...s.put); if (s.ended?.length) notes.push(`These commands ran in the background and do not run any more:\n${s.ended.map(([c, why]) => `- \`${c}\` (${why})`).join("\n")}\nStart one again only when you need it.`); const comp = this.dev ? P.computer(this.computer) : ""; if ((told.computer || "") !== comp) notes.push(comp || "This chat does not work on the remote PC any more: its tools are gone."); if (say) notes.push(say); const rules = this.rules?.message(items, chips); if (rules) { notes.push(...rules.notes); const me = items.at(-1); if (me && (rules.shown.length || me.rules)) this.put(me.id, { rules: rules.shown, rulesN: rules.n }); } const [branch, knows] = this.branched(); if (branch) notes.push(branch); if (items.at(-1)?.by === "voice" && this.ctx.S.voice.on) notes.push(P.VOICE); if (this.agent && items.some((i) => i.by !== "lead")) notes.push("The user wrote this to you themselves, not the one who leads you."); this.set({ claude: { ...s, ended: [], put: [], face, told: { mode, repos, made: made || told.made, branch: knows, ...(comp ? { computer: comp } : {}), ...(role ? { role } : {}), ...(this.ultra ? { ultra: true } : {}), ...(told.base ? { base: told.base } : {}), ...rules?.told } } });
    // the skills he named with "/": one runs only when the message starts with its "/name"
    // (one of his own shortcuts is none, also with the name of one: its meaning goes first)
    const mine = new Set(chips.filter((c) => c.k === "shortcut").map((c) => c.t)), led = items.some((i) => i.by === "lead") /* a task from another AI: never a "/name" that Claude Code would run as his */, said = items.map((i) => i.t).filter(Boolean).join("\n\n"), { own, front, say: tell, text: skills } = this.ctx.areas.skills?.picked(said, this.c.project, this.ai === "codex", mine, led) || { own: said, front: !led && said.startsWith("/") }; if (tell) notes.push(tell);
    const note = [notes.length ? (handover ? `${handover}\n\n${P.note(notes.slice(1))}`.trim() : P.note(notes)) : "", text, skills].filter(Boolean).join("\n\n");
    const body = front && !mine.has(/^\/([\w:-]+)/.exec(own)?.[1]) ? [own, note] : [note, led && !note && !items[0]?.from ? `The task:\n${own}` : own]; return [...images, { type: "text", text: body.filter(Boolean).join("\n\n") || "(see what I added)" }];
  }
  /** Kural makes the branch of a chat by itself: Claude would go on saying "main" (5A10). "": it knows. */
  get branch() { return (this.lead || this).c.branch; }
  /** [what to say, what it knows then]. It hears it again when another repository stands on the branch, or one doesn't any more. */
  branched() {
    const b = this.branch, was = this.c.claude?.told?.branch; if (this.agent /* it makes no commit */ || !b) return ["", b];
    // only what is so: with two chats in one repository it stands on the branch of the first one, and one without changes stays where it was
    const all = this.repos.map((r) => [`\`${r.id}\``, stands(r.dir)]).filter(([, h]) => h !== undefined), on = all.filter(([, h]) => h === b).map(([id]) => id), key = [b, ...on].join(" "); if (was === key) return ["", key];
    return [`Kural makes the commit of this chat's changes on the branch \`${b}\` when the user asks for it on its page.${on.length ? ` ${S.and(on)} ${on.length > 1 ? "stand" : "stands"} on it now: what you saw about the branch there before is old.${on.length < all.length ? " The other repositories don't stand on it." : ""}` : all.length ? " No repository stands on it now." : ""}`, key];
  }
  begin(items, more = {}) {
    if (this.busy) return; clearTimeout(this.idle); this.E.held.delete(this.id); const n = ((this.c.claude || {}).turn || 0) + 1, t = (this.turn = this.fresh(n, aiOf(this.c.model))); t.first = { ids: items.map((i) => i.id), more };
    this.set({ claude: { ...this.c.claude, turn: n }, status: "run", sub: `Waiting for ${AIS[t.ai].name}`, writing: "", tail: "", sign: "", closed: false /* put aside: until there is something new */, cut: false, spent: items.length ? 0 : sofar(this.c), t0: t.t0, at: t.t0 }); for (const i of items) this.took(i.id); return this.do(() => this.go(t));
  }
  fresh(n, ai) { return { n, ai, t0: Date.now(), idea: "", think: "", thoughts: [], write: null, live: false, ended: false, grants: new Set(), step: null, ans: "", buf: "", bad: "", used: 0, any: false }; }
  /** Claude has it now: it stands where it was read. */
  /** Another chat he mentions: what was said there goes along, the newest whole. The chip of the message stays as it is. */
  said(c) { let o = null; try { o = this.ctx.chats.get(c.chat); } catch { /* it can't be read */ } if (!o) return { ...c, gone: true }; const s = P.story(o.items, 40000); return { ...c, data: s.text ? `What was said in that chat${s.all ? "" : ", shortened"} (YOU: the assistant there):\n${s.text}` : "(Nothing was said there yet.)" }; }
  took(id, joined) { const i = this.item(id); if (!i) return; const { wait, ...rest } = i, last = this.c.items.at(-1) === i; if (last && !joined) { if (wait) this.put(id, { wait: false }); } else if (wait) { this.closeStep(); this.closeAns(); this.ev({ k: "drop", id }); this.add({ ...rest, wait: false, ...(joined ? { joined: true } : {}) }); } }

  // ---------- the process
  /** Starts it when there is none. Returns the conversation as text when Claude must be told it again, "" when it knows it. null: it didn't start. */
  async launch(t) {
    if (this.project?.repos.some((r) => r.missing)) await this.ctx.areas.projects?.refresh?.(this.project.id);        // it may be back; asked with a time limit
    const repos = this.repos, first = this.project?.repos[0]; let s = this.c.claude || {};
    if (!this.project) { await this.end(t, { why: "error", t: "This project is not there any more." }); return null; } if (!repos.length || first.missing || !fs.existsSync(first.dir)) { await this.end(t, { why: "error", t: `${first?.name || first?.id || "The folder"} isn’t where it was.`, raw: first?.dir }); return null; }
    await this.E.gone; await this.after; /* what the program before left behind: never the same command twice at once */ if (t.ended || !this.c || this.halting) return null; s = this.c.claude || {};
    const who = [this.speaks ? P.speaker(this.c.title, this.c.agent) : this.agent ? P.agent(this.c.title, this.lead?.c.title, this.c.agent || {}) : P.agents(this.team.models(), this.ctx.areas.roles?.list?.({ project: this.c.project }) || []), this.web.on ? P.BROWSER : ""].filter(Boolean).join("\n\n"), R = this.ctx.areas.roles, part = this.role, plays = part ? R.text(part, this.agent && !this.speaks) : "", base0 = R?.keyOf(part), tools = this.agent ? TOOLS.filter((t) => t !== "AskUserQuestion") : TOOLS, { cwd, dirs, trusted } = this.start, shape = this.shape, gpt = t.ai === "codex", there = gpt ? null : this.computer; if (this.p && !this.p.gone && this.p.shape === shape && (!there || this.dev) && !this.setupOld() && (await this.works(this.p))) return this.reread(t); if (this.p) { this.free(); s = this.c.claude; }
    const had = s.ai || "claude", resume = !gpt && !!s.ok && s.cwd === cwd && had === "claude", id = resume || (gpt && had === "codex" && s.id) ? s.id : crypto.randomUUID(), before = this.c.items.filter((i) => !t.first.ids.includes(i.id)), told = P.handover(resume ? [] : before, this.c.from ? 60000 : undefined), tmp = path.join(this.E.tmp, `${this.id}-${id.slice(0, 8)}-${(this.nth = (this.nth || 0) + 1)}`), rules = this.rules?.start(t.ai), kept = resume ? s.told : { mode: "agent", repos: this.about(this.access()), made: P.madeText(this.made), ...(base0 ? { role: base0, base: base0 } : {}), ...rules?.told };      // (tmp: one of its own each time. The process before may still be cleaning up its folder)
    if (s.id && had !== t.ai && told) this.add({ k: "line", t: `${this.N} goes on from here. Kural told it what was said.` }); if (gpt && this.computer) this.add({ k: "line", t: `ChatGPT can’t work on ${this.computer.name}. Choose Claude for that.` }); this.set({ claude: { ...s, id, ok: resume, cwd, ai: t.ai, told: kept } }); fs.rmSync(tmp, { recursive: true, force: true }); try { ready(this.ctx.data, (this.lead || this).id); } catch (e) { if (this.ctx.disk.failed(e)) throw e; this.ctx.log(`pictures: ${e.message}`); } try { await this.E.guard.start(); this.E.guard.ensure(); } catch (e) { if (this.ctx.disk.failed(e)) throw e; this.ctx.log(`guard: ${e.stack}`); await this.end(t, { why: "error", t: `Kural can’t watch over ${this.N}’s commands, so it doesn’t start it.`, raw: e.message }); return null; } if (there) try { const d = await this.ctx.areas.devices.open({ device: there.id, name: there.name, may: (...a) => (this.dev === d ? this.may(...a) : null), done: (x, r) => { x.got = r; if (r.never && x.line && this.c && this.item(x.line)) this.put(x.line, { t: `Not sent: ${there.name} was not reached.` }); } }); this.dev = d; } catch (e) { if (this.ctx.disk.failed(e)) throw e; this.ctx.log(`device: ${e.stack}`); await this.end(t, { why: "error", t: `Kural can’t work on ${there.name} now.`, raw: e.message }); return null; }
    // (right after a start Kural may still be looking for the program: never a guess)
    if (gpt && !this.E.gpt.known()) await this.E.gpt.check(); if (gpt && !t.ended && this.c && (this.E.gpt.blocked() || !this.E.gpt.program().bin)) { await this.end(t, { why: "error", t: this.E.gpt.t(), held: true }); return null; }
    const helps = gpt ? {} : await this.helps.open(), thinking = !gpt && await this.E.thinks(this.E.account.program()), base = gpt ? { ...this.E.opt.env, PATH: this.E.opt.env?.PATH || (await hisPath()) } : this.E.opt.env, env = { ...base, ...this.E.guard.env(this.id, base) }, about = [this.about(this.access()), P.madeText(this.made)].filter(Boolean).join("\n\n"); if (t.ended || !this.c || this.halting) return null; let p; const mine = (f) => (...a) => (this.p === p ? f(...a) : undefined), like = [...this.E.gpt.models(), ...this.E.gpt.more()], prog = gpt ? this.E.gpt.program() : null, model = gpt && like.length && !like.some((m) => m.id === this.c.model) ? like[0].id : this.c.model;
    p = this.p = new (gpt ? ChatGPT : Claude)(gpt ? { bin: prog.bin, env: prog.env, run: env, cwd, tmp, session: id, model: model.replace(/^codex:/, ""), base: G.BASE, without: [...(this.agent ? [...NAMES, "AskUserQuestion", ...(this.speaks ? CREW_NAMES : [])] : CREW_NAMES), ...(this.web.on ? [] : PAGES)], web: (...a) => (this.p === p ? this.web.take(...a) : { text: "This chat was stopped.", isError: true }), team: (...a) => (this.p === p ? this.team.take(...a) : { text: "This chat was stopped.", isError: true }), append: [about, rules?.text, who, plays].filter(Boolean).join("\n\n"), strange: () => this.strange, pid: this.E.pid } : { bin: this.E.account.program(), env, args: this.E.opt.args, cwd, trusted, tmp, dirs, settings: this.ctx.areas.skills?.settings(), mcp: { ...this.dev?.servers, ...helps }, thinking, tools, model: this.E.account.modelFor(this.c.model), append: [P.SYSTEM, about, rules?.text, who, plays].filter(Boolean).join("\n\n"), effort: this.effort, [resume ? "resume" : "session"]: id, persist: true }, {
      message: (m) => { if (this.p === p) this.do(() => this.p === p && this.got(m)); }, pre: async (i) => (this.p === p ? this.pre(i) : { decision: "deny", reason: "This chat was stopped." }), post: mine(async (i, bad) => { await this.post(i, bad); const t = this.tale.get(i.tool_use_id); this.tale.delete(i.tool_use_id); return t; }), permission: async (r, sig) => (this.p === p ? this.permission(r, sig) : { allow: false }),
      exit: (x) => { this.E.pid(p.pid, null); this.after = Promise.all([this.after, p.rest]).then(() => fs.rm(tmp, { recursive: true, force: true }, () => {})); if (this.p === p) this.do(() => this.p === p && this.exited(x)); }, log: this.ctx.log });
    p.shape = shape; p.effort = gpt ? "" : p.o.effort; p.setup = this.setup; p.skills = this.ctx.areas.skills?.n; p.session = id; p.resumed = resume; this.tail = new Tail(tmp); p.start(); if (p.pid) this.E.pid(p.pid, id); if (this.agent && p.pid) try { os.setPriority(p.pid, os.constants.priority.PRIORITY_BELOW_NORMAL); /* the window comes first, however many work */ } catch { /* it is gone, or this system says no */ } const info = await p.ready; if (this.agent) this.E.crew.up(this.id);
    if (p.gone || this.p !== p) return told; if (!info && gpt) { const why = p.why; this.free(); await this.end(t, this.E.gpt.failed(why)); return null; } if (!info) { this.free(); this.E.account.tooOld("", "This Claude Code does not let Kural check what it does."); await this.end(t, { why: "error", t: "Claude Code is too old for this Kural." }); return null; } if (!gpt) this.E.models(info); return told;
  }
  /** Sends what the turn starts with. */
  async go(t) {
    const told = await this.launch(t); if (told === null || t.ended) return; if (t.compact) { if (this.halting || !this.p || this.p.gone) return; if (told) { this.free(); return this.compacted(t, `${this.N} could not open this conversation again.`); } t.uuid = this.p.send([{ type: "text", text: "/compact" }]); return; } const items = t.first.ids.map((id) => this.item(id)).filter(Boolean); if (this.halting) return;
    if (!this.p || this.p.gone) return; t.live = true; if (this.p.ai === "codex") this.p.o.effort = this.effort || (this.p.o.effort ? "medium" : ""); const more = { ...t.first.more, handover: told }; const news = this.team.news(); if (news) more.say = [more.say, news].filter(Boolean).join("\n\n"); if (!items.length && !more.say) more.say = "Go on."; const was = this.c.claude; t.uuid = this.p.send(this.content(items, more)); this.knew.clear(); this.knew.set(t.uuid, news ? { ...was, put: [...(was?.put || []), news] } : was); t.handed = !!told; for (const i of this.waiting()) if (![...this.sent.values()].includes(i.id)) this.pass(i);
  }
  /** Commands in the background end with Claude's process. The chat says so, and Claude hears it with the next message, or it would count on a server that is gone. */
  lose(why, t = "") {
    { const d = this.dev; this.dev = null; d?.end(); } this.helps.close();
    this.E.guard.forget(this.id); const l = [...this.back.keys()]; if (!l.length || !this.c) return this.back.clear(); const cmds = l.map((id) => this.item(this.back.get(id).term)?.cmd).filter(Boolean); for (const id of l) this.termEnd(id, { state: "stopped", ...(t ? { why: t } : {}) }); this.gone(cmds, why);
  }
  gone(cmds, why) { if (cmds.length) this.set({ claude: { ...this.c.claude, ended: [...(this.c.claude?.ended || []), ...cmds.map((c) => [S.short(c, 300), why])].slice(-20) } }); }
  /** f ends these commands: closing waits for it, and a start after a crash still knows them. */
  ends(ids, f) { for (const id of ids) this.E.ending.add(id); this.E.note(); return killTree.wait(f().catch((e) => this.ctx.log(`end: ${e.message}`)).finally(() => { for (const id of ids) this.E.ending.delete(id); this.E.note(); })); }
  /** The commands that run now, for ofCmds. */
  get cmds() { return [...this.running, ...this.back].map(([id]) => ({ id, file: this.tail?.fileOf(id) })); }
  free(why = "Kural started you again") { const p = this.p, cmds = p ? this.cmds : []; this.p = null; this.sent.clear(); this.wrote.clear(); this.tail?.stop(); this.lose(why); if (p) { const go = async () => { const l = await ofCmds(cmds, { claude: p.pid }).catch(() => []); p.kill(); await end(l); }; if (cmds.length) return void (this.after = Promise.all([this.after, this.ends(cmds.map((c) => c.id), go)])); /* (a command with a session of its own is found first, or it goes on when it doesn't listen) */ p.kill(); fs.rm(p.o.tmp, { recursive: true, force: true }, () => {}); } }
  /** The old session can't be opened: a new one gets the conversation as text. */
  async anew(t, why) { this.free(); t.again = (t.again || 0) + 1; if (t.again > 2) return this.end(t, { ...this.E.account.failed(why) }); if (this.c.claude.ok) this.add({ k: "line", t: "Claude could not open this conversation again. Kural told it what was said." }); this.set({ claude: { ...this.c.claude, id: "", ok: false } }); t.bad = ""; this.set({ sub: `Waiting for ${this.N}` }); return this.go(t); }
  async exited(x) {
    const p = this.p, t = this.turn, err = [t?.bad, x.error, x.stderr].filter(Boolean).join("\n").trim(); this.p = null; this.sent.clear(); this.wrote.clear(); this.tail?.stop(); this.lose("your program ended"); if (!t || t.ended) return; if (t.compact) return this.compacted(t, x.error || `${this.N} stopped.`);
    if (this.halting) { t.over = true; return this.halted?.(); } if (!t.any && /No conversation found|already in use/i.test(err)) { this.p = p; return this.anew(t, err); }
    if (x.error) { if (x.why === "ENOENT" && this.repos[0]?.dir !== p.o.cwd) return this.end(t, { why: "error", t: `${path.basename(p.o.cwd)} isn’t where it was.`, raw: x.error }); const look = this.acc.check().catch(() => {}), miss = t.ai !== "codex" && !this.E.account.bin(); if (miss) { await look; if (t.ended || !this.c) return; } const gone = miss && !!this.acc.blocked(); /* taken away while Kural was open: it goes on when it is back */ return this.end(t, { why: "error", t: t.ai === "codex" ? "ChatGPT’s program doesn’t start." : gone ? "Claude Code isn’t on this computer any more." : "Claude Code doesn’t start.", raw: x.error, ...(gone ? { held: true } : {}) }); }
    return this.end(t, this.noRoom(err) || this.acc.failed(err || (x.code ? `Claude Code ended with ${x.code}.` : "")));
  }

  // ---------- what comes back
  async got(m) {
    if (m.type === "rate_limit_event") return (m.codex ? this.E.gpt : this.E.account).usage(m); if (m.type === "system") return this.system(m); if (m.parent_tool_use_id) return;
    if (m.type === "user") { if (m.isReplay) return this.echo(m.uuid); for (const b of Array.isArray(m.message?.content) ? m.message.content : []) if (b.type === "tool_result") await this.result(b); return; }
    if (!this.turn && (m.type === "stream_event" || m.type === "assistant")) this.byItself(); const t = this.turn; if (!t || t.ended) return; if (t.parked && (m.type === "stream_event" || m.type === "assistant")) t.parked = false;      // (after its result comes one more message, that his is done with: nothing is written then)
    if (m.type === "stream_event") {
      const e = m.event || {}, d = e.delta || {}; this.acc.quick(this.id); if (e.type === "content_block_start") { const b = e.content_block || {}; t.write = null; if (b.type === "text") { this.closeAns(); t.stream = true; } else if (b.type === "thinking") { this.closeAns(); this.sub("Thinking"); if (t.think) t.idea = "\n\n"; } else if (b.type === "tool_use" && WRITES.test(b.name)) { t.write = new Written(b.name); this.noTail(); this.sub("Writing"); } }
      else if (e.type === "content_block_delta" && d.type === "text_delta") this.text(d.text); else if (e.type === "content_block_delta" && d.type === "thinking_delta") this.muse(d.thinking); else if (d.type === "input_json_delta" && t.write) this.writes(d.partial_json); return;
    }
    if (m.type === "assistant") {
      const msg = m.message || {}, u = msg.usage; t.any = true; if (m.error || msg.model === "<synthetic>") { t.bad = (msg.content || []).map((b) => b.text || "").join("\n") || String(m.error || ""); return; }
      if (u) t.used = (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0); if (u && this.agent) this.lead?.team.took(this, ...this.tokens(t, msg, u));
      for (const b of msg.content || []) { if (b.type === "text" && !t.stream) { this.closeAns(); this.text(b.text); this.closeAns(); } if (b.type === "text") { t.stream = false; this.closeAns(); } if (b.type === "tool_use") { t.write = null; this.set({ writing: "", tail: WRITES.test(b.name) ? this.lastOf(Written.of(b.name, b.input), true) : "" }); this.sub(S.now(b.name, b.input)); } } return;
    }
    if (m.type === "command_lifecycle") { if (m.command_uuid === t.uuid) t.life = m.state; return; } if (m.type === "result") return this.done(t, m);
  }
  system(m) {
    if (m.subtype === "compact_boundary") { { const s = this.c.claude, { role, ultra, ...told } = s?.told || {}; if (ultra || (role || "") !== (told.base || "")) this.set({ claude: { ...s, told: { ...told, ...(told.base ? { role: told.base } : {}) } } }); } /* what it heard about its role since the start may be gone: it hears it again */ this.closeAns(); this.closeStep(); this.rules?.shorter(); this.add({ k: "line", t: m.compact_metadata?.trigger === "manual" ? "You compacted the conversation." : `${this.N} compacted the conversation to make room.` }); return; }
    if (m.subtype === "status" && m.status === "compacting") return this.sub("Compacting");
    if (m.subtype === "api_retry") return this.acc.slow(this.id, m); if (m.subtype === "task_started" && m.tool_use_id) { this.tail?.is(m.tool_use_id, m.task_id); return; }
    if (m.subtype === "task_notification") { const how = { state: m.status === "completed" ? "ok" : m.status === "failed" ? "err" : "stopped" }; if (this.back.has(m.tool_use_id)) this.termEnd(m.tool_use_id, how); else { if (this.early.size > 99) this.early.clear(); this.early.set(m.tool_use_id, how); } }      // (it ended at once: post still looks at what it changed)
  }
  /** An answer nobody asked for: a command in the background ended, and Claude goes on by itself. */
  byItself(next) { if (this.turn) return; clearTimeout(this.idle); if (this.agent) this.before = (this.before || 0) + (this.c.spent || 0); const n = ((this.c.claude || {}).turn || 0) + 1, t = (this.turn = this.fresh(n, this.p?.ai || "claude")); t.live = true; t.first = { ids: [], more: {} }; this.over(); this.set({ claude: { ...this.c.claude, turn: n }, status: "run", closed: false, sub: `Waiting for ${this.N}`, writing: "", tail: "", sign: "", cut: false, spent: next ? 0 : sofar(this.c), t0: t.t0, at: t.t0 }); }
  echo(uuid) { const id = this.sent.get(uuid); if (!id) return; this.sent.delete(uuid); this.knew.delete(uuid); if (!this.turn) this.byItself(); clearTimeout(this.lost); this.took(id, this.turn.any); }
  /** What it thinks, as the program tells it: an item between the steps, so that it can be read later. THOUGHT letters an answer. */
  muse(s) { const t = this.turn; if (!s) return; if (s.trim()) this.noTail(); t.any = true; t.idea += s; t.musing ||= setTimeout(() => this.mused(), FLUSH); }
  mused(end) {
    const t = this.turn; if (!t) return; clearTimeout(t.musing); t.musing = null; if (!t.idea.trim()) return; const n = end ? t.idea.length : this.E.hide.until(t.idea); let s = t.idea.slice(0, n); t.idea = t.idea.slice(n); if (!s) return;
    if (t.think && this.c.items.at(-1)?.id === t.think) this.ev({ k: "text", id: t.think, add: s }); else { s = s.trimStart(); if (!s) return; t.think = this.add({ k: "think", t: s }); t.thoughts.push(t.think); }
    // (cut only now and then: each cut writes what is left once more)
    const size = () => t.thoughts.reduce((a, id) => a + (this.item(id)?.t.length || 0), 0); let over = size() - THOUGHT; if (over < THOUGHT / 4) return;
    while (over > 0) { const i = this.item(t.thoughts[0]); if (i && i.t.length > over) { this.put(i.id, { t: i.t.slice(over) }); break; } over -= i?.t.length || 0; if (i) this.ev({ k: "drop", id: i.id }); t.thoughts.shift(); }
  }
  /** A file is being written: its name, the lines so far and the last of them, from the half of the request that is there. */
  writes(part) {
    const w = this.turn.write; w.add(part); if (!w.file || Date.now() - w.told < TELLS) return; w.told = Date.now(); const n = w.lines;
    this.set({ writing: `${w.verb} ${S.base(w.file)}${n ? `, ${n} ${n === 1 ? "line" : "lines"}` : ""}`, tail: this.lastOf(w) });
  }
  /** What this answer took by now: [tokens without what was only read again, true when it is the number of the whole conversation]. Each message of the AI says its own, some more than once. */
  tokens(t, msg, u) { if (u.kural_all) return [u.kural_all, true]; (t.toks ||= new Map()).set(msg.id || `n${t.toks.size}`, (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0)); return [[...t.toks.values()].reduce((a, b) => a + b, 0), false]; }
  /** The last lines stay until there is something newer to read: what it thinks, says or does next. Of a secret file only the name is shown. */
  lastOf(w, whole) { return isSecret(w.file) ? "" : w.tail(this.E.hide, whole); }
  noTail() { if (this.c.tail) this.set({ tail: "" }); }
  text(s) { const t = this.turn; if (!t.ans && !t.buf && !s.trim()) return; if (!t.ans && !t.buf) { this.mused(true); this.web.over(); this.closeStep(); s = s.trimStart(); this.noTail(); this.sub("Writing"); } t.any = true; t.buf += s; t.flush ||= setTimeout(() => this.flush(), FLUSH); }
  /** What may be the beginning of a value from .env stays until the rest is there. */
  flush(end) { const t = this.turn; if (!t) return; clearTimeout(t.flush); t.flush = null; if (!t.buf) return; const n = end ? t.buf.length : this.E.hide.until(t.buf), s = t.buf.slice(0, n); t.buf = t.buf.slice(n); if (!s) return; if (t.ans) this.ev({ k: "text", id: t.ans, add: s }); else t.ans = this.add({ k: "ans", t: s, live: true, ...(this.c.claude?.face ? { as: this.c.claude.face } : {}) }); }
  secrets() { const l = [this.p?.o.cwd, ...this.repos.map((r) => r.dir)].filter(Boolean); this.E.hide.look(l); }
  closeAns() { const t = this.turn; if (!t) return; this.mused(true); this.flush(true); if (t.ans) { this.put(t.ans, { live: false }); t.last = t.ans; t.ans = ""; } }

  // ---------- tools
  /** The repositories with what Kural may do there. now: with his yes for this answer. */
  access(now) { const c = this.c, l = this.lead; return this.repos.map((r) => ({ id: r.id, dir: r.dir, access: r.trust !== "yes" ? "closed" : (c.allow || []).includes(r.id) || (l?.c.allow || []).includes(r.id) || (now && (this.turn?.grants.has(r.id) || l?.turn?.grants.has(r.id))) ? "edit" : r.access })); }
  abs(p) { if (path.isAbsolute(p)) return p; const i = p.indexOf("/"), r = this.project?.repos.find((x) => x.id === (i < 0 ? p : p.slice(0, i))); return r ? path.join(r.dir, i < 0 ? "" : p.slice(i + 1)) : ""; }
  /** How he knows a file: "repo/path", or "~/…" when it is outside the project. */
  where(f, cwd) { if (!f) return ""; const a = this.full(f, cwd); return this.inRepo(a, true) || S.home(a); }
  /** The same as he calls it: a repository he found again has a new name, and keeps its id (4C10). */
  named(p) { const [a, ...rest] = String(p || "").split("/"); return [this.repos.find((r) => r.id === a)?.name || a, ...rest].join("/"); }
  /** The folder he opened, when the repositories are inside it: all of it is his project, to read (tester B4). A project he put together from
   *  several places has none, and neither has one he took a repository out of. */
  get folder() { const up = this.project?.folder || ""; return up && !isHomeOrAbove(up) ? up : ""; }
  /** For the card's reason. beside: in the project's folder and in none of its repositories. later: a file that runs code later. */
  place(f, cwd) { if (!f) return {}; const a = this.full(f, cwd), in_ = (l) => within(a, [this.folder, ...l].filter(Boolean)), dirs = this.repos.map((r) => r.dir); return { ...(in_(dirs) ? {} : { out: [this.folder, ...dirs].some((d) => d && inside(d, a)) ? `It leads to ${S.home(real(a))}, outside this project.` : "It is outside this project." }), later: runsLater(a), env: [a, real(a)].map((x) => path.basename(x)).filter((n) => /^\.env(\.|$)/i.test(n)).map((n) => (isSecret(n) ? "secret" : "plain"))[0], beside: !!this.folder && within(a, [this.folder]) && !within(a, this.repos.map((r) => r.dir)) }; }
  /** The chat's own folder for what the AI only makes to show (pictures, and what draws them). It lies with the chat and goes with it: never in a repository. An agent uses the one of its chat. */
  get made() { return madeIn(this.ctx.data, (this.lead || this).id); }
  about(repos) { return P.reposText(this.project, repos, this.folder); }
  get strange() { return this.repos.filter((r) => r.trust !== "yes").map((r) => r.dir); }
  key() { const c = this.c; return [this.as, c.model, c.claude?.id].join("|"); }
  /** page: what Kural saw of the page a browser tool would touch (../browser/in-chat.js). */
  judge(tool, input, cwd, page) {
    // an agent: never more than the chat that leads it may at this moment, and nothing that is another agent's
    const lead = this.lead, team = (lead || this).team, taken = S.FILES.has(tool) && S.fileOf(input) ? team.mine(this, [this.full(S.fileOf(input), cwd)]) : tool === "Bash" ? team.spares(this, String(input.command || ""), cwd) : ""; if (taken) return { deny: true, message: taken };
    const off = this.ctx.areas.skills?.refuse(tool, input, this.c.project); if (off) return { deny: true, message: off };
    if (QUIET.has(tool)) return { allow: true }; const repos = this.access(true), dirs = repos.map((r) => r.dir), c = this.c, own = this.p?.o.tmp, made = this.made, kinds = (x) => (x?.c.always?.key === x?.key() ? x?.c.always?.kinds || [] : []), granted = [...c.items, ...(lead?.c.items || [])].flatMap((i) => i.chips || []).filter((x) => x.k !== "open" && x.k !== "element" /* what a page says is no file he gave */).map((x) => x.path || x.data?.path).filter(Boolean).map((p) => this.abs(p)).filter((p) => p && !secretAt(p, dirs));
    const folder = this.folder, ask = () => decide({ tool, input: tool === "Bash" ? { ...input, cwd } : input, mode: this.as, agent: !!c.parent, plain: true, watched: !!this.E.guard.lib, repos, cwd: cwd || dirs[0] || "/", writeRoots: dirs, made, readRoots: [...dirs, ...(made ? [made] : []), ...(folder ? [folder] : []), ...(own ? [own] : []), ...(this.helps.dir ? [this.helps.dir] : []), ...(tool === "Read" || S.LOOKS.has(tool) ? this.ctx.areas.skills?.roots(c.project) || [] : [])], granted, strange: this.strange, known: tool === "Bash" ? this.known.get(input.command) || (String(input.command).includes(this.E.guard.dir) ? { far: "It touches the guard that Kural keeps in front of programs like ssh." } : null) : null, guard: (f) => within(f, [this.ctx.data]) && !within(f, [...(made ? [made] : []), ...(own ? [own] : [])]), allowAll: [...new Set([...kinds(this), ...kinds(lead)])], computer: this.computer && { ...this.computer, read: c.read === c.device }, browser: page });
    // A database from its plain image: the same command again, over the same files, needs no second yes (far.js, lasting()).
    const v = tool === "Bash" && this.suites.has(`${cwd} ${input.command}`) ? B.again(ask, this.suites.get(`${cwd} ${input.command}`)) : ask();
    // Claude guessed a path that isn't there: no reason to ask him about it.
    const at = S.LOOKS.has(tool) || tool === "Read" ? input.file_path || input.path : ""; if (v.ask && at && !v.private && !fs.existsSync(path.resolve(cwd || dirs[0] || "/", at.replace(/^~(?=$|[\\/])/, os.homedir())))) return { deny: true, message: `${at} does not exist. ${this.about(repos)}` };
    return v;
  }
  /** Work given away by voice in an Auto chat, or to one of its agents: Kural asks as in Agent. Words that were misheard must not run anything by themselves. */
  spoken() { return this.c.items.findLast((i) => i.k === "me" && !i.wait)?.by === "voice"; }
  /** The verdict with everything it was read from (bound.js). */
  look(tool, input, cwd) { const when = Date.now(), f = S.fileOf(input) || (S.LOOKS.has(tool) ? input.path : ""), l = B.look(() => this.judge(tool, input, cwd), { command: tool === "Bash" ? String(input.command || "") : "", file: f ? this.full(f, cwd) : "", edits: S.FILES.has(tool) }); return { ...l, when }; }
  full(f, cwd) { return path.resolve(cwd || this.repos[0]?.dir || "/", expand(f)); }
  /** For the new card: what changed under the old one, and which agent did it. */
  changed(d, cwd, since) { const l = (d.files || []).map((f) => this.named(this.where(f, cwd))), by = d.files?.length ? (this.lead || this).team.by(this, d.files.map((f) => this.full(f, cwd)), since) : ""; return `${l.length ? S.and([...l.slice(0, 2), ...(l.length > 2 ? [`${l.length - 2} more`] : [])]) : d.git ? "The repository" : "What it does"} changed while you were asked${by ? `, by ${by}` : ""}. So Kural asks again.`; }
  /** Before every tool, from the hook. "ask": then Claude calls permission(). */
  async pre(i) {
    await this.q; const { tool_name: tool, tool_input: input = {}, tool_use_id: id, cwd } = i; if (!this.turn) this.byItself(); if (this.halting || this.turn.ended) return { decision: "deny", reason: "The user pressed Stop." }; if (tool === "AskUserQuestion" || tool === "ExitPlanMode") return {};
    this.secrets(); if (browserTool(tool)) { this.passed.set(id, cwd); return this.web.pre({ tool, input, cwd }); } this.rules?.before(tool, input, cwd); const v = this.judge(tool, input, cwd); this.passed.set(id, cwd); if (v.deny) { this.shut(v.closed); return { decision: "deny", reason: v.message }; } if (v.team) { this.team.yes.push({ name: v.team, input }); this.sub(S.now(tool, input)); return { decision: "allow" }; } if (!v.allow) return { decision: "ask", reason: "Kural asks the user." }; const no = await this.run(tool, input, id, cwd); if (no) return { decision: "deny", reason: no };
    // (keeping a copy of the files takes a moment: a script may say something else by now)
    if (tool === "Bash" && this.turn && !this.halting && !this.judge(tool, input, cwd).allow) return { decision: "ask", reason: "Kural asks the user." };
    const less = tool === "Grep" && this.as !== "auto" ? await leaveOut(input, cwd, this.strange) : null; const [branch, knows] = this.branched(); if (branch) this.set({ claude: { ...this.c.claude, told: { ...this.c.claude.told, branch: knows } } }); const skill = tool === "Skill" ? this.ctx.areas.skills?.how(this.c.project, input) : ""; const rule = this.rules?.file(tool, input, cwd); this.cleared(id, v); return { decision: "allow", ...(less || {}), ...(branch || skill || rule ? { context: [less?.context, branch, skill, rule].filter(Boolean).join("\n\n") } : {}), ...(tool === "Bash" ? { input: this.marked(v.was ? this.granted(tool, input, id, v.was) : input, id) } : {}) };
  }
  /** A call for the other computer may go now. held: he held the key for it. */
  cleared(id, v) { const x = this.running.get(id); if (x) { x.held = !!v.remote; x.ready = true; } }
  /** Refused in a folder he doesn't trust: a line says why, once in an answer. */
  shut(l = []) { const t = this.turn, fresh = l.filter((id) => t && !(t.shut ||= new Set()).has(id)); if (!fresh.length) return; for (const id of fresh) t.shut.add(id); this.closeAns(); this.closeStep(); this.add({ k: "line", t: `Kural only reads ${S.and(fresh.map((id) => this.project?.repos.find((r) => r.id === id)?.name || id))}: you haven’t said that you trust the authors. You can change that on the project’s page.` }); }
  async permission(r, signal) {
    await this.q; const { tool_name: tool, input = {}, tool_use_id: id } = r, cwd = this.passed.get(id) || this.p?.o.cwd; if (!this.turn || this.halting) return { allow: false, message: "The user pressed Stop." };
    if (tool === "AskUserQuestion") return this.question(input, signal); if (tool === "ExitPlanMode") return { allow: false, message: "Write the plan as your answer, in the form you know." };
    if (tool === OTHER) return this.helps.ask({ input, signal, judge: () => this.judge(tool, input, cwd) }); if (browserTool(tool)) return this.web.ask({ tool, input, cwd, signal });
    let now = this.look(tool, input, cwd), v = now.v, note = "", ran = this.running.has(id), asks = ran; const no = async (message) => { if (ran) await this.post({ tool_use_id: id, error: "", is_interrupt: true }, true); return { allow: false, message }; };
    // It starts. null: what he said yes to changed while Kural kept a copy of the files, so he is asked again.
    const sure = async () => {
      if (!ran) { const why = await this.run(tool, input, id, cwd); if (why) return { allow: false, message: why }; ran = this.running.has(id); const x = this.look(tool, input, cwd), d = B.differs(now, x, true), { when } = now; now = x; v = x.v.was || x.v; if (d && !x.v.allow) { note = this.changed(d, cwd, when); return null; } }
      if (v.remote && tool !== "Bash") { const line = this.add({ k: "line", t: S.sent(tool, input, v) }), x = this.running.get(id); if (x) x.line = line; } this.cleared(id, v); return { allow: true, input: tool === "Bash" ? this.marked(this.granted(tool, input, id, v), id) : input };
    };
    // One card after the other: his yes to a repository says nothing about what else the command does (review 27). A new one, too, when a card
    // for a machine got old, or when something it was made from changed ("again").
    for (;;) {
      if (v.deny) { this.shut(v.closed); return no(v.message); } if (v.allow && !asks) { const r = await sure(); if (r) return r; continue; } asks = false;      // he said "always" on another card meanwhile
      const shown = v.repos ? { ...v, repos: v.repos.map((r) => this.named(r)) } : v, kind = kindOf(tool, v), repo = this.named(this.where(tool === "Bash" ? S.command(input.command, cwd).cwd : cwd, cwd)), seen = now, item = S.card(tool, input, shown, { where: this.named(this.where(S.fileOf(input) || input.path, cwd)), repo, always: !!kind, ...this.place(S.fileOf(input) || (S.LOOKS.has(tool) ? input.path : ""), cwd) });
      const same = () => { const d = B.differs(seen, this.look(tool, input, cwd)); return d ? this.changed(d, cwd, seen.when) : ""; }, a = await this.card({ ...item, s: [note, item.s].filter(Boolean).join(" "), what: v.remote ? "robot" : S.FILES.has(tool) ? "files" : "permission" }, signal, { tool, input, cwd, v, same });
      if (a?.key === "again" && this.turn && !this.halting) { note = a.note || ""; now = this.look(tool, input, cwd); v = now.v; if (v.planned) this.add({ k: "line", t: "Not done: this chat is on Plan now, and Plan leaves the project’s code as it is." }); continue; }
      if (a?.key === "gone") return no(a.note);
      if (!a || a.key === "no" || a.key === "again" || a.words || !this.turn || this.halting) return no(a?.words ? `The user answered in their own words instead of yes or no: ${a.words}\nIf that is a question, answer it, then ask again.` : a?.key === "no" ? "The user said no. Don't try it another way: go on without it, or say what you would need it for." : "The user pressed Stop.");
      note = ""; if (a.key === "allow") this.set({ allow: [...new Set([...(this.c.allow || []), ...v.repos])] }); if (v.access) for (const x of v.repos) this.turn.grants.add(x);
      if (a.key === "crew" && kind && this.lead) { const l = this.lead, old = l.c.always?.key === l.key() ? l.c.always.kinds : []; l.set({ always: { key: l.key(), kinds: [...new Set([...old, kind])] } }); l.again(); } if (v.suite && !a.self) this.suites.set(`${cwd} ${input.command}`, B.sign(now.files)); if (a.key === "always" && kind) { const old = this.c.always?.key === this.key() ? this.c.always.kinds : []; this.set({ always: { key: this.key(), kinds: [...new Set([...old, kind])] } }); } if (a.key === "always" && v.once && v.computer.id === this.c.device) this.set({ read: this.c.device }); if (!v.remote) this.again();
      if (v.access) { now = this.look(tool, input, cwd); v = now.v; if (v.deny || (v.ask && (v.access || v.risky || v.private || v.secret))) continue; }        // (the card showed the whole command)
      const r = await sure(); if (r) return r;
    }
  }
  /** The command carries its name, for the guard and the barrier at the connection (barrier.c): which one it was that wants to send. */
  marked(input, id) { return /^[\w-]{1,120}$/.test(id) ? { ...input, command: `export KURAL_CMD=${id}\n${input.command}` } : input; }
  /** He said yes on its card: this one command may start ssh, or commit on main, also from inside a script. It carries a word that ends with it. */
  granted(tool, input, id, v) { const x = this.running.get(id); if (tool !== "Bash" || !x || !(v.remote || v.main)) return input; x.to = v.to || null; x.yes = !!v.remote; x.into = v.into || ""; x.only = !!v.box && !v.rest; x.box = !!v.remote && /container does|\((docker|podman|nerdctl|docker-compose|podman-compose)\)/.test(v.risky?.why || ""); x.far = v.remote ? { to: v.to || { l: [], open: true }, at: Date.now() } : null; x.grant = this.E.guard.grant(this.id, { command: String(input.command), cwd: x.cwd || "/", far: !!v.remote, main: !!v.main, to: v.to || null, seen: this.known.has(input.command) }); return { ...input, command: `export KURAL_GRANT=${x.grant}\n${input.command}` }; }
  /** The guard let a program through that he said yes to. What the chat keeps is what ran, not what the card said. */
  went({ to, grant }) { const x = [...this.running.values(), ...this.back.values()].find((x) => x.grant === grant); if (!x || !this.c) return; const s = (x.sent ||= { l: [], open: false, at: Date.now() }); s.l = [...new Set([...s.l, ...to.l])]; s.open ||= to.open; const t = S.sent("Bash", x.input, { to: s, box: x.box, into: x.into, only: x.only && !s.real }, this.named(this.where(x.cwd, x.cwd)), s.at); if (x.line && this.item(x.line)) this.put(x.line, { t }); else x.line = this.add({ k: "line", t }); }
  /** A program of a command stands before a connection to a machine, or before a device, and waits. true: it may go on. His yes counts for this address
   *  and port and for this one command, never through "Always", in every mode. r: {net, what, port, proto, pid, argv, near}. */
  async reach(r, signal) {
    const g = this.E.guard.barrier, l = g.line(r.pid), id = g.idOf(r, l), me = l[0]; if (!this.c || this.halting || this.disarmed.has(id)) return false; let x = this.running.get(id) || this.back.get(id), was = id || `process ${r.pid}`; x ||= this.later.get(was);
    if (!x) { x = { tool: "Bash", input: { command: me?.argv.join(" ") || r.what }, cwd: me?.cwd || "/", late: true }; this.later.set(was, x); }
    // Nobody watches a command in the background, or a program that outlived its own: its yes is for one sending. As long as it goes on sending, that is the
    // same one; after ten quiet seconds the next one has a card of its own (a server that another command calls, a loop with a pause).
    const quiet = this.E.opt.sending || 10000, now = Date.now(); if ((x.late || x.bg) && x.last && now - x.last > quiet) { x.nets = new Map(); x.yes = false; }
    const key = r.near ? `run ${r.near.hash || real(r.what)} ${JSON.stringify(r.argv)}` : `${r.what} ${r.port} ${r.proto}`, nets = (x.nets ||= new Map()); if (!nets.has(key)) { const p = this.asked(r, x, me, id, signal); nets.set(key, p); p.then((ok) => { if (ok === null) nets.delete(key); }, () => nets.delete(key)); }
    const ok = (await nets.get(key)) === true; if (!ok || this.disarmed.has(id)) return false; x.last = Date.now(); this.senders.set(r.pid, [born(r.pid), id]); return true;
  }
  /** true, false, or null: nobody answered. */
  async asked(r, x, me, id, signal) {
    // (his card said already that this command starts a container, or something as root)
    if (x.yes && (r.near?.box || r.net === "engine") && x.box) { this.arrived(x, x.to?.l || [], false); return true; } if (x.yes && r.near?.root && /\b(sudo|doas|pkexec)\b/.test(String(x.input.command))) { this.arrived(x, x.to?.l || []); return true; }
    const prog = S.base(r.net === "exec" ? r.what : me?.exe || "") || "A program", there = r.near ? r.near.l : r.net === "engine" ? [] : [r.what], t0 = Date.now(), at = r.port && !r.near ? `:${r.port}${r.proto === "udp" ? " (UDP)" : ""}` : "", cmd = String(x.input.command), named = async (w) => (x.to?.l || []).includes(w) || (await this.E.guard.barrier.among(w, (x.to?.l || []).filter((h) => h !== w)));
    // what he said yes to on the card of the whole command: the machine that it named, or the address that he read in it
    if (x.yes && there.length) { let all = true; for (const w of there) if (!(await named(w)) && !(new RegExp(`(^|[^\\w.:])${w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w.])`).test(cmd))) all = false; if (!all && r.net === "connect" && GUARDED.includes(prog) && me) { const w = me.argv.map((t) => ({ t, raw: false, subs: [], at: [] })), h = hosts(prog, w); all = !h.open && h.l.length > 0 && h.l.every((y) => x.to?.l.includes(y)); } if (all) { this.arrived(x, x.to?.l.length ? x.to.l : there); return true; } }
    for (;;) {
      const a = await this.card({ ...S.reach(r, prog, cmd, this.named(this.where(x.cwd, x.cwd))), what: "robot" }, signal, { net: true, r, free: () => !this.running.has(id) }); if (a?.key === "free") return true; if (a?.key === "again" && this.c && !this.halting) continue;
      if (!a || !this.c) return null; if (a.key !== "yes") { (x.stops ||= new Map()).set(`no ${r.what}${at}`, r.near || r.net === "engine" ? `${prog} did not ${r.net === "engine" ? "start a container" : "start"}: you said no.` : { no: `${r.what}${at}` }); if (x.term && this.item(x.term)) this.put(x.term, { why: this.stops(x) }); return false; }
      if (Date.now() - t0 > 3000) x.slow = true; this.arrived(x, there.map((w) => `${w}${at}`)); return true;
    }
  }
  /** It goes there now, and the chat keeps that. */
  /** seen: a connection Kural saw itself. Without it these are only names in the files of a container. */
  arrived(x, l, seen = true) { const s = (x.sent ||= { l: [], open: false, at: Date.now() }), n = s.l.length; s.l = [...new Set([...s.l, ...l])]; if (s.l.length === n && (s.real || !seen) && x.line) return; s.real ||= seen; if (x.stops && x.term && this.item(x.term)) this.put(x.term, { why: this.stops(x) }); const t = S.sent("Bash", x.input, { to: s, box: x.box, into: x.into, only: x.only && !s.real }, this.named(this.where(x.cwd, x.cwd)), s.at); if (x.line && this.item(x.line)) this.put(x.line, { t }); else x.line = this.add({ k: "line", t }); }
  /** It waited for his yes and then ended with an error: a program with a time limit of its own may only have opened the connection (6D8). */
  late(x, bad) { if (bad && x.slow && x.line && x.sent?.l.length && this.c && this.item(x.line)) this.put(x.line, { t: S.opened(x.input, x.sent) }); }
  /** It ended. He had said yes to a machine, and no program that the guard knows started (it may have opened a connection by itself). */
  unseen(x) { if (x.far && !x.sent && !x.stops && this.c) this.add({ k: "line", t: S.unseen(x.input, x.far) }); x.far = null; }
  /** Once: under its command, or as a line of the chat when the page shows no command for it. */
  stops(x) { const said = [...x.stops.values()], no = said.filter((t) => t.no).map((t) => t.no), l = [...(no.length ? [S.both(x.sent, no)] : []), ...said.filter((t) => !t.no)]; return [...l.slice(0, 2), ...(l.length > 2 ? [`And ${l.length - 2} more.`] : [])].map((t) => (/[.!]$/.test(t) ? t : `${t}.`)).join(" "); }
  /** The guard stopped a program inside a command that looked harmless: he reads it. When it comes again, it has its card. */
  reached({ prog = "", grant = "", ...why }) {
    const on = [...this.running.values(), ...this.back.values()].filter((x) => x.tool === "Bash"), x = on.find((x) => grant && x.grant === grant) || (on.length === 1 ? on[0] : null), short = S.halted(prog, why), said = (((x || this.turn || {}).stops) ||= new Map()), here = !!x?.term && !!this.c && !!this.item(x.term);
    if (this.c && prog && !said.has(short)) { said.set(short, S.stopped(prog, why, here ? "" : x?.input.command, x?.grant ? x.to : null)); if (here) this.put(x.term, { why: this.stops(x) }); else this.add({ k: "line", t: said.get(short) }); if (this.turn) { this.turn.kept = short; this.sub(short); } }
    const l = [...this.running.values()].filter((x) => x.tool === "Bash"), cmd = l.length === 1 ? l[0].input.command : ""; if (!cmd) return; const old = this.known.get(cmd) || {}, to = [old.to, why.to].filter(Boolean); this.known.set(cmd, { ...old, ...why, ...(to.length ? { to: { l: [...new Set(to.flatMap((x) => x.l))], open: to.some((x) => x.open) } } : {}) });
  }
  /** Something was allowed: cards that would not be asked now go away. */
  again() { if (!this.agent) this.team.follow(); for (const [id, x] of this.asks) if (x.v && (this.as === "auto" || (!x.v.remote && !x.v.private && !x.v.secret && !x.v.main))) { const v = this.judge(x.tool, x.input, x.cwd); if (v.allow) this.settle(id, { key: "yes", self: true }, "Allowed"); } else if (this.as === "auto" && x.r && (x.r.net === "engine" || (x.r.net === "exec" && !this.E.guard.barrier.blind(x.r, this.E.guard.bin, true)))) this.settle(id, { key: "free" }, "Allowed"); }
  /** It runs now: the checkpoint first, then a line for it. Without a copy of the files nothing is changed: then it returns why, the tool doesn't run,
   *  and the answer ends, or Claude would try another way (review 23). */
  async run(tool, input, id, cwd) {
    const t = this.turn, x = { tool, input, cwd, turn: t.n, ...(THERE.test(tool) ? { there: this.computer?.name || "" } : {}) }, quiet = tool === "Bash" && !input.run_in_background && plainRead(input.command, { cwd, roots: ["/"], strange: this.strange }), on = this.lead ? { chat: this.c.parent, turn: this.lead.turn?.n, who: this.id } : { chat: this.id, turn: t.n }, team = (this.lead || this).team; x.on = on; x.plan = this.as === "plan"; if (this.agent && !this.lead?.turn) return "The user pressed Stop."; this.running.set(id, x); if (tool === "Bash") this.E.note();
    try { if (tool === "Bash") this.E.guard.ensure(); if (S.FILES.has(tool)) { x.paths = [this.full(S.fileOf(input), cwd)]; x.free = team.free(x.paths); const taken = team.mine(this, x.paths, true); if (taken) { this.running.delete(id); return taken; } await this.changes.before?.({ ...on, paths: x.paths, tool }); }
    else if ((tool === "Bash" && !quiet) || (/^mcp__/.test(tool) && !isAtlassianRead(tool) && x.there === undefined)) x.token = (await this.changes.bashBefore?.({ ...on, cwd, plan: !!x.plan, ...(tool === "Bash" ? { command: String(input.command || "") } : {}) })) ?? null;
    } catch (e) { this.running.delete(id); this.ctx.log(`no copy: ${e.stack}`); const why = (e.syscall && this.ctx.disk.failed(e)) || e.message; if (this.turn === t && !t.ended) { t.nocopy = why; this.p?.interrupt(); } return why; }
    if (!this.turn || t.ended) return; const now = S.now(tool, input); this.sub(now); if (QUIET.has(tool) && tool !== "Skill") return; if (S.FILES.has(tool)) this.web.over(); this.closeAns();
    if (tool === "Bash" && !quiet) { this.closeStep(); const k = S.command(input.command, cwd); x.term = this.add({ k: "term", repo: this.where(k.cwd, cwd).split("/")[0] || "", cmd: k.cmd, out: [], state: "run" }); x.t0 = Date.now(); this.tail.start(id, (l) => { l = S.unguard(l); if (l.length && (this.turn || this.back.has(id))) this.ev({ k: "out", id: x.term, add: l }); }, (l) => { if (this.c && this.item(x.term)?.state === "run") this.put(x.term, { why: l ? `It asks “${l}”, and nothing can be typed into it here. Run it in the terminal yourself.` : "" }); }); return; }
    if (tool === "mcp__device__run_command") { this.closeStep(); x.term = this.add({ k: "term", repo: x.there, cmd: String(input.command || "").trim(), out: [], state: "run" }); return; }
    if (!t.step) { const tally = new S.Tally(); t.step = { tally, id: this.add({ k: "step", t: now, now, f: [] }) }; } else this.put(t.step.id, { now }); x.step = t.step; x.quiet = quiet;
  }
  /** It ended, from the hook. */
  async post(i, bad) {
    const id = i.tool_use_id, x = this.running.get(id); if (!x) return; this.running.delete(id); if (x.tool === "Bash") this.E.note(); this.passed.delete(id); if (x.grant && !i.tool_response?.backgroundTaskId) this.E.guard.drop(x.grant); const on = x.on, r = i.tool_response || {}; if (!r.backgroundTaskId) this.unseen(x);
    let told = x.token === undefined; if (x.paths) { const w = { ...on, paths: x.paths, tool: x.tool }; const l = await this.kept(() => this.changes.after?.(w)); told = Array.isArray(l); if (l?.length && this.turn) this.turn.did = true; if (bad) (this.lead || this).team.leave(this, x.free); if (!bad) { this.wrote.set(id, w); (this.lead || this).team.did(this, x.paths); this.rules?.wrote(x.tool, x.input, x.cwd); } } if (x.token != null && x.plan) { told = true; if (r.backgroundTaskId) this.changes.bashBehind?.(x.token); else { const t = await this.putBack(x); if (t) this.tale.set(id, t); } } else if (x.token != null) { const l = await this.kept(() => this.changes.bashAfter?.(x.token)); told = Array.isArray(l); if (l?.length && this.turn) this.turn.did = true; (this.lead || this).team.trod(this, Array.isArray(l) ? l : []); } if (!told) this.ctx.fire("repo:changed", { project: this.c?.project });      /* else Changes has said it, for the repositories where something is another way now */ if (!this.c) return;
    if (x.term && x.there !== undefined) { const g = x.got, lines = g?.out?.trim() ? clean(g.out.replace(/\s+$/, "")).slice(-400) : null; this.back.set(id, x); return this.termEnd(id, { state: !g || g.stopped || this.halting ? "stopped" : g.ok ? "ok" : "err", ...(g?.why ? { why: g.why } : {}) }, lines); }
    if (x.term) {
      if (r.backgroundTaskId) { this.tail.is(id, r.backgroundTaskId); x.bg = true; if (this.item(x.term)) this.put(x.term, { bg: true }); x.task = r.backgroundTaskId; this.back.set(id, x); this.E.keep(); this.E.note(); this.behind(); const how = this.early.get(id); if (how) { this.early.delete(id); this.termEnd(id, how); } return; } const e = String(i.error || ""), code = /^(?:Error: )?Exit code (\d+)\n?/.exec(e), out = bad ? (/^The user doesn't want to proceed/.test(e) ? "" : e.slice(code?.[0].length || 0)) : [r.stdout, r.stderr].filter(Boolean).join("\n"), lines = out.trim() ? S.unguard(clean(out.replace(/\s+$/, ""))).slice(-400) : [];
      this.back.set(id, x); return this.termEnd(id, { state: i.is_interrupt || this.halting ? "stopped" : bad ? "err" : "ok", ...(code ? { why: `Exit code ${code[1]}` } : {}) }, out.trim() ? lines : null);
    }
    if (x.step && !bad && !x.stops) { const y = x.step.tally; if (x.quiet) { const k = S.command(x.input.command, x.cwd); y.ran(k.cmd, this.where(k.cwd, x.cwd).split("/")[0] || ""); } else if (x.there !== undefined) y.with.add(x.there); else y.add(x.tool, x.input, this.where(S.fileOf(x.input), x.cwd)); if (this.item(x.step.id)) this.put(x.step.id, { t: y.words(), ...y.more() }); }
  }
  /** Plan: what a command changed in the code all the same goes back, and he and the AI hear it. Returns the words for the AI. */
  async putBack(x) {
    const token = x.token; x.token = null; if (token == null) return ""; const v = await this.kept(() => this.changes.planAfter?.(token)); if (!v || !this.c || !(v.back.length + v.left.length)) return ""; const some = (l) => { const n = [...new Set(l)].map((p) => this.named(p)); return S.and([...n.slice(0, 3), ...(n.length > 3 ? [`${n.length - 3} more`] : [])]); }, left = v.left.map((f) => f.path); (this.lead || this).team.trod(this, left); if (left.length && this.turn) this.turn.did = true;
    this.add({ k: "line", t: [v.back.length && `Put back ${some(v.back)}: a command changed ${v.back.length > 1 ? "them" : "it"}, and Plan leaves the code as it is.`, left.length && `${some(left)} changed while a command ran. Kural isn’t sure that the command did it, so nothing was put back there. You can undo it in Changes.`].filter(Boolean).join(" ") });
    return [v.back.length && `The command changed ${some(v.back)} in the project. You are in Plan, so Kural put ${v.back.length > 1 ? "them" : "it"} back as before. Don’t try it another way: if the change is needed, it is a step of your plan.`, left.length && `${some(left)} changed while the command ran, perhaps by it, perhaps by the user. It was left as it is. Say so in your answer.`].filter(Boolean).join(" ");
  }
  /** One that ran on in the background: its program doesn't wait for an answer, so the AI hears it with the next message. */
  behindBack(x) { return (this.backing = Promise.all([this.backing, this.putBack(x).then((t) => { if (t && this.c) this.set({ claude: { ...this.c.claude, put: [...(this.c.claude?.put || []), t].slice(-10) } }); })]).catch((e) => this.ctx.log(`plan: ${e.stack}`))); }
  termEnd(id, set, out) { const x = this.back.get(id); if (x?.plan && x.token != null) this.behindBack(x); if (x) { this.unseen(x); this.late(x, set.state === "err"); } if (x?.stops) set = { ...set, state: "stopped", why: this.stops(x) }; this.tail?.end(id); this.back.delete(id); if (x?.grant) this.E.guard.drop(x.grant); if (x?.bg) { this.E.keep(); this.E.note(); this.behind(); } if (x && this.c && this.item(x.term)) this.put(x.term, { ...set, ...(out ? { out } : {}) }); }
  /** The Board counts with it: how many commands run on in the background. */
  behind() { const n = [...this.back.values()].filter((x) => x.bg).length; if (this.c && (this.c.behind || 0) !== n) this.set({ behind: n }); }
  /** He ends one command that runs in the background, with everything it started. The others and the answer go on. */
  async stopCmd(item) {
    const over = () => this.ctx.no("gone", "This command is over."), [id, x] = [...this.back].find(([, x]) => x.bg && x.term === item) || []; if (!x) throw over(); const cmd = this.item(item)?.cmd, all = await family({ file: this.tail?.fileOf(id), claude: this.p?.pid }); if (this.back.get(id) !== x) throw over();
    await this.p?.ask({ subtype: "stop_task", task_id: x.task }, 3000); this.ends([id], async () => end(all)); if (this.back.get(id) !== x) return; this.termEnd(id, { state: "stopped" }); if (cmd) this.gone([cmd], "the user stopped it");
  }
  /** The answer of a tool. It comes after all its hooks, his own too: what his formatter wrote meanwhile belongs to this change (review 24). */
  async result(b) { if (this.running.has(b.tool_use_id)) { const t = typeof b.content === "string" ? b.content : (b.content || []).map((x) => x.text || "").join("\n"); await this.post(b.is_error ? { tool_use_id: b.tool_use_id, error: t } : { tool_use_id: b.tool_use_id, tool_response: { stdout: t } }, !!b.is_error); } const w = this.wrote.get(b.tool_use_id); this.wrote.delete(b.tool_use_id); if (w) await this.kept(() => this.changes.after?.({ ...w, again: true })); if (b.is_error) this.noTail(); this.sub(`Waiting for ${this.N}`); }
  closeStep() { const t = this.turn; if (!t?.step) return; const s = t.step; t.step = null; const words = s.tally.words(); if (words || [...this.running.values()].some((x) => x.step === s)) this.put(s.id, { now: "", ...(words ? { t: words } : {}) }); else this.ev({ k: "drop", id: s.id }); }

  // ---------- cards
  openAsks() { return this.c.items.filter((i) => i.k === "ask" && !i.done && !i.off); }
  card(item, signal, more = {}) {
    if (this.agent) { const its = (t) => t?.replace(/ in this chat\b/, " for this agent"); item = { ...item, s: its(item.s), buttons: item.buttons?.flatMap(([t, ...b]) => [[its(t), ...b], ...(b[0] === "always" && / in this chat\b/.test(t) && this.lead?.team.live().length > 1 ? [[t.replace(/ in this chat\b/, " for all agents"), "crew"]] : [])]) }; }      // (it is read in the chat that leads, too)
    if (signal?.aborted) return Promise.resolve(null); if (!this.turn) more.was = this.c.status === "idle" ? this.c.sub : "";
    this.closeAns(); this.closeStep(); const now = Date.now(), spent = (this.c.spent || 0) + (this.c.status === "run" ? now - this.c.t0 : 0), id = this.add({ k: "ask", ...item, spent }); this.set({ spent, status: "ask", sign: "ask", sub: S.short(item.t, 80), at: now }); this.tell("ask", plainText(item.t)); this.lead?.team.ask(this, id);
    return new Promise((done) => { this.asks.set(id, { ...more, done }); signal?.addEventListener("abort", () => this.settle(id, null)); });
  }
  /** a: {key, words} or null: nobody can answer it any more. key "gone": what it was about isn't there any more, and note says so to the AI. */
  settle(id, a, label) { const x = this.asks.get(id); if (!x) return; this.asks.delete(id); this.put(id, a && a.key !== "gone" ? { done: label } : { off: true }); const open = this.openAsks(); if (!this.turn && x.net) this.set(open.length ? { status: "ask", sub: S.short(open.at(-1).t, 80) } : { status: "idle", sign: "", sub: x.was || "" }); else if (this.turn && !this.turn.ended) this.set(open.length ? { status: "ask", sub: S.short(open.at(-1).t, 80) } : { status: "run", sign: "", sub: `Waiting for ${this.N}`, t0: Date.now() }); x.done(a); }
  answer(item, key, words = "", held = false) {
    const i = this.item(item); if (i?.agent && !i.done && !i.off) return this.E.chat(i.agent.chat).answer(item, key, words, held); if (!i || i.k !== "ask" || i.done || i.off || !this.asks.has(item)) throw this.ctx.no("gone", "This question is over."); words = words.trim(); const b = i.buttons.find((x) => x[1] === key);
    const again = (note = "") => { const x = this.asks.get(item); this.asks.delete(item); this.put(item, { off: true }); x.done({ key: "again", note }); }, now = () => { const t = this.asks.get(item).same?.(); if (t) { again(t); throw this.ctx.no("old", ""); } };        // his yes is for what he saw. The new card says what changed, once (4D10)
    if (i.what === "robot") {      // only a key that a person holds sends it: no words, no click, and not when the card is old
      const old = Date.now() - i.at > (this.E.opt.old || 120000); if (words) throw this.ctx.no("held", "Words don’t send this. Hold Enter on its card."); if (key === "no") return this.settle(item, { key }, b[0]); if (key === "again") return again(); if (key === "web" && b) return this.settle(item, { key }, b[0]);      // (it opens nothing by itself)
      if (key !== "yes") throw this.ctx.no("key", "This answer is not possible here.");
      if (held !== true) throw this.ctx.no("held", "Hold Enter on the card to send this."); if (old) { again(); throw this.ctx.no("old", "This was more than 2 minutes old. Look at the machine again."); } now(); return this.settle(item, { key }, b[0]);
    }
    if (words && i.what !== "question" && YES.test(words)) { now(); return this.settle(item, { key: i.buttons[0][1] }, words); } if (words) return this.settle(item, { key: "", words }, words); if (!b) throw this.ctx.no("key", "This answer is not possible here."); if (key !== "no" && !this.freed(key, this.asks.get(item))) now(); this.settle(item, { key }, b[0]);
  }
  /** "Always" holds for the command whatever its files say, so a change of them (the other agents write all the time) doesn't ask again. Only while it is still a plain command: never a machine, main or anything else that has to be seen. */
  freed(key, x) { if (!/^(always|crew)$/.test(key) || x?.tool !== "Bash" || !kindOf(x.tool, x.v) || x.v.suite || x.v.once) return false; const v = this.judge(x.tool, x.input, x.cwd); return !!v.allow || !!(v.ask && kindOf(x.tool, v) && !v.remote && !v.suite && !v.once && !v.deny); }
  pick(item, answers) { const i = this.item(item); if (i?.agent && !i.done && !i.off) return this.E.chat(i.agent.chat).pick(item, answers); if (!i?.qs || !this.asks.has(item)) throw this.ctx.no("gone", "This question is over."); const l = i.qs.map((q) => [q.q, [answers[q.q] ?? []].flat().map(String).join(", ")]); if (!l.some((x) => x[1])) throw this.ctx.no("key", "Choose an answer first."); this.settle(item, { answers: Object.fromEntries(l.filter((x) => x[1])) }, l.map((x) => x[1]).filter(Boolean).join("; ")); }
  async question(input, signal) {
    const qs = (input.questions || []).map((q) => ({ q: q.question, head: q.header || "", many: !!q.multiSelect, opts: (q.options || []).map((o) => ({ t: o.label, s: o.description || "" })) })); if (!qs.length) return { allow: false, message: "There was no question." }; const one = qs.length === 1 && !qs[0].many;
    const a = await this.card({ what: "question", t: qs.length === 1 ? qs[0].q : `${qs.length} questions`, qs, buttons: [...(one ? qs[0].opts.map((o, n) => [o.t, String(n)]) : []), ["Skip", "skip"]] }, signal); if (!a) return { allow: false, message: "The user pressed Stop." };
    if (a.key === "skip") return { allow: false, message: "The user skipped the question. Decide it yourself, and say in your answer what you chose." }; if (a.words && /\?\s*$/.test(a.words)) return { allow: false, message: `The user asks something first: ${a.words}\nAnswer it shortly, then ask your question again with AskUserQuestion.` };
    const answers = a.answers || { [qs[0].q]: a.words || qs[0].opts[+a.key].t }; return a.words && qs.length > 1 ? { allow: false, message: `The user answered in their own words: ${a.words}` } : { allow: true, input: { ...input, answers } };
  }
  /** The mode changed while it works: Auto answers the cards it would not have asked. */
  mode() { if (this.as === "auto") this.again(); else if (!this.agent) this.team.follow(); }

  // ---------- the end of an answer
  async done(t, m) {
    // A session whose background command was cut off begins with an empty turn of Claude Code's own: that is not the end of his answer.
    if (t.life === "queued" && !this.halting && (!m.is_error || (this.trails && m.subtype === "error_during_execution"))) { this.trails = false; return; }      // (trails: what he stopped before this message ends only now)
    const text = [t.bad, ...(m.errors || []), m.is_error ? m.result : ""].filter(Boolean).join("\n"); if (this.halting) { t.over = true; return this.halted?.(); } if (t.compact) return this.compacted(t, m.is_error ? text || m.subtype : ""); if (m.is_error && !t.any && /No conversation found/i.test(text)) return this.anew(t, text);
    const s = this.c.claude; this.set({ claude: { ...s, id: this.p?.session || s.id, ok: true } }); const w = Math.max(0, ...Object.values(m.modelUsage || {}).map((x) => x.contextWindow || 0)); if (t.used) { if (this.p) this.p.knows = true; const or = { used: t.used, window: w || this.c.context?.window || 200000 }; if (!this.c.context?.parts) this.set({ context: or }); this.context(or); }
    if (t.nocopy) { this.closeAns(); this.closeStep(); return this.end(t, this.noRoom(t.nocopy, t.nocopy) || { why: "error", t: t.nocopy }); } if (m.is_error) return this.end(t, this.noRoom(text) || this.acc.failed(text || m.subtype)); this.fulls = 0; this.acc.ok(); if (!t.ans && !t.buf && !t.last && (t.bad || m.result)) { this.text(t.bad || m.result); } this.closeAns(); this.closeStep(); if (!this.agent && this.team.park(t)) return;
    // a rule he wants kept, changed or removed: the last lines of the answer become cards
    const keep = t.last && this.rules?.offer(this.item(t.last)?.t); if (keep) { if (keep.rest) this.put(t.last, { t: keep.rest }); else this.ev({ k: "drop", id: t.last }); for (const r of keep.cards) this.add({ k: "rule", ...r }); }
    const last = t.last && this.item(t.last), plan = !this.agent && this.as === "plan" && last && P.planOf(last.t); if (plan) { this.ev({ k: "drop", id: t.last }); for (const i of this.c.items) if (i.k === "plan" && i.state === "open") this.put(i.id, { state: "old" }); const ids = this.repos.map((r) => r.id); this.add({ k: "plan", t: plan.t, text: plan.text, state: "open", steps: plan.steps.map((x) => { const r = /^[`*]*([\w.-]+)[`*]*(\s*:\s*|\s+|(?=\/))(.*)$/s.exec(x); return r && ids.includes(r[1]) ? { repo: r[1], t: r[2] ? r[3] : x } : { repo: "", t: x }; }) }); }
    return this.end(t, null, plan ? "A plan is ready" : t.kept || "");
  }
  /** Always the last thing of an answer, however it ended. stop: {why, t, held}. */
  async end(t, stop, sub = "") {
    if (t.ended) return; t.ended = true; if (stop?.why === "model" && this.model?.name) stop = { ...stop, t: `Your account doesn’t have ${this.model.name}.` }; this.web.end(!!stop); await this.team.halt(stop && stop.why !== "user" ? (stop.held && stop.t) || "The chat that leads it stopped." : ""); if (stop && t.ai === "codex") this.sent.clear(); /* (it forgot them: they wait here) */ this.closeAns(); this.set({ writing: "", tail: "" }); for (const [id, a] of [...this.asks]) if (!a.net || !a.free()) this.settle(id, null); for (const i of this.openAsks()) if (!this.asks.has(i.id)) this.put(i.id, { off: true });      // (one of a command in the background goes on)
    for (const id of [...this.running.keys()]) await this.post({ tool_use_id: id, error: "", is_interrupt: true }, true); for (const x of this.back.values()) if (x.plan && x.token != null) this.behindBack(x); await this.backing; this.tale.clear(); this.closeStep(); let files = []; const lead = this.lead; try { files = this.agent ? (await this.changes.agentFiles?.({ chat: this.c.parent, turn: lead?.turn?.n, who: this.id })) || [] : (await this.changes.turnEnd?.({ chat: this.id, turn: t.n }))?.files || []; } catch (e) { this.ctx.log(`turnEnd: ${e.stack}`); }
    if (!this.c) { this.turn = null; return; } if (this.agent) { if (files.length && (t.did /* the same numbers can be another change */ || JSON.stringify(this.c.items.findLast((i) => i.k === "files")?.f) !== JSON.stringify(files))) this.add({ k: "files", f: files, own: true }); } else if (files.length) { this.add({ k: "files", f: files, turn: t.n }); await this.stands(files); if (!this.c) { this.turn = null; return; } } const { held, until, ...line } = stop || {}; if (!this.agent && (line.why === "limit" || line.why === "login")) delete line.t;   // the line above the box says it
    const now = Date.now(), time = worked(this.ctx, this.c, this.c.status === "run" ? now : 0); if (stop) this.add({ k: "stop", ...line, spent: time.spent });
    // More of his messages are with Claude: it goes on with them at once.
    const more = !stop && this.p && !this.p.gone && this.sent.size; this.turn = null; if (more) { this.set(time); this.byItself(true); clearTimeout(this.lost); this.lost = setTimeout(() => { if (this.sent.size && this.turn && !this.turn.any) { const l = this.waiting(), x = this.turn; this.free(); x.ended = true; this.turn = null; this.begin(l); } }, 30000); return; }
    if (this.agent) {
      this.set({ status: "idle", sub: !stop ? "Done" : stop.why === "user" ? "Stopped" : S.short(stop.t, 80), sign: "", seen: true, ...time, cut: !!stop, at: Date.now() }); if (!stop && this.waiting().length) this.next ||= { ids: [], more: {} };
      if (!this.next && !this.speaks) this.free("your work was over"); return lead?.team.over(this, stop, files);      // (nobody waits for its program: it ends, with what it left running)
    }
    const how = !stop ? "done" : stop.why === "user" ? "stopped" : "bad", here = this.here(); this.set({ status: "idle", sub: stop ? (stop.why === "user" ? "Stopped" : S.short(stop.t, 80)) : sub, sign: here || how === "stopped" ? "" : how, seen: here || how === "stopped", ...time, cut: !!stop, at: Date.now() });
    if (held) { this.E.held.add(this.id); if (!this.acc.blocked() && !this.ctx.disk.full) setTimeout(() => this.E.release(), 0); } else if (!stop) { const l = this.waiting(), h = l.length ? { n: 0 } : this.team.held(); if (h.n) { this.E.held.add(this.id); setTimeout(() => this.E.release(), 0); } if (l.length) setTimeout(() => !this.busy && this.c && this.begin(this.waiting()), 0); }
    if (how !== "stopped") this.tell(how, how === "bad" ? stop.t : t.note || plainText(this.c.items.findLast((i) => i.k === "ans" || i.k === "plan")?.t) || "Ready"); this.ctx.fire("chat:idle", this.id, how, files); this.rest(); if (this.c && !this.turn && this.openAsks().length) this.set({ status: "ask", sign: "ask", sub: S.short(this.openAsks().at(-1).t, 80) });
  }
  /** Two chats in one repository share the folder, and it stands on the branch of the first. This one says so once, or he looks for its lines on the wrong branch. */
  async stands(files) {
    const said = [...(this.c.claude.stands || [])]; for (const r of this.repos.filter((r) => r.trust === "yes" && files.some(([p]) => p.startsWith(`${r.id}/`)))) try {
      const on = (await gitOf(r.dir)) && await branchOf(r.dir), mine = this.c?.branch, key = `${r.id} ${on}`; if (!on || !mine || on === mine || said.includes(key)) continue; const other = this.ctx.chats.all().find((m) => m.id !== this.id && m.branch === on); if (!other) continue;
      said.push(key); this.set({ claude: { ...this.c.claude, stands: [...said] } }); this.add({ k: "line", t: `${r.id} is on ${on}, the branch of “${other.title}”. A commit of this chat goes to a branch of its own.` });
    } catch (e) { this.ctx.log(`branch of ${r.id}: ${e.message}`); }
  }
  /** Nobody needs the process for a while: it ends. The next message opens the same session again. */
  /** Nothing of it goes on, and nothing of it waits for him: a command in the background, a card, a program that outlived its command and sends to a machine. */
  get idles() { for (const [pid, [at]] of this.senders) if (born(pid) !== at) this.senders.delete(pid); return !this.busy && !this.halting && !this.back.size && !this.senders.size && !this.asks.size && !(this.speaks && this.lead?.team.talk.holds(this.id)); }
  rest() { this.rested = Date.now(); if (this.p) setImmediate(() => this.E.few?.()); clearTimeout(this.idle); this.idle = setTimeout(() => { if (!this.busy && !this.idles) return this.rest(); if (!this.busy) this.free(); }, this.E.opt.idle || (this.p?.ai === "codex" ? 36e5 : 600000)); /* (codex can't open a conversation again: a new one hears only the text) */ this.idle.unref?.(); }
  /** Stop, because the arm does something wrong: what sends to a machine ends too, in the background or on its own way, and its yes with it. A server that
   *  never reached one goes on. */
  async disarm() {
    const l = [...this.running, ...this.back, ...this.later].filter(([, x]) => x.sent || x.far), claude = this.p?.pid, pids = [...this.senders].map(([pid, [at]]) => [pid, at]); if (!l.length && !pids.length) return;
    for (const [id, x] of l) { if (id) this.disarmed.add(id); x.nets = null; x.yes = false; if (x.grant) this.E.guard.drop(x.grant); } for (const [, id] of this.senders.values()) if (id) this.disarmed.add(id); this.senders.clear(); this.later.clear();
    const bg = l.filter(([id, x]) => x.bg && this.back.get(id) === x); await Promise.all([{ pids }, ...bg.map(([id]) => ({ file: this.tail?.fileOf(id) }))].map(async (o) => { const all = await family({ ...o, claude }); this.ends(bg.map(([id]) => id), async () => end(all)); }));
    const cmds = []; for (const [id, x] of bg) if (this.back.get(id) === x) { this.p?.ask({ subtype: "stop_task", task_id: x.task }, 3000); const cmd = this.item(x.term)?.cmd; if (cmd) cmds.push(cmd); this.termEnd(id, { state: "stopped" }); } this.gone(cmds, "the user stopped it");
  }
  stop() { return (this.stopping ||= this.stopNow().finally(() => { this.stopping = null; })); }
  async stopNow() {        // (an agent that is done may have left something behind that sends)
    this.E.held.delete(this.id); const t = this.turn, quiet = Promise.all([this, ...[...this.team.rows(), ...this.team.talk.all().flatMap((i) => i.who)].map((r) => this.team.chatOf(r))].map((x) => x?.disarm())).catch((e) => this.ctx.log(`stop: ${e.stack}`)); if (!t) await quiet; if (t?.compact) { this.free(); return this.compacted(t); } if (!t && this.back.size) return this.free("the user stopped it"); if (!t || this.halting) return; this.set({ sub: "Stopping" }); this.halting = true; const crew = this.team.halt().catch((e) => this.ctx.log(`agents: ${e.stack}`)), p = this.p, still = t.parked && !this.sent.size; const front = [...this.running].filter(([, x]) => x.tool === "Bash").map(([id]) => ({ id })); let sure = !!p && t.live;      // (still: its program has ended its reply, only the agents work)
    for (const id of [...this.asks.keys()]) this.settle(id, null); this.unlink(); this.helps.halt(); this.web.halt();      // (what runs on the other computer ends now, not when Claude has stopped)
    // (looked for before Claude ends its shell, too: afterwards nobody knows whose child was whose, and a Mac shows the environment of its own programs, bash among them, to nobody)
    const seen = sure && front.length ? await ofCmds(front, { claude: p.pid }).catch(() => []) : [];
    if (sure) { // what still waits comes back first, or Claude would go on with it
      const back = []; await Promise.all([...this.sent].map(async ([u, id]) => { const out = await p.takeBack(u); if (out === false) return this.took(id, true); back.push(u); if (out === null) sure = false; })); this.sent.clear();
      let taken = false; // the message of this answer itself may wait behind something Claude began on its own: it would be carried out after the stop
      if (t.uuid && p.ai !== "codex" && (t.life === "queued" || (!t.any && t.life !== "started")) && !p.gone) { const out = await p.takeBack(t.uuid); if (out !== false) back.push(t.uuid); if (out === null) sure = false; taken = !!out && !t.any; if (out && t.handed) sure = false; /* (it told a new Claude what was said before: that one starts again) */ }
      this.unsaid(back);
      const end = new Promise((r) => (this.halted = r)); if (!still && !t.ended && !t.over && !p.gone) { const said = p.interrupt(), after = (ms, f) => new Promise((r) => setTimeout(() => { f(); r(); }, ms)); await Promise.race([end, taken ? said.then((yes) => after(400, () => { if (!yes) sure = false; else this.trails = true; })) : after(this.E.opt.patience || 3000, () => { sure = false; })]); } this.halted = null;      // (taken back: only something of its own can still end, and that says so at once. What runs in the background goes on)
    }
    if (sure && front.length) this.ends(front.map((c) => c.id), async () => end([...seen, ...await ofCmds(front, { claude: p.pid })]));      // (what the command in front had started and what didn't listen goes too: nobody says that it runs on)
    if (!sure) this.free(); else this.set({ claude: { ...this.c.claude, ok: true } }); await crew; await quiet; await this.do(() => this.end(t, { why: "user" })); this.halting = false;
  }
  /** A message that came back before Claude read it took Kural's notes with it (another mode, a role, what ended): they go along with the next one. */
  unsaid(uuids) {
    const u = [...this.knew.keys()].find((x) => uuids.includes(x)), was = this.knew.get(u); this.knew.clear(); if (!was || !this.c) return; const now = this.c.claude || {};
    this.set({ claude: { ...now, told: was.told, face: was.face, put: [...(was.put || []), ...(now.put || [])], ended: [...(was.ended || []), ...(now.ended || [])] } });
  }
  /** Forget Claude's session: the conversation was changed. */
  reset() { this.free(); this.set({ claude: { turn: (this.c.claude || {}).turn || 0, face: this.c.claude?.face || null }, context: null }); }
}
module.exports = { Chat, worked };
