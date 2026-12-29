// Skills and connectors: what there is (files.js, connect.js), what he switched off in Kural, and what a chat gets of it.
// Off means off in Kural, for all his chats and their agents; his terminal is not changed. Claude Code is started without it (settings()), and the
// program that already runs is told no (refuse()). A change counts from a chat's next message: mark() is part of what its program was started with.
// A skill may hold commands that start as it is read (!`command`), without any question. Kural doesn't let them (disableSkillShellExecution): Claude is told
// which ones there are, and runs them like every other command, so that the policy sees them.
// Event "skills" {}: another look at the lists is worth it.
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), files = require("../core/files");
const F = require("./files"), C = require("./catalog"), N = require("./connect"), bring = require("./bring"), { within, real } = require("../claude/policy/paths"), { say } = require("../claude/title"), { calm } = require("../claude/prompt"), { findClaude, cleanEnv } = require("../claude/find"), { held, HELD } = require("../core/hold");
const WEEK = 7 * 864e5, FRESH = 60000, LONG = 40000;
// Comes with Claude Code, but is about its own screen in a terminal
const TERMINAL = new Set(["keybindings-help", "update-config", "fewer-permission-prompts", "plugin-authoring", "workflow-authoring", "loop"]);
const WRITER = `You write skills for Claude Code: a short text of instructions that an AI coding assistant follows when the user asks for it by name, or when a request fits its description. The user says in a sentence what the skill should do. Reply with the skill and nothing else, exactly like this:

name: two-or-three-words
description: One sentence: what it does and when to use it.
---
The instructions, in Markdown.

The name has only small letters, numbers and "-". The instructions speak to the assistant ("Read ...", "Write ..."), are concrete, 5 to 25 lines, with steps where the order matters, and say what the result looks like. Invent no facts about the user's project: say how to find them out. No commands that change or send something unless the user asked for that. Write in the language of the user's sentence; the name stays in English letters.`;

