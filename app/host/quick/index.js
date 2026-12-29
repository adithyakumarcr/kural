// Short questions from a project's Code to the user's own `claude`: Ctrl+K (change these lines, or a question about them)
// and Tab completion. No tools, --safe-mode, its own empty folder: it sees only what the message holds. Everything on this
// computer could reach the bridge's socket, so: only a known project, only its own files, never a secret one, and only so
// many a minute. The projects area hands the bridge's "ai.*" messages here.
const fs = require("fs"), path = require("path");
const TX = require("./text"), about = require("./about");
const { Pool, given } = require("./pool"), P = require("./prompts"), Q = require("./question"), { unwrap } = require("./code-reply"), C = require("./commit"), F = require("./find"), G = require("../changes/git"), T = require("./tab"), FIM = require("./fim"), LN = require("./line");
const { secretLine } = require("../../protocol/secrets.mjs"), { findClaude, askShell } = require("../claude/find"), { kindOf } = require("../claude/account");

const MAX = { text: 60000, before: 12000, after: 6000, words: 8000 };
const PER_MINUTE = { tab: 90, line: 30, edit: 20, commit: 10, find: 20 };
const WORDS = { missing: "This needs Claude Code, which isn’t installed.", login: "Sign in to Claude first.", offline: "Claude can’t be reached. Is the internet there?", busy: "Claude is too busy just now. Try again.", slow: "Claude took too long. Try again.", stopped: "Claude stopped. Try again.", claude: "Claude can’t answer just now." };
/** Why there is no answer, as a sentence. The last words of Claude Code often name the reason (no internet, signed out, too busy). */
const why = (r) => WORDS[r.error === "claude" ? kindOf(r.raw) : r.error] || WORDS.claude;

