// A host with real temporary repositories, and an engine that only says what it does: edit() and command() of a chat.
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync, spawnSync } = require("child_process"), { createHost } = require("../../host");
process.env.GIT_CONFIG_GLOBAL = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kural-home-")), "gitconfig"); process.env.GIT_CONFIG_NOSYSTEM = "1"; fs.writeFileSync(process.env.GIT_CONFIG_GLOBAL, "[user]\n\tname = Mira\n\temail = mira@example.com\n[init]\n\tdefaultBranch = main\n");
const WIN = process.platform === "win32", tmp = () => fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "kural-c-"))), T = (...l) => l.map((x) => x + "\n").join("");
const git = (dir, ...a) => execFileSync("git", ["-C", dir, ...a], { stdio: "pipe" }).toString().replace(/\n$/, ""), put = (dir, f, t) => { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), t); };
function repo(dir, files) { fs.mkdirSync(dir, { recursive: true }); git(dir, "init", "-q"); for (const [f, t] of Object.entries(files)) put(dir, f, t); git(dir, "add", "-A"); git(dir, "commit", "-qm", "feat: first"); return dir; }
/** files: {repo: {path: text}} */
async function start(repos, { options, data = tmp(), top = tmp(), log, trust = true } = {}) {
  const made = Object.entries(repos).map(([n, f]) => (fs.existsSync(path.join(top, n)) ? path.join(top, n) : repo(path.join(top, n), f))), logs = [], h = await createHost({ data, areas: ["projects", "changes"], options, log: (t) => { logs.push(t); if (log || process.env.LOG) console.log(t); } }), H = h.handlers;
  let pid = h.ctx.S.projects[0]?.id; if (!pid) pid = (await H["project.add"]({ folders: made, name: "Cell" })).id; if (trust) await H["project.trust"]({ id: pid, yes: true }); h.ctx.save.now(); await h.ctx.areas.changes.recover(); await h.ctx.areas.changes.rested(); h.ctx.areas.projects.bridge.connected = () => true; /* as if an editor of it were open */ const C = h.ctx.areas.changes, of = (f) => path.join(top, f), read = (f) => { try { return fs.readFileSync(of(f), "utf8"); } catch { return null; } }; let turn = 0;
  return {
    h, H, C, data, top, pid, logs, read, dir: (r) => path.join(top, r), abs: of, S: h.ctx.S,
    chat: (title = "New chat", said) => { const c = h.ctx.chats.create({ project: pid, title }); h.ctx.chats.add(c, { k: "me", t: said || title }); return c.id; },
    write: (f, t) => put(top, f, t), put: (f, from, to) => put(top, f, read(f).replace(from, to)),
    /** a tool of a chat changes files: {path: text | null | (old) => text} */
    async edit(chat, files, t = `t${++turn}`) { const paths = Object.keys(files).map(of); await C.before({ chat, turn: t, paths, tool: "Edit" }); for (const [f, x] of Object.entries(files)) { const v = typeof x === "function" ? x(read(f)) : x; v === null ? fs.unlinkSync(of(f)) : put(top, f, v); } await C.after({ chat, turn: t, paths, tool: "Edit" }); return t; },
    async command(chat, f, t = `t${++turn}`, command = "node x.js") { const k = await C.bashBefore({ chat, turn: t, cwd: top, command }); await f(); await C.bashAfter(k); return t; },
    /** the editor says that he saved, made, deleted or renamed this */
    said: (f) => h.ctx.fire("bridge:saved", { project: pid, path: f }),
    /** the answer is over: its "files" item, as the engine adds it */
    async end(chat, t) { const { files } = await C.turnEnd({ chat, turn: t }); return { files, item: files.length ? h.ctx.chats.add(chat, { k: "files", f: files, turn: t }) : "" }; },
    of: async (id) => (await H["changes.of"]({ id })), undo: (id, o = {}) => H["changes.undo"]({ id, ...o }), item: (id, i) => h.ctx.chats.get(id).items.find((x) => x.id === i), close: () => h.close(),
  };
}
const why = (p) => p.then(() => { throw new Error("it went through"); }, (e) => { if (!e.why) throw e; return { why: e.why, t: e.message, ...e.more }; });
/** For a script of sh: a path in it, and how it is started as a program (Windows starts none by itself). */
const posix = (p) => p.split(path.sep).join("/"), script = (f) => (WIN ? ["sh", posix(f)] : f);
/** Moves a folder. Windows lets nobody rename one in which Kural watches a repository: there it is copied and deleted. */
const move = (a, b) => { if (process.platform !== "win32") return fs.renameSync(a, b); fs.cpSync(a, b, { recursive: true }); fs.rmSync(a, { recursive: true, maxRetries: 9 }); };
module.exports = { move, WIN, posix, script, start, git, tmp, T, put, repo, why, spawnSync, fs, path };