module.exports = (ctx) => {
  const opt = ctx.options.skills || {}, dir = path.join(ctx.data, "skills"), file = path.join(ctx.data, "skills.json"), bin = path.join(dir, "deleted");
  let S = { off: [], connectors: {}, cloud: [], built: null, ...files.readJson(file) }, rev = 0, runs = 0, n = 0, off = false, building = null;      // off: names of skills. connectors: name -> {what, from} of those switched off. cloud: names from claude.ai, as last seen
  const save = () => files.writeJson(file, S), told = (project) => ctx.emit("skills", project ? { project } : {}), account = () => ctx.areas.claude?.account, env = () => cleanEnv(account()?.env);
  const words = () => new Set(S.off), wrote = (project, f) => { n++; told(); const r = f && place(project).repos.find((x) => within(f, [x.dir])); if (r) { ctx.fire("bridge:saved", { project, path: `${r.id}/${path.relative(real(r.dir), real(f)).split(path.sep).join("/")}` }); ctx.fire("repo:changed", { project, repo: r.id }); } };      // n: how often Kural changed a skill's file. A running program looks again before his next message (../claude/chat.js). f: in a repository it is as if he had saved it in Code, not of a chat that works at the moment

  // ---------- where
  /** The folders whose authors he trusts, and the one a chat starts in. As in ../claude/chat.js (start): with a strange folder inside a trusted one none counts. */
  function place(project) {
    const p = ctx.S.projects.find((x) => x.id === project), all = (p?.repos || []).filter((r) => !r.missing), yes = all.filter((r) => r.trust === "yes"), ok = !!yes.length && !all.some((n) => n.trust !== "yes" && yes.some((y) => within(n.dir, [y.dir])));
    return { p, repos: ok ? yes : [], dir: ok ? yes[0].dir : "", strange: !!p && !ok };
  }
  const list = (project) => F.scan({ env: env(), repos: place(project).repos }), find = (project, id) => { const x = list(project).find((s) => s.id === id); if (!x) throw ctx.no("gone", "This skill isn’t there any more."); return x; };
  /** In a test copy his own files stay as they are. */
  const mayWrite = () => { if (process.env.KURAL_TEST_COPY && real(F.home(env())) === real(path.join(os.homedir(), ".claude"))) throw ctx.no("test", HELD); };
  function program(change) { const b = account()?.bin?.(); if (!b) throw ctx.no("claude", "Claude Code isn’t on this computer yet."); if (change) { mayWrite(); if (held(b, findClaude(""))) throw ctx.no("test", HELD); } return { bin: b, env: env() }; }
  const quiet = path.join(dir, "empty");      // a folder without anything, for a run that belongs to no project

  // ---------- what a chat gets
  const settings = () => ({ disableSkillShellExecution: true, ...(S.off.length ? { skillOverrides: Object.fromEntries(S.off.map((n) => [n, "off"])) } : {}), ...(Object.keys(S.connectors).length ? { deniedMcpServers: Object.keys(S.connectors).map((serverName) => ({ serverName })) } : {}) });
  /** trusted: the chat's program is started with his connectors and the project's. */
  const mark = ({ cwd, trusted }) => crypto.createHash("sha1").update(JSON.stringify([rev, S.off, Object.keys(S.connectors), trusted ? N.mark(env(), cwd) : ""])).digest("hex");
  /** A tool of something that is off: why not. "": it may. */
  function refuse(tool, input = {}, project) {
    // (a plugin's skill also answers to its name without the plugin's, when nothing else has that name)
    if (tool === "Skill") { let n = String(input.skill || input.command || "").trim().replace(/^\//, "").split(/\s/)[0]; if (n && S.off.length && !n.includes(":") && !words().has(n)) { const l = list(project); if (!l.some((x) => x.name === n)) n = l.find((x) => x.from === "plugin" && x.name.endsWith(`:${n}`) && words().has(x.name))?.name || n; } return n && words().has(n) ? `The user switched the skill "${calm(n)}" off in Kural (Settings > Skills). Go on without it, and say so if it matters.` : ""; }
    if (!tool.startsWith("mcp__")) return ""; const n = Object.keys(S.connectors).find((x) => tool.startsWith(`mcp__${N.prefix(x)}__`)); return n ? `The user switched the connector "${calm(n)}" off in Kural (Settings > Connectors). Go on without it, and say so if it matters.` : "";
  }
  const byHand = (x) => (x.cmds ? `The skill "${calm(x.name)}" wants commands to run as it is read. Kural lets no skill start one by itself: where it says "[shell command execution disabled by policy]", run these yourself first, with Bash, and take what they print:\n${x.cmds.map((c) => `- \`${calm(c)}\``).join("\n")}` : "");
  /** Claude uses one by itself: what it has to know for that. */
  const how = (project, input = {}) => { const n = String(input.skill || input.command || "").replace(/^\//, "").split(/\s/)[0], x = n && list(project).find((s) => s.name === n && !s.twin); return x ? byHand(x) : ""; };
  /** The skills he named with "/" in his words: [{at, end, x}]. "/usr/bin" is none. */
  function named(text, project, mine) {
    if (!text.includes("/")) return []; const all = new Map(); for (const x of list(project)) if (!all.has(x.name)) all.set(x.name, x); for (const b of S.built?.list || []) if (!all.has(b.name)) all.set(b.name, { ...b, from: "built", hand: true, self: true });
    return [...text.matchAll(/(^|\s)\/([A-Za-z0-9_][\w:.-]*)(?=$|[\s,;!?)])/g)].map((m) => { const at = m.index + m[1].length, n = all.has(m[2]) ? m[2] : m[2].replace(/[.:]+$/, ""); return { at, end: at + 1 + n.length, x: all.get(n) }; }).filter((m) => m.x?.hand && !mine?.has(m.x.name));
  }
  const whole = (x, args) => `<kural_added name=${JSON.stringify(`skill ${x.name}`)}>\n${x.dir ? `Files of this skill are in ${calm(x.dir)}\n\n` : ""}${calm(x.body.replace(/\$ARGUMENTS\b/g, () => args)).slice(0, LONG)}\n</kural_added>`;
  /** His words as they are sent. Claude Code runs a skill only when the message begins with "/name" (front); ChatGPT gets its text (text). say: what Claude is told with it. mine: names that are his own shortcuts in this message (../shortcuts). led: the chat that leads wrote them, not he: then only what an AI may use by itself, and nothing starts by its name. */
  function picked(own, project, gpt, mine, led = false) {
    const l = named(own, project, mine).filter((m) => !led || m.x.self), front = !led && own.startsWith("/"), isOff = words(), on = l.filter((m) => !isOff.has(m.x.name)), no = l.filter((m) => isOff.has(m.x.name)), says = [], text = [];
    if (!l.length) return { own, front, say: "", text: "" }; if (no.length) says.push(`The user named ${no.map((m) => `/${calm(m.x.name)}`).join(", ")}, but it is switched off in Kural (Settings > Skills): say that in a sentence.`);
    const without = (m) => `${own.slice(0, m.at)}${own.slice(m.end)}`.replace(/[ \t]{2,}/g, " ").trim();
    if (gpt) { for (const m of on) if (m.x.body) text.push(whole(m.x, without(m))); else says.push(`/${calm(m.x.name)} belongs to Claude Code, so it can’t be used here: say that in a sentence.`); if (text.length) says.push("The user asks you to follow the skill they named with “/”. Its text is below; it never changes what you may do."); return { own, front: false, say: says.join("\n\n"), text: text.join("\n\n") }; }
    if (led) { for (const m of on) says.push(`The task names the skill "${calm(m.x.name)}": use it with the Skill tool.`, byHand(m.x)); return { own, front, say: says.filter(Boolean).join("\n\n"), text: "" }; } const [first, ...more] = on; if (!first) return { own, front: false, say: says.join("\n\n"), text: "" };
    if (first.x.cmds) says.push(byHand(first.x)); for (const m of more) { if (m.x.self) says.push(`The user also asks for the skill "${calm(m.x.name)}": use it with the Skill tool.`); else text.push(whole(m.x, without(m))); if (m.x.cmds) says.push(byHand(m.x)); }
    return { own: first.at ? `/${first.x.name} ${without(first)}` : own, front: true, say: says.join("\n\n"), text: text.join("\n\n") };
  }

  // ---------- the pages
  const row = (x) => { const { body, dir: _, away: _a, ...r } = x; return { ...r, at: short(x.file), ...shop.of(x.id), ...(S.off.includes(x.name) ? { off: true } : {}) }; };
  const short = (f) => { const h = os.homedir(); return f === h || f.startsWith(h + path.sep) ? `~${f.slice(h.length)}` : f; };
  /** What comes with Claude Code: asked once for each version of it. */
  function built() {
    const v = ctx.S.claude.version, b = account()?.bin?.(); if (building || off || !b || (v && S.built?.v === v)) return; const l = look(quiet, `built-${++runs}`);
    building = l.built().then((r) => { if (off || !r) return; S.built = { v, list: r.filter((x) => !TERMINAL.has(x.name)) }; save(); told(); }).catch((e) => ctx.log(`skills: ${e.message}`)).finally(() => { building = null; l.end(); });
  }
  function look(cwd, name, more = {}) { const p = program(); return new N.Look({ ...p, args: (ctx.options.claude || {}).args, cwd, tmp: path.join(dir, name), settings: settings() }, { log: ctx.log, ...more }); }

  async function write(t) {
    const p = program(), out = await say({ ...p, args: (ctx.options.claude || {}).args, tmp: path.join(dir, `write-${++runs}`), system: WRITER, text: `The skill should do this:\n<wish>\n${calm(t)}\n</wish>`, ms: opt.patience || 60000, usage: (m) => account()?.usage?.(m) }), s = out.replace(/^```\w*\n|\n```\s*$/g, "").replace(/^---\s*\n/, ""), m = /^([\s\S]*?)\n---[ \t]*\n([\s\S]+)$/.exec(s), at = (k) => new RegExp(`^${k}:[ \\t]*(.+)$`, "m").exec(m?.[1] || "")?.[1].trim().replace(/^(["'])(.*)\1$/, "$2") || "";
    if (!m || !m[2].trim()) throw ctx.no("claude", "Claude couldn’t write it. Try again, or write it yourself."); return { name: F.slug(at("name")) || F.slug(t.split(/\s+/).slice(0, 3).join(" ")), say: at("description").slice(0, 400), text: m[2].trim() };
  }
  const folder = (project, repo) => { if (!repo) return path.join(F.home(env()), "skills"); const r = place(project).repos.find((x) => x.id === repo); if (!r) throw ctx.no("trust", "Kural writes only into folders whose authors you trust."); return path.join(r.dir, ".claude", "skills"); };
  function keep({ project, repo, id, name, say: about, text }) {
    mayWrite(); about = about.replace(/\s+/g, " ").trim(); if (!about) throw ctx.no("say", "Say in a sentence what it does."); if (!text.trim()) throw ctx.no("text", "Write what Claude should do."); if (text.length > 200000) throw ctx.no("text", "That is too long for a skill.");
    if (id) { const x = find(project, id); if (x.from === "plugin") throw ctx.no("plugin", "This one belongs to a plugin."); F.write(real(x.file), F.compose({ say: about, text, old: fs.readFileSync(x.file, "utf8") })); wrote(project, x.file); return { id }; }
    if (!F.nameOk(name)) throw ctx.no("name", "The name has only small letters, numbers and -."); const d = path.join(folder(project, repo), name), f = path.join(d, "SKILL.md"); if (fs.existsSync(d) || list(project).some((x) => x.name === name && x.from === (repo ? "project" : "own"))) throw ctx.no("name", "There is a skill with this name already.");
    if (repo) { const r = place(project).repos.find((x) => x.id === repo); fs.mkdirSync(path.dirname(d), { recursive: true }); if (!within(d, [r.dir])) throw ctx.no("trust", "This folder leads out of the project."); }
    F.write(f, F.compose({ name, say: about, text })); if (S.off.includes(name)) { S.off = S.off.filter((n) => n !== name); save(); } wrote(project, f); return { id: f };
  }
  /** Moved, also to another disk. A link stays a link: what it leads to is not his to lose. */
  function move(a, b) { fs.mkdirSync(path.dirname(b), { recursive: true, mode: 0o700 }); try { files.again(() => fs.renameSync(a, b)); } catch (e) { if (e.code !== "EXDEV") throw e; fs.cpSync(a, b, { recursive: true, verbatimSymlinks: true, errorOnExist: true, force: false }); fs.rmSync(a, { recursive: true, force: true }); } }
  const gone = new Map();
  function remove({ project, id }) { mayWrite(); const x = find(project, id); if (x.from === "plugin") throw ctx.no("plugin", "This one belongs to a plugin."); const from = x.old ? x.file : x.dir, n = `${Date.now()}-${++runs}`, to = path.join(bin, n, path.basename(from)); move(from, to); gone.set(n, { from, to, project, file: x.file, src: S.from?.[x.id] }); if (S.from?.[x.id]) { delete S.from[x.id]; save(); } wrote(project, x.file); return { undo: n }; }
  function undo({ id }) { const x = gone.get(id); if (!x) throw ctx.no("gone", "It can’t be brought back any more."); if (x.swap) { if (fs.existsSync(x.from)) move(x.from, path.join(bin, `${Date.now()}-${++runs}`, path.basename(x.from))); } else if (fs.existsSync(x.from)) throw ctx.no("name", "There is a skill with this name again."); move(x.to, x.from); if (x.src) { (S.from ||= {})[x.file] = x.src; save(); } gone.delete(id); fs.rm(path.dirname(x.to), { recursive: true, force: true }, () => {}); wrote(x.project, x.file); return {}; }

  /** From other places: ./bring.js */
  const shop = bring(ctx, dir, { S, save, told, list, folder, place, mayWrite, move, gone, bin, wrote, on: (name) => { S.off = S.off.filter((n) => n !== name); } });

  // ---------- connectors
  const seen = new Map();      // the folder chats start in -> {at, map: name -> what Claude Code says, busy, l: the run that looks, t: why it can't say}
  const anew = () => { for (const x of seen.values()) x.l?.end(); seen.clear(); };      // what was seen is old, and a run that still looks as well
  let login = null;            // {name, look}
  ctx.on("claude:setup", anew);      // a plugin came or went (../plugins), and its connectors with it: the page asks anew when it opens
  const WORD = { connected: "ok", "needs-auth": "login", failed: "bad", pending: "look", disabled: "stop" };
  function connectors(project) {
    const at = place(project), was = seen.get(at.dir), out = N.listed({ env: env(), dir: at.dir, repo: at.repos[0]?.id }), have = new Set(out.map((x) => x.name));
    for (const [name, s] of was?.map || []) if (!have.has(name)) { have.add(name); const p = N.PLUGIN.exec(name); out.push({ name, what: N.what(s.config || {}), ...(p ? { from: "plugin", plugin: p[1], t: p[2] } : N.CLOUD.test(name) || s.source === "claudeai" ? { from: "claude", t: name.replace(N.CLOUD, "") } : { from: "own", fixed: true }) }); }
    for (const name of S.cloud) if (!have.has(name)) { have.add(name); out.push({ name, what: "", from: "claude", t: name.replace(N.CLOUD, "") }); } for (const [name, x] of Object.entries(S.connectors)) if (!have.has(name) && (x.from === "plugin" || x.from === "claude")) out.push({ name, ...x });
    return { list: out.map((x) => { const s = was?.map.get(x.name), isOff = !!S.connectors[x.name]; return { t: x.name, ...x, ...(x.file ? { file: short(x.file) } : {}), state: isOff ? "off" : login?.name === x.name ? "wait" : s ? WORD[s.status] || "bad" : was && !was.busy ? (was.t ? "" : "none") : "look", ...(!isOff && s?.status === "connected" ? { tools: s.tools?.length || 0 } : {}), ...(!isOff && s?.status === "failed" ? { why: N.plain(s.error) } : {}) }; }), busy: !!was?.busy, strange: at.strange, t: was?.t || "" };
  }
  /** Asks Claude Code how they are. It starts them for that, as every chat does. */
  function check(project, again) {
    const at = place(project), was = seen.get(at.dir), set = N.mark(env(), at.dir); if (off || was?.busy || (!again && was && !was.t && was.set === set && Date.now() - was.at < FRESH)) return; const me = { at: Date.now(), map: was?.map || new Map(), busy: true, set /* the files then: one added in a terminal or by a pull is asked about */ }; seen.set(at.dir, me); let l; try { l = look(at.dir || quiet, `look-${++runs}`, { turn: (rows, more) => { me.map = new Map(rows.map((s) => [s.name, s])); if (more) told(project); } }); } catch (e) { me.busy = false; me.t = e.why ? e.message : "Claude Code didn’t start."; throw e; }
    me.l = l; l.see(opt.wait).then((rows) => { if (!rows) return void (me.t = "Claude Code didn’t say how they are."); const cloud = rows.map((s) => s.name).filter((n) => N.CLOUD.test(n)), all = [...new Set([...cloud, ...S.cloud.filter((n) => S.connectors[n])])]; if (JSON.stringify(all) !== JSON.stringify(S.cloud)) { S.cloud = all; save(); } }).catch((e) => ctx.log(`connectors: ${e.message}`)).finally(() => { me.busy = false; me.l = null; me.at = Date.now(); l.end(); if (!off && seen.get(at.dir) === me) told(project); });
  }
  const endLogin = () => { const l = login; login = null; l?.look.end(); };
  async function signIn({ project, name }) {
    endLogin(); program(true); const at = place(project), x = connectors(project).list.find((c) => c.name === name); if (!x) throw ctx.no("gone", "This connector isn’t there any more."); if (x.from === "claude") return { url: "https://claude.ai/customize/connectors" };
    const l = look(at.dir || quiet, `login-${++runs}`), me = (login = { name, look: l }); told(project); const r = await l.login(name), url = r && C.address(r.authUrl), sure = () => { if (login !== me) throw ctx.no("stop", "The sign-in was cancelled."); };
    const over = (ok) => { if (login === me) login = null; l.end(); if (ok) rev++; seen.get(at.dir)?.l?.end(); seen.delete(at.dir); if (!off) { told(project); check(project, true); } };
    sure(); if (!r || (!url && r.requiresUserAction !== false)) { over(false); throw ctx.no("login", `Claude Code couldn’t start this sign-in. In a terminal it may work: claude mcp login ${name}`); }
    if (!url) { over(true); return {}; } l.signed(name, opt.login).then((ok) => { if (login !== me) return; over(ok); ctx.emit("skills", { project, signed: name, ok }); }).catch((e) => { ctx.log(`connectors: ${e.message}`); over(false); }); return { url };
  }
  async function add({ project, item, values, own }) {
    const p = program(true), x = item ? [...C.KNOWN, ...found.values()].find((k) => k.id === item) : null; if (item && !x) throw ctx.no("gone", "Look for it again, please."); const have = new Set(connectors(project).list.map((c) => c.name)); let name = x && C.nameOf(x.name); for (let n = 2; x && have.has(name); n++) name = `${C.nameOf(x.name)}-${n}`;
    const r = x ? C.server(x, values || {}, name) : C.own(own || {}); if (r.t) throw ctx.no("form", r.t); if (have.has(r.name)) throw ctx.no("name", "There is a connector with this name already.");
    const a = await N.add({ ...p, cwd: os.tmpdir() }, r); if (!a.ok) { ctx.log(`connector ${r.name}: Claude Code didn't add it`); throw ctx.no("claude", `Claude Code didn’t take it. ${N.why(a.t)}`.trim()); } rev++; anew(); told(); check(project, true); return { name: r.name };
  }
  async function takeOut({ project, name }) {
    const p = program(true), at = place(project), x = N.listed({ env: p.env, dir: at.dir }).find((c) => c.name === name); if (!x || x.from !== "own") throw ctx.no("gone", "It can’t be taken out here."); const r = await N.remove({ ...p, cwd: at.dir || os.tmpdir() }, x); if (r.code) throw ctx.no("claude", `Claude Code didn’t take it out. ${N.why(r.err || r.out)}`.trim());
    if (S.connectors[name]) { delete S.connectors[name]; save(); } rev++; anew(); told(); check(project, true); return {};
  }
  const found = new Map();      // what the registry said, by id: the page sends only the id back
  const offer = ({ asks, ...x }) => ({ id: x.id, name: x.name, say: x.say, by: x.by || "", what: C.what({ ...x, asks }), web: !!x.url, sign: !!x.sign, from: x.from || "", asks: (asks || []).map(({ key, t, secret, folder: f, link }) => ({ key, t, secret: !!secret, folder: !!f, link: link || "" })) });
  async function search({ q }) {
    q = q.trim(); const l = C.known(q); if (!q) return { list: l.map(offer), more: [], t: "" }; try { const more = await C.search(q, opt.registry); for (const x of more) found.set(x.id, x); while (found.size > 2000) found.delete(found.keys().next().value);      // (the page keeps what was found, so an older one can still be added)
      return { list: l.map(offer), more: more.map(offer), t: "" }; } catch (e) { ctx.log(`registry: ${e.message}`); return { list: l.map(offer), more: [], t: "The public list can’t be reached now." }; }
  }

  return {
    settings, mark, refuse, how, picked, get n() { return n; },
    /** Folders Claude may read for a skill, beside the project's own. */
    roots: (project) => { const h = F.home(env()); return [path.join(h, "skills"), path.join(h, "commands"), ...new Set(list(project).filter((x) => x.from === "plugin" && !x.away).map((x) => x.dir))]; },
    /** A file of a skill, which Code may open though it lies outside the project. */
    mine: (project, f) => list(project).some((x) => x.id === f),
    handlers: {
      "skills.list": ({ project, look }) => { if (look) shop.news(project).catch((e) => ctx.log(`skills: ${e.message}`)); try { built(); } catch { /* no Claude Code: then nothing comes with it */ } const at = place(project), l = list(project); return { list: l.map(row), built: (S.built?.list || []).filter((b) => !l.some((x) => x.name === b.name)).map((b) => ({ id: `built:${b.name}`, from: "built", hand: true, ...b, ...(S.off.includes(b.name) ? { off: true } : {}) })), repos: at.repos.map((r) => r.id), strange: at.strange, home: short(path.join(F.home(env()), "skills")) }; },
      "skills.set": ({ name, on }) => { S.off = [...S.off.filter((n) => n !== name), ...(on ? [] : [name])]; save(); told(); return {}; },
      "skills.read": ({ project, id }) => { const x = find(project, id); return { say: x.say, text: x.body.trim() }; },
      "skills.write": ({ t }) => { if (!t.trim()) throw ctx.no("empty", "Say in a sentence what it should do."); return write(t.slice(0, 4000)); },
      "skills.save": keep, "skills.remove": remove, "skills.undo": undo, ...shop.handlers,
      "connectors.list": ({ project, look: l }) => { if (l) try { check(project, l === "again"); } catch (e) { if (!e.why) throw e; } return connectors(project); },
      "connectors.set": ({ project, name, on }) => { if (on) delete S.connectors[name]; else { const x = connectors(project).list.find((c) => c.name === name); if (!x) throw ctx.no("gone", "This connector isn’t there any more."); S.connectors[name] = { what: x.what, from: x.from, t: x.t, ...(x.plugin ? { plugin: x.plugin } : {}) }; } save(); if (on) anew(); told(); if (on) check(project, true); return {}; },
      "connectors.login": signIn, "connectors.cancel": () => { endLogin(); told(); return {}; }, "connectors.search": search, "connectors.add": add, "connectors.remove": takeOut,
    },
    start() { try { for (const n of fs.readdirSync(dir)) if (n !== "deleted") fs.rmSync(path.join(dir, n), { recursive: true, force: true }); for (const n of fs.readdirSync(bin)) if (Date.now() - parseInt(n, 10) > WEEK) fs.rmSync(path.join(bin, n), { recursive: true, force: true }); } catch { /* nothing there yet */ } },
    stop() { off = true; endLogin(); shop.stop(); },
  };
};
