// The engine: every chat of Kural and the user's own Claude Code behind it. chat.js is one chat, account.js the program, its login
// and what is wrong, policy/ what may run without a question, prompt.js what Claude is told. Others use:
//   ctx.areas.claude.account.blocked() -> "" | what stops Claude now, .usage(rate_limit_event), .bin()
// Fires "chat:idle" (id, how: done | stopped | bad, files: what this answer changed) and tells the pages (event "tell") what happened in a chat he doesn't look at.
const { carried, madeToo } = require("./added");
const fs = require("fs"), path = require("path");
const makeAccount = require("./account"), { moreOf } = require("./models"), makeGpt = require("../chatgpt/account"), { aiOf } = require("../ai/table"), makeGuard = require("./guard"), { Chat, worked } = require("./chat"), title = require("./title"), finder = require("./find-chats"), files = require("../core/files"), { makeHide } = require("./hide"), endLeft = require("./left"), { LIVE } = require("./agents"), makeCrew = require("./crew"), { ofCmds, end } = require("./family"), { killTree } = require("./killtree"), makeThinks = require("./thinks");
const SET = { title: "string", folder: "string", pinned: "boolean", closed: "boolean", seen: "boolean", mode: "string", model: "string", effort: "string", ultra: "boolean", draft: "object", device: "string", role: "string", commit: "object" };
/** What he wrote on the commit page and has not sent: his messages (a repository -> its text) and a branch he chose himself. null: nothing is left of it. */
const begun = ({ msg, branch }) => { const l = Object.entries(msg || {}).filter(([r, t]) => typeof t === "string" && r.length < 200).slice(0, 100).map(([r, t]) => [r, t.slice(0, 20000)]), b = typeof branch === "string" ? branch.slice(0, 300) : ""; return l.length || b ? { msg: Object.fromEntries(l), branch: b } : null; };

const CLOSED = "Stopped when Kural closed.", AGAIN = "Kural’s work had to start again.";

