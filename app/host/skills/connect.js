// Connectors (MCP servers) as Claude Code has them: his own in its file, a project's in .mcp.json, those of plugins, and those of his account on
// claude.ai. What is set up is read from the files. How it really is, only Claude Code can say: a short run of it without any question to a model
// (mcp_status), which also does a sign-in (mcp_authenticate: Kural opens the page, Claude Code gets the answer and keeps it; Kural never sees it).
const fs = require("fs"), path = require("path"), { Claude } = require("../claude/process"), kids = require("../claude/kids"), F = require("./files"), C = require("./catalog");
const WAIT = 20000, LOGIN = 5 * 60000, PLUGIN = /^plugin:([^:]+):(.+)$/, CLOUD = /^claude\.ai /;
/** The name in front of its tools: mcp__<this>__tool */
const prefix = (n) => String(n).replace(/[^A-Za-z0-9_-]/g, "_");
/** What looks like a key is never shown, whatever the option in front of it is called. */
const veil = (l) => l.map((w, i) => { const kv = /^(--?[\w-]*(?:key|token|secret|pass|auth)[\w-]*=|[A-Z_]*(?:KEY|TOKEN|SECRET|PASS|AUTH)[A-Z_]*=|Bearer )(.+)$/i.exec(w); if (kv) return `${kv[1]}…`; if (i && /^--?[\w-]*(key|token|secret|pass(word)?|auth)$/i.test(l[i - 1])) return "…"; return /^(?=.*\d)(?=.*[A-Za-z])[\w+/=.-]{24,}$/.test(w) && !/[\\/].*[\\/]/.test(w) && !w.includes("@") ? "…" : w; });
const site = (u) => { try { const x = new URL(u); return `${x.origin}${x.pathname === "/" ? "" : x.pathname}${x.search ? "?…" : ""}`; } catch { return ""; } };
const what = (s = {}) => (s.url ? site(s.url) : s.command ? C.show(veil([s.command, ...(Array.isArray(s.args) ? s.args.map(String) : [])])).slice(0, 300) : "");
const objects = (o) => Object.entries(o && typeof o === "object" ? o : {}).filter(([, v]) => v && typeof v === "object");
/** What went wrong, in one line, without keys. */
const why = (t) => { const l = String(t || "").replace(/\u001b\[[\d;]*m/g, "").split("\n").map((x) => x.trim()).find(Boolean) || ""; return veil(l.split(" ")).join(" ").slice(0, 240); };

/** From the files. dir: the folder a chat of this project starts in, when he trusts it ("": none). */
function listed({ env, dir, repo }) {
  const c = F.json(F.config(env)), out = [], add = (l, more) => { for (const [name, s] of objects(l)) { const twin = out.find((o) => o.name === name); if (twin) Object.assign(twin, { from: more.from, what: what(s), ...more }); else out.push({ name, what: what(s), ...more }); } };      // (one name twice: the nearer one is used, as in Claude Code)
  add(c.mcpServers, { from: "own", scope: "user" }); if (dir) { add(F.json(path.join(dir, ".mcp.json")).mcpServers, { from: "project", scope: "project", repo, file: path.join(dir, ".mcp.json") }); add(F.forDir(c.projects, dir)?.mcpServers, { from: "own", scope: "local" }); } return out;
}
const stamps = new Map();
/** What a chat's connectors are made of: when it changes, a running program has the old ones. The big file is read again only when it changed. */
function mark(env, dir) {
  return [F.config(env), ...(dir ? [path.join(dir, ".mcp.json")] : [])].map((f, i) => { let at = ""; try { const s = fs.statSync(f); at = `${s.mtimeMs} ${s.size}`; } catch { return ""; } const k = `${f} ${dir}`, was = stamps.get(k); if (was?.at === at) return was.v; const j = F.json(f), v = JSON.stringify(i ? j.mcpServers : [j.mcpServers, dir ? F.forDir(j.projects, dir)?.mcpServers : 0]) || ""; stamps.set(k, { at, v }); return v; }).join("\n");
}

/** One run of Claude Code that only says how things are. o: {bin, env, args, cwd, tmp, settings}; turn(rows): whenever something is known. */
class Look {
  constructor(o, { log, turn }) {
    this.o = o; this.turn = turn; this.over = false; this.done = new Promise((r) => (this.ended = r)); fs.mkdirSync(o.cwd, { recursive: true });
    this.p = new Claude({ ...o, trusted: true, persist: false, tools: [], settings: { ...o.settings, disableAllHooks: true } }, { log, pre: async () => ({ decision: "deny", reason: "Kural only looks." }), permission: async () => ({ allow: false }), exit: () => this.end() }); this.p.start();
  }
  get gone() { return this.over || this.p.gone; }
  async rows() { const r = await this.p.ask({ subtype: "mcp_status" }, 8000); return r ? (r.mcpServers || []).filter((s) => s?.name && s.name !== "kural") : null; }
  /** The names of what comes with Claude Code itself. */
  async built() { const info = await this.p.ready, r = info && await this.p.ask({ subtype: "reload_skills" }, 8000); return r ? (r.skills || []).filter((s) => s?.name && !s.source && !s.name.includes(":")).map((s) => ({ name: s.name, say: String(s.description || "").slice(0, 400), hint: String(s.argumentHint || "").slice(0, 80) })) : null; }
  /** Until every one has said how it is. */
  async see(ms = WAIT) { const end = Date.now() + ms; if (!(await this.p.ready)) return null; for (;;) { const l = await this.rows(); if (!l) return null; const wait = l.some((s) => s.status === "pending"); this.turn?.(l, wait && Date.now() < end); if (!wait || Date.now() > end || this.gone) return l; await new Promise((r) => setTimeout(r, 400)); } }
  async login(name) { if (!(await this.p.ready)) return null; for (let i = 0; i < 25 && (await this.rows() || []).some((s) => s.name === name && s.status === "pending"); i++) await new Promise((r) => setTimeout(r, 400)); return this.p.ask({ subtype: "mcp_authenticate", serverName: name }, 30000); }
  /** true: he is signed in. */
  async signed(name, ms = LOGIN) { for (const end = Date.now() + ms; Date.now() < end && !this.gone; ) { const x = (await this.rows() || []).find((s) => s.name === name); if (x?.status === "connected") return true; if (x?.status === "failed") return false; await new Promise((r) => setTimeout(r, 700)); } return false; }
  end() { if (this.over) return; this.over = true; this.p.kill(); this.ended(); if (this.o.tmp) fs.rm(this.o.tmp, { recursive: true, force: true }, () => {}); }
}

/** claude mcp add-json. What holds a key goes through its input: everybody on this computer can read a command line. */
const add = ({ bin, env, cwd }, { name, server, secret }) => new Promise((done) => {
  const json = JSON.stringify(server), p = kids.spawn(bin, ["mcp", "add-json", "-s", "user", name, secret ? "-" : json], { cwd, env, stdio: ["pipe", "pipe", "pipe"] }), t = setTimeout(() => kids.end(p), 30000); let out = "";
  for (const s of [p.stdout, p.stderr]) s.setEncoding("utf8").on("data", (d) => (out = (out + d).slice(-4000))); p.stdin.on("error", () => {}); p.stdin.end(secret ? json : ""); const end = (code) => { clearTimeout(t); done({ ok: code === 0, t: out }); }; p.on("error", () => end(1)); p.on("close", end);
});
const remove = ({ bin, env, cwd }, { name, scope }) => kids.run(bin, ["mcp", "remove", "-s", scope, name], { cwd, env, ms: 30000 });
/** Why a connector doesn't work, in plain words first, what Claude Code said after it. */
const PLAIN = [[/ENOTFOUND|EAI_AGAIN|getaddrinfo|ENETUNREACH/i, "Its address can’t be found. Is there internet?"], [/ECONNREFUSED|ECONNRESET|EHOSTUNREACH|fetch failed|HTTP 5\d\d|status code 5\d\d/i, "It doesn’t answer."], [/timed? ?out|ETIMEDOUT/i, "It didn’t answer in time."], [/ENOENT|not recognized as|command not found/i, "Its program isn’t on this computer."], [/\b(401|403)\b|unauthori[sz]ed|forbidden/i, "It didn’t take the key or the sign-in."], [/Connection closed|exited|code -?\d+/i, "Its program ended by itself."]];
const plain = (t) => { const w = why(t), p = PLAIN.find(([re]) => re.test(w))?.[1]; return p ? `${p} (${w})` : w; };
module.exports = { Look, listed, mark, add, remove, what, why, plain, prefix, PLUGIN, CLOUD };