module.exports = (ctx) => {
  const dir = path.join(ctx.data, "quick"), cwd = path.join(dir, "empty"), pools = new Map(), open = new Map(), used = { tab: [], line: [], edit: [], commit: [], find: [] };
  // the same program and environment as the chat's (claude/account.js); without that area (a test) they are found the same way
  const opt = ctx.options.claude || {}, bin = () => ctx.areas.claude?.account?.bin() || findClaude(opt.bin);
  /** Why Claude can't be asked now, in the words of the line in his chats. "": it can. */
  const barred = () => { const a = ctx.areas.claude?.account, b = a?.blocked?.(), f = b && ctx.S.faults?.find((x) => x.id === b); return !b ? "" : b === "claude" && !a.bin() ? WORDS.missing : b === "offline" ? WORDS.offline : f && f.tone !== "grey" ? f.t : b === "login" ? WORDS.login : "Claude can’t be used just now."; };
  const tabs = T(ctx);

  function pool(kind, model, system) {
    const key = `${kind} ${model}`;
    if (!pools.has(key)) {
      fs.mkdirSync(cwd, { recursive: true, mode: 0o700 });
      const o = { bin, cwd, model, tmp: path.join(dir, "tmp", `${kind}-${model.replace(/[^\w.-]/g, "_")}`), log: ctx.log, event: (m) => ctx.areas.claude?.account?.usage?.(m) };
      const none = { ...opt.env, MAX_THINKING_TOKENS: "0" };    // thinking takes a suggestion from half a second to several
      pools.set(key, new Pool(kind === "tab" ? { ...o, system: P.TAB_SYSTEM, env: none, size: 2, restartAfter: 40, timeoutMs: 10000, idleMs: 15 * 60000, earlyStop: "</insert>" }
        : kind === "line" ? { ...o, system: LN.SYSTEM, env: none, restartAfter: 40, timeoutMs: 12000, idleMs: 10 * 60000, earlyStop: "</cmd>" }
        : kind === "voice" ? { ...o, system, env: none, restartAfter: 60, timeoutMs: 6000 }
        // the one who talks with him (voice/talker.js): two, so that a sentence he took back never holds up the next. Without thinking its first word comes after 0.6 s, with it after 2
        : kind === "talk" ? { ...o, system, effort: "low", env: { ...none, CLAUDE_CODE_DISABLE_THINKING: "1" }, size: 2, restartAfter: 40, timeoutMs: 25000 }
        : kind === "question" ? { ...o, system: Q.SYSTEM_PROMPT, env: none, timeoutMs: 60000 }
        : { ...o, env: opt.env, system: P.EDIT_SYSTEM, timeoutMs: 120000 }));
    }
    return pools.get(key);
  }
  /** The model of the project's last chat when it is Claude's, else Sonnet. */
  function chatModel(project) {
    const p = ctx.areas.projects.get(project), m = String(ctx.S.chats[p?.lastChat]?.model || "");
    return /^(claude-[\w.\[\]-]+|opus|sonnet|haiku)$/.test(m) ? m : "sonnet";
  }
  /** To ask once more doesn't help. */
  const OUTSIDE = "That file is outside the project.", SECRET = "Kural doesn’t send this file.", CONTEXT = "This folder is for context only: Kural doesn’t change it.", never = new Set([OUTSIDE, SECRET, CONTEXT]);
  /** Why this may not be asked, or "". */
  function refuse(kind, project, a, here) {
    const projects = ctx.areas.projects, p = projects.get(project);
    if (!p) return "This project isn’t there any more.";
    try { projects.abs(project, a.path); } catch { return OUTSIDE; }
    if (projects.secret(project, a.path)) return SECRET;
    if (kind === "tab" && ctx.S.prefs.tab === false) return "Tab completion is off.";
    if (kind === "edit" && !a.say && p.repos.find((r) => r.id === a.path.split("/")[0])?.access === "context") return CONTEXT;
    if (here) return "";      // nothing leaves this computer, and it costs nothing
    const no = barred(); if (no) return no;
    const now = Date.now(), l = used[kind]; while (l.length && now - l[0] > 60000) l.shift();
    if (l.length >= PER_MINUTE[kind]) return "Too many questions in a minute. Wait a moment.";
    l.push(now); return "";
  }

  async function run(kind, project, a) {
    const here = kind === "tab" && (await tabs.engine()) === "local";
    const no = refuse(kind, project, a, here); if (no) return { ok: false, t: no, ...(never.has(no) ? { never: true } : {}) };
    const key = `${project} ${a.a}`, stop = new AbortController(); open.get(key)?.abort(); open.set(key, stop);
    const head = (s, n) => String(s).slice(0, n), tail = (s, n) => String(s).slice(-n);
    try {
      let r, v;
      const began = Date.now();
      if (here) {
        const t = tabs.state(); if (t.local !== "ready") return { ok: true, v: { text: "", by: "local" } };
        r = await tabs.local.complete(t.model, seen(project, a), stop.signal);
        if (r.cancelled) return stop.signal.aborted ? null : { ok: false, t: "Another question came first." };
        if (r.error) { tabs.failed(r.error); return { ok: false, t: "The model on this computer didn’t answer." }; }
        ctx.log(`quick tab: ${Date.now() - began} ms on this computer`);
        return { ok: true, v: { text: r.text, by: "local" } };
      }
      if (kind === "tab") {
        const after = head(a.after, 1000);
        const before = tail(a.before, 3000), { note, doc } = FIM.spot(a.path, before, after);
        r = await pool("tab", "haiku").ask(P.tabPrompt(a.path, before, after, note || !!doc), stop.signal);
        if (r.text !== undefined) { v = { text: P.trimOverlap(FIM.words(P.extractInsert(r.text), { path: a.path, before, after }), after) }; tabs.took(Date.now() - began); }
      } else if (a.text.length > MAX.text) return { ok: false, t: "That is too much at once. Select fewer lines." };
      else if (a.say) {
        r = await pool("question", "haiku").ask(Q.buildPrompt({ file: a.path, region: a.text, before: tail(a.before, MAX.before), after: head(a.after, MAX.after), selected: !!a.text.trim(), question: tail(a.words, MAX.words) }), stop.signal, { retry: given });
        if (r.text !== undefined) { const t = Q.tidy(r.text); if (!t) return { ok: false, t: "No answer came back. Try again." }; v = { t }; }
      } else {
        r = await pool("edit", chatModel(project)).ask(P.editPrompt(a.path, a.text, tail(a.before, MAX.before), head(a.after, MAX.after), tail(a.words, MAX.words)), stop.signal, { retry: given });
        if (r.text !== undefined) { const code = unwrap(r.text); if (code == null) return { ok: false, t: "The answer wasn’t in the expected form. Try again." }; v = { text: P.trimEcho(code, a.text, a.before, a.after) }; }
      }
      if (v) return { ok: true, v };
      if (r.cancelled) return null;
      ctx.log(`quick ${kind}: no answer (${r.error})`);
      if (r.error === "missing") askShell().catch(() => {});    // found for the next time
      return { ok: false, t: why(r) };
    } finally { if (open.get(key) === stop) open.delete(key); }
  }

  /** What the model on this computer gets to see: what the bridge sends, without any secret file. */
  function seen(project, a) {
    const projects = ctx.areas.projects, may = (p) => { try { projects.abs(project, p); return !projects.secret(project, p); } catch { return false; } };
    const others = (a.others || []).filter((x) => typeof x?.path === "string" && typeof x.text === "string" && may(x.path)).slice(0, 4).map((x) => ({ path: x.path, text: x.text.slice(0, 700) }));
    return { project: projects.get(project)?.name || "", path: a.path, top: String(a.top || "").slice(0, 800), before: a.before.slice(-3600), after: a.after.slice(0, 600), others, calm: !!a.calm };
  }
  /** A code file is in front of him: the model is loaded and has read its beginning before the first key. */
  async function warm(project, a) {
    if ((await tabs.engine()) !== "local" || tabs.state().local !== "ready" || refuse("tab", project, a, true)) return;
    await tabs.local.warm(tabs.state().model, seen(project, a));
  }
  async function answer(kind, project, a) {
    let r; try { r = await run(kind, project, a); } catch (e) { ctx.log(`quick: ${e.stack}`); r = { ok: false, t: WORDS.claude }; }
    if (r) ctx.areas.projects.bridge.send(project, "answer", { a: a.a, ...r });
  }
  /** Is this folder the top of one of the project's repositories (also one inside a folder, or around it)? */
  async function repository(project, root) {
    const real = (d) => { try { return fs.realpathSync.native(d); } catch { return ""; } }, at = real(root); if (!at) return "";
    for (const r of ctx.areas.projects.get(project)?.repos || []) {
      const d = real(r.dir); if (!d) continue;
      if (at === d || at.startsWith(d + path.sep) || real((await G.where(d))?.top || "") === at) return at;
    }
    return "";
  }
  /** The terminal of Code: one line, never run. Nothing of a line that may hold a password is looked at. */
  async function line(project, a) {
    const key = `${project} ${a.a}`, stop = new AbortController(), p = ctx.areas.projects.get(project); open.get(key)?.abort(); open.set(key, stop);
    let r = { ok: true, v: { text: "" } };
    try {
      const off = !p || ctx.S.prefs.tab === false || ctx.S.prefs.tabTerm === false || a.line.length > 400 || !a.line.trim() || secretLine(a.line) || LN.AWAY.test(`${a.line} `), here = !off && (await tabs.engine()) === "local";
      a = { ...a, cwd: a.cwd.slice(0, 1000), shell: String(a.shell || "").slice(0, 40), last: (a.last || []).filter((l) => typeof l === "string" && l.length < 300 && !secretLine(l)).slice(-8) };
      const now = Date.now(), l = used.line; while (l.length && now - l[0] > 60000) l.shift();
      if (off) r = { ok: false, t: "Not for this line.", never: true };
      else if (here ? tabs.state().local === "ready" : !barred() && l.length < PER_MINUTE.line) {
        const seen = LN.git(a) ? await around(p, a) : {}; let x;
        if (here) { x = await tabs.local.line(tabs.state().model, LN.local(a, seen), stop.signal); if (x.error) tabs.failed(x.error); }
        else if (!stop.signal.aborted) { l.push(now); x = await pool("line", "haiku").ask(LN.claude(a, seen), stop.signal); }
        if (x?.cancelled) r = { ok: false, t: "Another question came first." };
        else if (x?.text !== undefined) r.v.text = LN.tidy(x.text, a, here ? "local" : "claude", seen); else r = { ok: false, t: "No answer." };
        ctx.log(`quick line: ${Date.now() - now} ms, ${here ? "this computer" : "Claude"}`);
      }
    } catch (e) { ctx.log(`quick line: ${e.stack}`); r = { ok: false, t: "No answer." }; }
    finally { if (open.get(key) === stop) open.delete(key); }
    if (!stop.signal.aborted) ctx.areas.projects.bridge.send(project, "answer", { a: a.a, ...r });
  }
  /** What Git says where the terminal is, only in a folder of the project that he trusts. Files that may hold a password go by their name only (commit.js). */
  const states = new Map();
  async function around(p, a) {
    const real = (d) => { try { return fs.realpathSync.native(d); } catch { return ""; } }, at = real(a.cwd), repo = at && p.repos.find((r) => { const d = r.trust === "yes" && real(r.dir); return d && (at === d || at.startsWith(d + path.sep)); });
    if (!repo) return {};
    const commit = LN.commits(a), key = `${at} ${commit}`, old = states.get(key); if (old && Date.now() - old.t < 4000) return old.v;
    const top = (await G.where(at))?.top; if (!top) return {};
    const [state, remotes, last, changes] = await Promise.all([G.maybe(at, ["status", "--short", "--branch"]), G.maybe(at, ["remote"]), commit ? G.maybe(at, ["log", "-6", "--no-merges", "--format=%s"]) : "", commit ? C.changes(top) : ""]);
    const v = { state: `git status:\n${state.split("\n").slice(0, 20).join("\n")}${remotes ? `\nremotes: ${remotes.split("\n").join(", ")}` : ""}`.slice(0, 1500), last: last.split("\n").filter(Boolean).map((x) => x.slice(0, 120)), changes };
    states.set(key, { t: Date.now(), v }); if (states.size > 20) states.delete(states.keys().next().value); return v;
  }
  /** The sparkle in Source Control. */
  async function commit(project, a) {
    const key = `${project} ${a.a}`, stop = new AbortController(); open.get(key)?.abort(); open.set(key, stop);
    let r;
    try {
      const root = await repository(project, a.root), now = Date.now(), l = used.commit; while (l.length && now - l[0] > 60000) l.shift();
      const no = !root ? "This repository isn’t part of the project." : barred() ? barred() : l.length >= PER_MINUTE.commit ? "Too many questions in a minute. Wait a moment." : !bin() ? WORDS.missing : "";
      if (no) r = { ok: false, t: no };
      else {
        l.push(now);
        const go = opt.commit || C.haiku({ bin: bin(), env: opt.env, args: opt.args, tmp: path.join(ctx.data, "claude-tmp"), usage: ctx.areas.claude?.account?.usage, signal: stop.signal });
        const m = await C.message(root, { not: a.not, go });
        r = m.text ? { ok: true, v: { text: m.text } } : { ok: false, t: m.t };
      }
    } catch (e) { ctx.log(`commit message: ${e.stack}`); r = { ok: false, t: WORDS[e.why] || "Kural couldn’t read the changes." }; }
    finally { if (open.get(key) === stop) open.delete(key); }
    if (!stop.signal.aborted) ctx.areas.projects.bridge.send(project, "answer", { a: a.a, ...r });
  }
  /** One question about the project (Ask in Search, and the search box). more: the answer as it grows. -> {t} or {bad: a sentence}, null when stopped */
  async function question({ project, words, talk, more, stop, about, byId }) {
    try {
      const repos = (ctx.areas.projects.get(project)?.repos || []).filter((x) => !x.missing && fs.existsSync(x.dir)), now = Date.now(), l = used.find; while (l.length && now - l[0] > 60000) l.shift();
      words = String(words).trim().slice(0, MAX.words); talk = (talk || []).filter((x) => typeof x?.q === "string" && typeof x?.a === "string");
      const no = !repos.length && !about ? "This project has no folder Kural can read." : !words ? "Ask something." : barred() ? barred() : l.length >= PER_MINUTE.find ? "Too many questions in a minute. Wait a moment." : !bin() ? WORDS.missing : "";
      if (no) return { bad: no };
      l.push(now);
      // without a folder a question about Kural itself can still be answered, from an empty one
      if (!repos.length) fs.mkdirSync(cwd, { recursive: true, mode: 0o700 });
      const x = await F.find({ bin: bin(), env: opt.env, args: opt.args, tmp: path.join(ctx.data, "claude-tmp", `find-${project || "none"}-${now}`), about, repos: repos.length ? repos.map((y) => ({ name: y.name || y.id, ...(byId ? { id: y.id } : {}), dir: y.dir, trusted: y.trust === "yes" })) : [{ name: "(no folder is open)", dir: cwd, trusted: true }], words, talk, more, signal: stop.signal, usage: ctx.areas.claude?.account?.usage, log: ctx.log });
      if (x.t) return { t: x.t };
      if (x.error === "stopped") return null;
      ctx.log(`ask: ${x.error} ${String(x.raw || "").slice(-600)}`); return { bad: why(x) };
    } catch (e) { ctx.log(`ask: ${e.stack}`); return { bad: WORDS.claude }; }
  }
  /** Ask in Search. */
  async function find(project, a) {
    const key = `${project} ${a.a}`, stop = new AbortController(), send = (name, args) => ctx.areas.projects.bridge.send(project, name, { a: a.a, ...args });
    open.get(key)?.abort(); open.set(key, stop);
    const r = await question({ project, words: a.words, talk: a.talk, more: (m) => send("found", m), stop });
    if (open.get(key) === stop) open.delete(key);
    if (r && !stop.signal.aborted) send("answer", r.bad ? { ok: false, t: r.bad } : { ok: true, v: { t: r.t } });
  }
  // ---------- the search box of the page: one search and one question at a time, a new one ends the one before
  let textStop = null, askStop = null;
  const handlers = {
    "search.text"({ project, q, n }) {
      textStop?.abort(); const stop = (textStop = new AbortController());
      const repos = (ctx.areas.projects.get(project)?.repos || []).filter((x) => !x.missing && fs.existsSync(x.dir)).map((x) => ({ id: x.id, dir: x.dir }));
      TX.search({ rg: opt.rg, repos, q, signal: stop.signal, more: (hits) => ctx.emit("search.hits", { n, hits }) })
        .catch((e) => ctx.log(`search: ${e.message}`)).then(() => { if (!stop.signal.aborted) ctx.emit("search.hits", { n, hits: [], done: true }); });
      return {};
    },
    "search.ask"({ project, n, words, talk }) {
      askStop?.abort(); const stop = (askStop = new AbortController());
      question({ project, words, talk, stop, about: about(), byId: true, more: (m) => !stop.signal.aborted && ctx.emit("search.answer", { n, ...m }) })
        .then((r) => { if (r && !stop.signal.aborted) ctx.emit("search.answer", { n, done: true, ...(r.bad ? { bad: r.bad } : { t: r.t }) }); });
      return {};
    },
    "search.stop"() { textStop?.abort(); askStop?.abort(); return {}; },
  };
  return {
    find, commit, warm, line,
    handlers: { ...handlers, "tab.do": async ({ what, model }) => { await tabs.do(what, model); return {}; } },
    tabDo: (what) => tabs.do(what),
    tabLook: () => tabs.look().catch((e) => ctx.log(`tab: ${e.message}`)),
    edit: (project, a) => answer("edit", project, a),
    tab: (project, a) => answer("tab", project, a),
    cancel(project, a) { open.get(`${project} ${a}`)?.abort(); },
    /** Its Code went away: nobody waits for these. */
    /** What he said is no command Kural knows: one line of JSON, or "" (voice/choose.js). */
    async choose(prompt, system, signal) { if (ctx.areas.claude?.account?.blocked?.()) return ""; const r = await pool("voice", "haiku", system).ask(prompt, signal); return r.text || ""; },
    ready(system, talk) { pool("voice", "haiku", system).warm(); if (talk) pool("talk", "haiku", talk).warm(); },
    /** One turn of a spoken conversation. o: {signal, more(text) as it is written, thinks()}. -> {text} | {error: missing|claude|login|limit|offline|busy|slow|stopped, t: a sentence} | {cancelled} */
    async talk(prompt, system, o) {
      // Claude Code tries ten times, for minutes; they wait in silence. Not even a line to it: offline, twice is enough
      const retry = (m) => (m.error_status == null ? m.attempt > 1 && "offline" : m.attempt > 3 && "busy");
      const a = ctx.areas.claude?.account, no = !bin() ? "missing" : a?.blocked?.(); if (no) return { error: no };
      const r = await pool("talk", "haiku", system).ask(prompt, o.signal, { ...o, retry }); if (r.error !== "claude" && r.error !== "login") return r;
      const f = a?.failed?.(r.raw || r.error); ctx.log(`voice: no answer (${r.error}) ${String(r.raw || "").slice(0, 200)}`); return { error: a?.blocked?.() || (r.error === "login" ? "login" : "stopped"), ...(f?.why === "error" && !a?.blocked?.() ? { t: f.t } : {}) };
    },
    drop(project) { for (const [k, c] of open) if (k.startsWith(`${project} `)) c.abort(); },
    stop() { tabs.stop(); textStop?.abort(); askStop?.abort(); for (const c of open.values()) c.abort(); for (const p of pools.values()) p.stop(); pools.clear(); },
  };
};
module.exports.why = why;
