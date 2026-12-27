// Finds and starts the user's own programs of the other AIs (codex, agy). Kural never reads, copies or stores their logins.
const fs = require("fs"), os = require("os"), path = require("path"), { spawn, execFile } = require("child_process");
const { cleanEnv, WIN } = require("../claude/find"), { killTree } = require("../claude/killtree");
const there = (f) => { try { return fs.statSync(f).isFile(); } catch { return false; } }, ANSI = /\x1b\[[0-9;?]*[ -\/]*[@-~]|\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b[()][\w]|\x1b[=>78DEHM]/g;
const strip = (t) => String(t || "").replace(ANSI, ""), oneLine = (t) => strip(t).split(/[\r\n]+/).map((l) => l.trim()).filter(Boolean).pop() || "";
const older = (a, b) => { const x = String(a).split(".").map(Number), y = String(b).split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };

/** What went wrong with another AI. kind: login | limit (until: when it is free, or 0) | stop | other. t: a sentence for him. */
class Trouble extends Error { constructor(kind, t, o = {}) { super(t); this.kind = kind; this.t = t; Object.assign(this, o); } }

/** npm puts a .cmd beside these there, which can't be started as a program: the script it stands for. */
const NPM = { codex: ["@openai", "codex", "bin", "codex.js"] };
const shell = {};                                              // where his terminal finds it (nvm and others change PATH there)
/** Absolute path of the program, or "". The usual places first: an app started from a menu doesn't have the terminal's PATH. */
function find(name, chosen = "") {
  if (chosen) return there(chosen) ? chosen : ""; const h = os.homedir(), exe = WIN ? `${name}.exe` : name, l = (process.env.PATH || "").split(path.delimiter).filter(Boolean);
  l.push(...(WIN ? [path.join(process.env.LOCALAPPDATA || h, name, "bin"), path.join(process.env.LOCALAPPDATA || h, "Programs", name), path.join(h, ".local", "bin")] : [path.join(h, ".local/bin"), "/opt/homebrew/bin", "/usr/local/bin", "/usr/bin", path.join(h, ".npm-global/bin"), path.join(h, ".volta/bin"), path.join(h, ".bun/bin")]));
  const npm = WIN && NPM[name] ? [...l, path.join(process.env.APPDATA || h, "npm")].map((d) => path.join(d, "node_modules", ...NPM[name])) : [];
  return [...l.map((d) => path.join(d, exe)), ...npm].find(there) || (shell[name] && there(shell[name]) ? shell[name] : "");
}
/** Asks his login shell, in the background: nobody waits for a shell. */
const askShell = (name) => WIN ? Promise.resolve() : new Promise((done) => { const p = execFile(process.env.SHELL || "/bin/bash", ["-ilc", `command -v ${name}`], { cwd: os.tmpdir(), timeout: 8000, encoding: "utf8" }, (e, out) => { const l = String(out || "").trim().split("\n").pop() || ""; shell[name] = path.isAbsolute(l) ? l : ""; done(); }); p.stdin?.end(); });

/** What the program gets to know: his terminal's variables, but nothing of Kural and nothing of Claude. */
function envOf(more = {}) { const env = cleanEnv(); for (const k of Object.keys(env)) if (/^(CLAUDE|ANTHROPIC|ANTIGRAVITY_(AGENT|CONVERSATION_ID)$)/.test(k)) delete env[k]; return { ...env, AGY_CLI_DISABLE_AUTO_UPDATE: "1", ...more }; }
/** codex from npm is a script for Node: Kural's own Node runs it, his may not be in PATH. */
const how = (bin, args) => (/\.[cm]?js$/.test(there(bin) ? fs.realpathSync(bin) : bin) ? [process.execPath, [fs.realpathSync(bin), ...args], { ELECTRON_RUN_AS_NODE: "1" }] : [bin, args, {}]);
const start = (bin, args, { env, cwd = os.tmpdir(), stdin = "pipe" } = {}) => { const [c, a, e] = how(bin, args); return spawn(c, a, { cwd, env: { ...env, ...e }, detached: !WIN, windowsHide: true, stdio: [stdin, "pipe", "pipe"] }); };
/** Runs it to its end: {code, out, err}. */
const run = (bin, args, { env, cwd, ms = 20000 } = {}) => new Promise((done) => { const p = start(bin, args, { env, cwd, stdin: "ignore" }); let out = "", err = ""; const t = setTimeout(() => killTree(p), ms); p.stdout.on("data", (d) => (out = (out + d).slice(-(1 << 20)))); p.stderr.on("data", (d) => (err = (err + d).slice(-65536))); p.on("error", (e) => { clearTimeout(t); done({ code: 1, out, err: e.message }); }); p.on("close", (code) => { clearTimeout(t); done({ code: code ?? 1, out, err }); }); });
module.exports = { find, askShell, envOf, start, run, killTree, strip, oneLine, older, there, Trouble, WIN };