module.exports = (plain) => {
  const hide = makeHide(), ctx = hide.exit(plain);       // everything the engine writes goes through here: no value from .env (4D8)
  const opt = ctx.options.claude || {}, thinks = makeThinks(path.join(ctx.data, "claude-flags.json"), opt.env), live = new Map(), pidFile = path.join(ctx.data, "claude-pids.json"), pids = new Map(); let off = false, parent = "", bye = false;
  /** What must outlive Kural: the chats that wait for Claude, and the commands Claude left running in the background: {held: [chat], back: {chat: [item]}} */
  // Its time says when Kural was there last: it is touched while a chat works (beat). After a crash nothing else knows it, for an answer can be silent for minutes.
  const leftFile = path.join(ctx.data, "claude-left.json"), beat = setInterval(() => { if (!off && [...live.values()].some((x) => x.busy)) try { const now = new Date(); fs.utimesSync(leftFile, now, now); } catch { /* not there yet */ } }, opt.beat || 5000).unref(), keep = files.later(() => { if (!off) files.writeJson(leftFile, { parent, ...(bye ? { bye } : {}), held: [...E.held], back: Object.fromEntries([...live].map(([id, x]) => [id, [...x.back.values()].filter((b) => b.bg).map((b) => b.term)]).filter(([, l]) => l.length)) }); }, 0);
  class Held extends Set { add(id) { super.add(id); keep(); return this; } delete(id) { const had = super.delete(id); if (had) keep(); return had; } clear() { super.clear(); keep(); } }
  /** No fsync here and for the commands below: after a power cut none of them runs. */ const quick = (f, t) => { fs.writeFileSync(`${f}.new`, t, { mode: 0o600 }); files.again(() => fs.renameSync(`${f}.new`, f)); };
  const saved = () => { try { quick(pidFile, JSON.stringify([...pids])); } catch (e) { if (!ctx.disk.failed(e)) ctx.log(`pids: ${e.message}`); } };      // (thrown where a program ends it would leave its chat at work for ever)
  const savedSoon = files.later(() => { if (!off) saved(); }, 100);
  /** The commands that run now, for a start after a crash (left.js). */
  const cmdFile = path.join(ctx.data, "claude-cmds.json"), writeCmds = (l) => { try { quick(cmdFile, JSON.stringify(l)); } catch (e) { if (!ctx.disk.failed(e)) ctx.log(`commands: ${e.message}`); } }, note = files.later(() => { if (!off) writeCmds([...new Set([...live.values()].flatMap((x) => [...x.running, ...x.back]).filter(([, x]) => x.tool === "Bash").map(([id]) => id).concat(...E.ending))]); }, 0);
  /** Each program of Claude Code holds some 150 MB. Two that rest are kept, for the chats he goes to and fro between; an older one ends early, and its next message opens the same conversation again. */
  const FEW = 2, few = () => { const l = [...live.values()].filter((x) => x.p && !x.p.gone && x.idles && (x.p.ai || "claude") === "claude").sort((a, b) => (a.rested || 0) - (b.rested || 0)); for (const x of l.slice(0, Math.max(0, l.length - FEW))) { clearTimeout(x.idle); x.free(); } };
  const E = { ctx, few, hide, opt, thinks, held: new Held(), keep, note, ending: new Set(), tmp: path.join(ctx.data, "claude-tmp"), name, release, models(info) { const l = E.account.modelsOf(info); if (l && JSON.stringify(l) !== JSON.stringify(ctx.S.claude.models)) ctx.set("claude", { ...ctx.S.claude, models: l, more: moreOf(l) }); },
    /** The processes, for a start after a crash: they must not go on without anybody. */
    pid(pid, session) { if (!pid || off) return; if (session) { pids.set(pid, session); saved(); } else { pids.delete(pid); savedSoon(); } } };      // (a hundred that end together are one write)
  E.guard = makeGuard(ctx, { PATH: opt.env?.PATH, temp: opt.temp, repos: () => ctx.S.projects.flatMap((p) => p.repos.filter((r) => !r.missing).map((r) => r.dir)), plans: (id) => live.get(id)?.c && live.get(id).as === "plan", autos: (id) => live.get(id)?.c && live.get(id).as === "auto", stopped: (id, why) => live.get(id)?.reached(why), ran: (id, o) => live.get(id)?.went(o), reach: async (id, r, signal) => live.get(id)?.reach(r, signal) ?? false, claude: (id) => live.get(id)?.p?.pid || 0, whose: (cmd, l) => [...live].find(([, x]) => (cmd && (x.running.has(cmd) || x.back.has(cmd))) || (x.p?.pid && l.some((p) => p.pid === x.p.pid)))?.[0] || "", ...(opt.barrier !== undefined ? { lib: opt.barrier } : {}), test: !!opt.barrierTest });
  E.account = makeAccount(ctx, { release: (now) => release(now), stopChat: (id) => live.get(id)?.stop() });
  // the chats that run on ChatGPT: what stops them is its own
  E.gpt = makeGpt(ctx, { release: () => release(), stopChat: (id) => live.get(id)?.stop(), uses: () => ctx.chats.all().some((m) => aiOf(m.model) === "codex"), waits: () => [...E.held].some((id) => aiOf(ctx.S.chats[id]?.model) === "codex") });
  /** Agents (agents.js): who begins next, over all chats (crew.js). */
  E.crew = makeCrew({ teams: () => (off ? [] : [...live.values()].filter((x) => x.c && x.busy && !x.agent).map((x) => x.team)), working: () => [...live.values()].filter((x) => x.busy && x.agent).length, opt: opt.crew, log: ctx.log }); E.pump = () => E.crew.next();
  const chat = (E.chat = (id) => { ctx.chats.need(id); let x = live.get(id); if (!x) live.set(id, (x = new Chat(E, id))); return x; });
  /** An agent belongs to its chat: what is done with whole chats is done with that one. */
  const whole = (id) => { const x = chat(id); if (x.lead) throw ctx.no("agent", "This is an agent. It belongs to the chat that leads it."); return x; };
  const crew = (id) => ctx.chats.all().filter((m) => m.parent === id).map((m) => m.id);
  async function drop(id) { const x = chat(id); if (x.busy) await x.stop(); for (const a of crew(id)) await drop(a); clearTimeout(x.idle); x.team.close(); x.web.close(); x.free(); E.held.delete(id); live.delete(id); ctx.chats.remove(id); }
  /** What stopped Claude is over: the chats that waited go on. */
  let look = null;
  /** now: all of them. Else a chat that only waits for agents goes on with those whose own limit is over: one model can be used up while the others work. */
  function release(now = false) {
    if (off || ctx.disk.full) return; clearTimeout(look); let at = 0;
    for (const id of [...E.held]) {
      if (!ctx.chats.get(id)) { E.held.delete(id); continue; } const x = chat(id); if (x.acc.blocked() || (x.ai === "codex" && !E.gpt.known())) continue;
      const h = !now && x.crewOnly() && x.team.held(); if (h?.n && !h.now) { if (h.at) at = Math.min(at || h.at, h.at); continue; } E.held.delete(id); x.goOn(!now);
    }
    if (at) { look = setTimeout(release, Math.min(15000, Math.max(50, at - Date.now()))); look.unref?.(); }      // (not one long timer: the laptop may sleep over it)
  }

  /** At once from his words, then from Haiku. His own name stays. */
  function name(x, text) {
    if (x.c.named) return; const t = title.first(text); x.set({ title: t, named: "auto" }); if (opt.title === false || E.account.blocked() || !E.account.bin() || /^\//.test(text)) return;
    title.ask({ bin: E.account.bin(), env: opt.env, args: opt.args, tmp: path.join(E.tmp, `title-${x.id}`), text, usage: E.account.usage }).then((n) => { if (n && !off && x.c?.named === "auto" && x.c.title === t) x.set({ title: n }); }).catch(() => {});
  }

  // his plugins changed (../plugins): a program that rests ends, one that works is started again with the next message
  ctx.on("claude:setup", () => { if (off) return; E.setup = (E.setup || 0) + 1; for (const x of live.values()) if (x.c) x.trust(); });
  ctx.on("disk:free", () => { if (off) return; saved(); release(); });
  ctx.on("state", (k) => { if (k === "ais" && !off) E.gpt.draw(); if (k === "projects" && !off) for (const x of live.values()) if (x.c) x.trust(); });

  // ---------- after a start: nothing may look as if it still worked
  const time = (...f) => { try { return fs.statSync(path.join(ctx.data, ...f)).mtimeMs; } catch { return 0; } };
  async function recover() {
    // Without the file (it is lost, or can't be opened now) the chats say it themselves: who waits (resume), and which commands ran on.
    const left = files.readJson(leftFile, true) || { back: Object.fromEntries(ctx.chats.all().filter((m) => m.behind).map((m) => [m.id, (ctx.chats.get(m.id)?.items || []).filter((i) => i.k === "term" && i.bg && i.state === "run").map((i) => i.id)])) }, last = time("claude-left.json"), C = ctx.areas.changes;
    // Did Kural close, or only this process? The window that started the last one still runs then (tester D23).
    const by = opt.parent || "", again = !!by && left.parent === by && !left.bye; bye = false; parent = by;
    E.gone = killTree.wait(endLeft(ctx.data)).finally(() => { if (off) return; saved(); note(); });      // until then nobody else may open the same conversation, and the next start would look for them again
    fs.rmSync(E.tmp, { recursive: true, force: true });
    let found = []; try { found = (await ctx.areas.changes?.recover?.()) || []; } catch (e) { ctx.log(`recover: ${e.stack}`); }
    const alive = (id) => time("chats", id, "events.jsonl");   // the last thing that was written: until then it worked
    for (const m of ctx.chats.all()) {
      const mine = found.filter((f) => f.chat === m.id && f.files?.length), cut = m.status === "run" || m.status === "ask"; if (!cut && !mine.length) continue; const c = ctx.chats.get(m.id), until = Math.max(alive(m.id), last); if (!c) continue;
      // what an agent had changed stands in the book of the chat that leads it: its own chat and its line must know it, too
      const did = new Map(); if (cut) for (const [who, lead] of m.parent ? [[m.id, m.parent]] : c.items.filter((i) => i.k === "agents" && i.state === "run").flatMap((i) => i.list.filter((r) => LIVE.has(r.state)).map((r) => [r.chat, m.id]))) try { const f = await C?.agentFiles?.({ chat: lead, turn: ctx.chats.get(lead)?.claude?.turn, who }); if (f?.length) did.set(who, f); } catch (e) { ctx.log(`recover: ${e.stack}`); }
      if (did.has(m.id)) ctx.chats.add(c, { k: "files", f: did.get(m.id), own: true });
      for (const i of [...c.items]) { if (i.k === "ans" && i.live) ctx.chats.ev(c, { k: "set", id: i.id, set: { live: false } }); if (i.k === "term" && i.state === "run") ctx.chats.ev(c, { k: "set", id: i.id, set: { state: "stopped" } }); if (i.k === "ask" && !i.done && !i.off) ctx.chats.ev(c, { k: "set", id: i.id, set: { off: true } }); if (i.k === "step" && i.now) ctx.chats.ev(c, { k: "set", id: i.id, set: { now: "" } }); if (i.k === "page" && ["works", "waits", "yours"].includes(i.state)) ctx.chats.ev(c, { k: "set", id: i.id, set: { state: "stopped", t: i.t.replace(/^Uses /, "Used ").replace(/^Looks at /, "Looked at ") } }); if (i.k === "ai" && (i.state === "run" || i.state === "set")) ctx.chats.ev(c, { k: "set", id: i.id, set: { state: "stopped" } }); if (i.k === "group" && (i.state === "run" || i.live)) ctx.chats.ev(c, { k: "set", id: i.id, set: { live: null, t0: 0, ms: (i.ms || 0) + Math.max(0, i.t0 ? until - i.t0 : 0), ...(i.state === "run" ? { state: "stopped", why: again ? "Kural had to start again" : "Kural was closed", ...(i.work ? {} : { cut: true, told: false }) } : {}) } }); if (i.k === "agents" && i.state === "run") ctx.chats.ev(c, { k: "set", id: i.id, set: { state: "stopped", low: false, t0: 0, ms: i.ms + Math.max(0, i.t0 ? until - i.t0 : 0), list: i.list.map((r) => (LIVE.has(r.state) ? { ...r, state: "stopped", now: "", t0: 0, ms: r.ms + Math.max(0, r.t0 ? until - r.t0 : 0), why: again ? "Kural had to start again" : "Kural was closed", ...(did.has(r.chat) ? { files: did.get(r.chat).length } : {}) } : r)) } }); }
      for (const f of mine) if (!c.items.some((i) => i.k === "files" && i.turn === f.turn)) ctx.chats.add(c, { k: "files", f: f.files, turn: f.turn });
      if (cut) { const time = worked(ctx, c, m.status === "run" ? until : 0); ctx.chats.add(c, { ...(again ? { k: "stop", why: "error", t: AGAIN } : { k: "stop", why: "cut" }), ...time }); ctx.chats.set(c, { status: "idle", sub: again ? AGAIN.slice(0, -1) : "Stopped when Kural closed", sign: "", writing: "", tail: "", closed: false, cut: true, ...time }); }
    }
    // an agent that never got its turn, or was over just then
    for (const m of ctx.chats.all()) if (m.parent && m.sub === "Waits for its turn") ctx.chats.set(m.id, { sub: "Stopped" }); resume(left, again);
  }

  /** The commands that ran in the background when Kural ended, and the chats that waited for Claude (review 17). */
  function resume({ held = [], back = {} }, again) {
    for (const m of ctx.chats.all()) if (m.behind) ctx.chats.set(m.id, { behind: 0 });      // nothing of the last start runs on
    for (const [id, l] of Object.entries(back)) { const x = ctx.chats.get(id) && chat(id); if (!x) continue; const mine = l.map((i) => x.item(i)).filter((i) => i?.k === "term" && (i.state === "run" || (i.state === "stopped" && !i.why))); for (const i of mine) x.put(i.id, { state: "stopped", why: again ? `Stopped: ${AGAIN}` : CLOSED }); x.gone(mine.map((i) => i.cmd), again ? "Kural had to start again" : "Kural was closed"); }
    // (A chat that says "Waits" waits, also when the file about it was lost: nothing may wait for ever, tester D12.)
    for (const id of new Set([...held, ...ctx.chats.all().filter((m) => m.cut && m.sub === "Waits").map((m) => m.id)])) { const c = ctx.chats.get(id); if (c?.status === "idle" && (c.items.some((i) => i.k === "me" && i.wait) || c.items.some((i) => i.k === "stop" && !i.over) || c.items.findLast((i) => i.k === "agents")?.state === "stopped")) E.held.add(id); } keep();
  }

  // ---------- going back
  const his = (chips = []) => chips.filter((c) => c.k !== "open");      // the page adds the open file by itself
  const at = (c, item) => { const i = c.items.findIndex((x) => x.id === item && x.k === "me"); if (i < 0) throw ctx.no("gone", "This message is not there any more."); return i; };
  /** What was changed in the project after this point without a copy of how it was before: by a chat of 1.x, or by the chat this one is a fork of. It can't go back, and he hears that. */
  const bare = (id, l) => { const n = new Set(l.flatMap((i) => (i.k === "step" && i.w ? i.w : [])).filter((f) => !path.isAbsolute(f))).size; if (n) ctx.chats.add(id, { k: "line", t: n === 1 ? "1 file that changed after this stays as it is: Kural has no older copy of it." : `${n} files that changed after this stay as they are: Kural has no older copies of them.` }); };
  /** The conversation before this message, and the files as they were then if he wants that (undoSince asks when he wrote in them since). Returns the message. */
  async function back({ id, item, files: want, force }) {
    const x = whole(id), C = ctx.areas.changes || {}; at(x.c, item); const since = async () => (await C.filesSince?.({ chat: id, item }))?.files || [];
    // a commit of a later answer that isn't pushed: he hears that it stays, and its line with Push and Undo commit stays too
    const commits = x.c.items.slice(at(x.c, item)).filter((i) => i.k === "prs" && i.list.some((r) => r.state === "committed")), before = commits.length ? `This goes back before a commit on ${commits.at(-1).branch}. The commit stays.` : "";
    const l = await since(); if ((l.length || before) && !want) throw ctx.no("ask", before || `${l.length === 1 ? "1 file" : `${l.length} files`} changed after this.`, { files: l, ...(before ? { commit: before } : {}) }); if (x.busy) await x.stop();
    const left = want === "undo" && (await since()).length ? (await C.undoSince({ chat: id, item, force }))?.left || [] : []; const me = structuredClone(x.c.items[at(x.c, item)]), rest = x.c.items.slice(at(x.c, item)); E.held.delete(id); x.reset(); x.ev({ k: "cut", id: item }); { const stay = new Set([...x.team.rows(), ...x.c.items.filter((i) => i.k === "group").flatMap((i) => i.who)].map((r) => r.chat)); x.team.where.clear(); for (const a of crew(id)) if (!stay.has(a)) await drop(a); } x.set({ cut: false, sub: "", sign: "", status: "idle" });
    for (const i of commits) ctx.chats.add(id, structuredClone(i));
    if (left.length) ctx.chats.add(id, { k: "line", t: `${left.length === 1 ? "One file" : `${left.length} files`} didn’t go back. ${[...new Set(left.map((f) => f.t))].slice(0, 2).join(" ")}` });      // what stayed is said, else he thinks everything is as it was
    bare(id, rest);
    return { x, me };
  }
  /** A copy: up to before a message of his (it goes into the new box), up to the end of an answer (its item), or all of it. What belongs to the
   *  other chat (its files, its commits) becomes one line. When files changed after that point he is asked, as with Go back to here. */
  async function fork({ id, item, files: want, force }) {
    const x = whole(id), o = x.c, i = item ? o.items.findIndex((y) => y.id === item) : -1; if (item && i < 0) throw ctx.no("gone", "This answer is not there any more.");
    const me = o.items[i]?.k === "me" ? o.items[i] : null, next = i < 0 ? -1 : me ? i : o.items.findIndex((y, j) => j > i && y.k === "me" && !y.joined && !y.wait), end = next < 0 ? o.items.length : next;
    let left = []; if (end < o.items.length) {
      const C = ctx.areas.changes || {}, after = o.items[end].id, since = async () => (await C.filesSince?.({ chat: id, item: after }))?.files || [], l = await since();
      if (l.length && !want) throw ctx.no("ask", `${l.length === 1 ? "1 file" : `${l.length} files`} changed after this.`, { files: l });
      if (l.length && want === "undo") { if (x.busy) await x.stop(); left = (await C.undoSince({ chat: id, item: after, force }))?.left || []; }
    }
    const l = structuredClone(o.items.slice(0, end)).filter((y) => !y.wait && (y.k !== "ask" || y.done) && y.k !== "stop");
    const items = l.map((x) => { const b = { id: x.id, at: x.at }; return x.k === "files" ? { ...b, k: "step", t: `Changed ${x.f.length === 1 ? "1 file" : `${x.f.length} files`}`, now: "", w: x.f.map((y) => y[0]) } : x.k === "prs" ? { ...b, k: "line", t: `Committed on ${x.branch}.` } : x.k === "agents" ? { ...x, state: x.state === "run" ? "stopped" : x.state, t0: 0, list: x.list.map((r) => ({ ...r, chat: "", now: "", t0: 0, state: LIVE.has(r.state) ? "stopped" : r.state })) } : x.k === "group" ? { ...x, state: ["run", "pause"].includes(x.state) ? "stopped" : x.state, live: null, t0: 0, told: true, cut: false, who: x.who.map((w, n) => ({ ...w, chat: `gone-${n}` })), list: x.list.map((m) => { const as = (c) => { const n = x.who.findIndex((w) => w.chat === c); return n < 0 ? c : `gone-${n}`; }; return { ...m, by: as(m.by), ...(m.to ? { to: as(m.to) } : {}) }; }) } : x.agent ? { ...x, agent: { ...x.agent, chat: "" } } : x.k === "ans" ? { ...x, live: false } : (x.k === "term" && x.state === "run") || (x.k === "ai" && (x.state === "run" || x.state === "set")) ? { ...x, state: "stopped" } : x; });
    const base = o.title.replace(/ \d+$/, ""), used = new Set(ctx.chats.all().filter((c) => !c.parent).map((c) => c.title)); let n = 2; while (used.has(`${base} ${n}`)) n++;
    const c = ctx.chats.create({ project: o.project, title: `${base} ${n}`, named: "auto", folder: o.folder, mode: o.mode, ahead: o.ahead || "", model: o.model, effort: o.effort || "", ultra: !!o.ultra, ...(o.role ? { role: o.role, acts: o.acts } : {}), items, ...(me ? { draft: { text: me.t, chips: his(me.chips) } } : {}) }); carried(ctx.data, o.id, c, (e) => ctx.chats.ev(c.id, e)); try { madeToo(ctx.data, o.id, c, (e) => ctx.chats.ev(c.id, e)); } catch (e) { ctx.log(`fork ${c.id}: ${e.message}`); } ctx.chats.add(c, { k: "line", t: `Forked from “${o.title}”.` }); if (left.length) ctx.chats.add(c, { k: "line", t: `${left.length === 1 ? "One file" : `${left.length} files`} didn’t go back. ${[...new Set(left.map((f) => f.t))].slice(0, 2).join(" ")}` }); bare(c.id, o.items.slice(end)); return { id: c.id };
  }
  /** The mode of the next new chat. */
  const usual = () => (ctx.S.prefs.mode === "auto" ? "auto" : "agent");
  function set({ id, set: s }) {   // a draft typed before one of our own (its number n is older than dn) is dropped: ours is newer
    for (const [k, v] of Object.entries(s)) if (!SET[k] || typeof v !== SET[k] || v === null) throw ctx.no("wrong", `Kural can't change ${k}.`); if (s.mode && !["agent", "plan", "auto"].includes(s.mode)) throw ctx.no("wrong", "There is no such mode."); if (s.device && !ctx.areas.devices?.get(s.device)) throw ctx.no("gone", "This computer is not there any more.");
    const x = chat(id), c = x.c; if (x.lead && Object.keys(s).some((k) => !["model", "effort", "draft", "seen"].includes(k))) throw ctx.no("agent", "An agent has the name and the mode that the chat that leads it gave it."); const was = { mode: c.mode, model: c.model, device: c.device || "" }, n = { ...s, ...("device" in s ? { read: "" } : {}) }; if ("title" in n) { n.title = n.title.trim().slice(0, 120) || c.title; if (n.title !== c.title) n.named = "his"; } if (n.draft) { if ((n.draft.n || 0) < (c.dn || 0)) delete n.draft; else n.draft = { text: String(n.draft.text || ""), ...(Array.isArray(n.draft.chips) ? { chips: n.draft.chips } : {}) }; } if (n.commit) n.commit = begun(n.commit); if (n.seen && c.sign !== "ask") n.sign = ""; if (n.model && !/^[\w.[\]:-]+$/.test(n.model)) throw ctx.no("wrong", "There is no such model."); if (n.effort && !/^[a-z]{1,12}$/.test(n.effort)) throw ctx.no("wrong", "There is no such effort.");
    const as = x.as; if ("role" in n) { const r = ctx.areas.roles.take(c, n.role); delete n.role; Object.assign(n, r, "model" in n ? { model: n.model } : {}); if ("role" in r) n.always = null; }
    if ((n.mode && n.mode !== was.mode) || ("model" in n && n.model !== was.model)) n.always = null;      // "Always in this chat" was said for this mode and this model
    if (n.mode === "plan") { if (was.mode !== "plan") n.ahead = was.mode; } else if (n.mode && n.mode !== usual()) ctx.set("prefs", { ...ctx.S.prefs, mode: n.mode });      // also when this chat was in it already: he chose it
    x.set(n); if ("model" in n && n.model !== was.model) { if (x.p && !x.p.gone && (x.p.ai || "claude") === aiOf(n.model)) x.p.model(aiOf(n.model) === "claude" ? E.account.modelFor(n.model) : n.model).then(() => x.context(null, true)); else if (aiOf(was.model) !== aiOf(n.model)) { if (x.p && !x.busy) x.free(); x.set({ context: null }); } E.gpt.draw(); if (E.held.has(id) && !x.acc.blocked()) release(); } if ((n.mode && n.mode !== was.mode) || x.as !== as) x.mode(); if ("device" in n && n.device !== was.device) x.unlink(); return {};
  }
  const handlers = {
    "claude.check": async () => { await E.account.check(); return {}; },
    "fault.act": ({ id }) => { if (!E.account.act(id) && !E.gpt.act(id)) throw ctx.no("gone", "This is over."); return {}; },
    // A new chat starts in the mode he chose last, Agent or Auto (Adithya, 29 Dec 2026). Before he ever chose Auto that is Agent. Plan is for one piece of work and isn't kept.
    "chat.new": ({ project, mode, draft, role }) => { if (!ctx.S.projects.some((p) => p.id === project)) throw ctx.no("gone", "This project is not there any more."); const as = role ? ctx.areas.roles.take({ project }, role) : {}; return { id: ctx.chats.create({ project, mode: mode || usual(), ...as, ...(draft ? { draft: { text: String(draft.text || ""), chips: Array.isArray(draft.chips) ? draft.chips : [] } } : {}) }).id }; },
    "chat.set": set,
    "chat.context": async ({ id }) => { await chat(id).context(); return {}; },
    "chat.compact": ({ id }) => { whole(id).compact(); return {}; },
    "chat.send": ({ id, text, chips, by, keep }) => { chat(id).send(text, chips || [], by, !!keep); return {}; },
    // agents who talk with each other (group.js)
    "group.say": ({ chat: id, item, text, to }) => { chat(id).team.talk.say(item, text, to || ""); return {}; },
    "group.pause": ({ chat: id, item }) => { const g = chat(id).team.talk, i = g.need(item); if (i.state === "run" && !i.work) g.pause(i); return {}; },
    "group.go": ({ chat: id, item }) => { chat(id).team.talk.go(item); return {}; },
    "group.stop": async ({ chat: id, item }) => { await chat(id).team.talk.stop(item); return {}; },
    "agents.stop": async ({ chat: id, agent }) => { const x = chat(id), y = agent && ctx.chats.get(agent); if (y?.parent === id && y.agent?.group) return handlers["chat.stop"]({ id: agent }); if (agent && !x.team.row(agent)) throw ctx.no("gone", "This agent is not there any more."); await x.team.stop(agent); return {}; },
    "agents.go": ({ chat: id }) => {
      const x = chat(id); if (!x.busy && x.acc.blocked()) throw ctx.no("blocked", ctx.S.faults.find((f) => f.id === x.acc.blocked())?.t || `${x.N} can’t be used just now.`); const last = x.c.items.findLast((i) => i.k === "agents" && x.team.list(i).some((r) => r.state === "stopped")), l = x.team.stopped().filter((r) => last && x.team.list(last).some((y) => y.chat === r.chat)); if (!l.length) throw ctx.no("none", "No agent was stopped here.");
      // its own answer was cut off with them: then all of it goes on
      if (!x.busy && x.team.stopped(true).length && x.c.items.some((i) => i.k === "stop" && !i.over)) x.goOn(); else x.team.resume(l); return {};
    },
    "chat.queue": async ({ id, item, text, chips }) => {
      const x = chat(id), i = x.item(item), read = () => ctx.no("read", "Kural has already read this."); if (!i?.wait) throw read(); const u = [...x.sent].find(([, v]) => v === item)?.[0]; if (u) { x.sent.delete(u); if ((await x.p?.takeBack(u)) !== true) { x.sent.set(u, item); throw read(); } }
      if (!x.item(item)?.wait) throw read(); if (text?.trim()) { x.put(item, { t: text.trim(), ...(chips ? { chips } : {}) }); if (x.busy) x.pass(x.item(item)); } else { x.ev({ k: "drop", id: item }); if (E.held.has(id) && !x.waiting().length && !x.c.items.some((k) => k.k === "stop" && !k.over)) { E.held.delete(id); x.set({ cut: false, sub: "" }); } } return {};
    },
    "chat.stop": async ({ id }) => { const x = chat(id); if (x.speaks && x.lead) { const g = x.lead.team.talk, i = g.need(x.c.agent.group); if (i.state === "run") g.pause(i); await x.stop(); return {}; } await (x.lead ? x.lead.team.stop(id) : x.stop()); return {}; },
    "chat.stopCmd": async ({ id, item }) => { await chat(id).stopCmd(item); return {}; },
    "chat.goOn": ({ id }) => { const x = chat(id); if (x.ai === "codex" && x.acc.blocked()) throw ctx.no("blocked", E.gpt.t()); const b = x.ai === "codex" ? "" : E.account.blocked(); if (b === "claude" || (b === "login" && !E.account.retry())) throw ctx.no("blocked", ctx.S.faults.find((f) => f.id === b).t); chat(id).goOn(); return {}; },
    "chat.answer": ({ id, item, key, words, held }) => { chat(id).answer(item, key, words, held); return {}; },
    "chat.pick": ({ id, item, answers }) => { chat(id).pick(item, answers); return {}; },
    "chat.build": ({ id, item }) => {
      const x = chat(id), i = x.item(item); if (i?.k !== "plan" || i.state !== "open") throw ctx.no("gone", "This plan is over."); if (x.busy) throw ctx.no("busy", "Kural still works. Stop it first."); if (x.acc.blocked()) throw ctx.no("blocked", ctx.S.faults.find((f) => f.id === x.acc.blocked())?.t || `${x.N} can’t be used just now.`);
      x.put(item, { state: "built" }); if (x.c.mode === "plan") { x.set({ mode: x.c.ahead || usual() }); if (x.as === "auto") x.mode(); } x.over(); x.begin(x.waiting(), { say: `The user pressed "Build it": do this plan now, step by step.\n\n${i.text}` }); return {};
    },
    "chat.backTo": async (a) => { const { x, me } = await back(a), d = x.c.draft; if (!d.text && !d.chips?.length) x.set({ draft: { text: me.t, chips: his(me.chips) }, dn: (x.c.dn || 0) + 1 }); return {}; },   // dn: the number of a draft we wrote, so the page takes it
    "chat.resend": async (a) => { const { x, me } = await back(a); x.send(a.text, a.chips || me.chips || [], ""); return {}; },
    "chat.fork": fork,
    "chat.delete": async ({ id }) => { whole(id); await drop(id); return {}; },
    // One after the other, so that a failure half way leaves whole chats. The folders go only when no chat is left in them
    "chat.clear": async ({ project }) => {
      if (!ctx.S.projects.some((p) => p.id === project)) throw ctx.no("gone", "This project is not there any more.");
      // the one he is in last: the page moves to another chat when its own goes
      const here = ctx.S.place?.chatId, list = ctx.chats.all().filter((c) => c.project === project && !(c.parent && ctx.S.chats[c.parent])).sort((a, b) => (a.id === here) - (b.id === here)); let left = 0;
      for (const { id } of list) try { await handlers["chat.delete"]({ id }); } catch (e) { left++; ctx.log(`clear ${id}: ${e.stack || e.message}`); }
      if (!left) await ctx.areas.projects.handlers["chat.folders"]({ project, folders: [] });
      ctx.fire("repo:changed", { project });      // the green and red places in Code were of these chats
      return { left };
    },
    "chat.undelete": ({ id }) => { ctx.chats.restore(id); for (const i of ctx.chats.get(id).items) if (i.k === "agents" || i.k === "group") for (const r of i.k === "group" ? i.who : i.list) if (r.chat && !ctx.S.chats[r.chat]) try { ctx.chats.restore(r.chat); } catch (e) { ctx.log(`agent ${r.chat}: ${e.message}`); } return {}; },
    "chat.find": finder(ctx),
    ...require("./pictures")(ctx, (id) => chat(id)),
  };
  return {
    /** He signs out of Claude: the chats that work stop first, and no process stays with the old login. What waits goes on after the next sign-in. */
    async signOut() { const l = [...live.values()].filter((x) => (x.p?.ai || x.ai) !== "codex"); for (const x of l) if (x.busy) await x.stop(); for (const x of l) if (x.c) x.free("You signed out of Claude"); await E.account.signOut(); },
    /** The same for ChatGPT, before ../ai signs out. */
    async leave(ai) { const l = [...live.values()].filter((x) => x.c && (x.p?.ai || x.ai) === ai); for (const x of l) if (x.busy) await x.stop(); for (const x of l) if (x.c) x.free("You signed out of ChatGPT"); },
    handlers, account: E.account, guard: E.guard, chat, busy: () => [...live.values()].filter((x) => x.busy && !x.agent).map((x) => x.id),
    async start() { E.guard.start().catch((e) => ctx.log(`guard: ${e.stack}`)); await recover(); E.account.start(); E.account.again(E.held.size > 0).catch((e) => ctx.log(`go on: ${e.stack}`)); },
    // Quitting while a chat works: the next start closes its answer (recover) and offers to go on.
    async stop() { const cmds = [...live.values()].flatMap((x) => x.cmds), pids = [...live.values()].flatMap((x) => [...x.senders].map(([pid, [at]]) => [pid, at])); for (const x of live.values()) x.team.close(); for (const x of live.values()) x.lose("Kural was closed", CLOSED); bye = true; keep(); try { keep.now(); } catch (e) { ctx.log(`left: ${e.message}`); } off = true; clearInterval(beat); E.account.stop(); E.gpt.stop(); E.guard.stop(); const l = [...live.values()].filter((x) => x.p && !x.p.gone).map((x) => x.p); for (const x of live.values()) { x.halting = true; clearTimeout(x.idle); clearTimeout(x.lost); if (x.turn) { x.mused(true); x.flush(true); } x.p = null; x.tail?.stop(); }
      // Every command ends with all it started, before Kural goes: found first, asked, and after two seconds ended for real, once more for what it started meanwhile
      const claude = l.map((p) => p.pid), find = (c, more = []) => ofCmds(c, { claude, pids: [...pids, ...more] }).catch((e) => { ctx.log(`commands: ${e.message}`); return []; }), its = await find(cmds), over = end(its), left = () => find(cmds.map(({ id }) => ({ id })), its.map((p) => [p.pid, p.at])); /* (who holds the files is asked once: on a Mac lsof needs a second for it) */ for (const p of l) p.kill(); const t0 = Date.now(); while (l.some((p) => !p.gone) && Date.now() - t0 < 2500) await new Promise((r) => setTimeout(r, 25)); await over; if (its.length) await end(await left(), 0); await killTree.over(); writeCmds((await left()).length ? cmds.map((c) => c.id) : []); if (l.every((p) => p.gone)) { files.write(pidFile, "[]"); fs.rmSync(E.tmp, { recursive: true, force: true }); } },
  };
};
