// The second barrier in front of other computers and of main (README rules 1 and 3, testers D1 and D2). Reading a command as text can always
// miss something, so the programs themselves have a gate: every Claude that Kural starts gets <data>/guard/bin as the first folder of its PATH,
// with a small script for ssh, scp, nc, curl, git … Each asks Kural (guard-ask.js, a socket only this user can open) before the real program
// runs. It runs when it reaches nobody (git's own transport, localhost, --version), or with the grant of a command that he said yes to
// on its card. Else it ends with 126 and says why. A script, make, npm, an alias, a function, git bisect: all start the program, so all stop here.
//
// Behind it stands the last barrier, at the connection itself (barrier.c, barrier.js): it stops a program that opens one by itself, however it was
// started. His own terminals have neither.
const fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), crypto = require("crypto"), files = require("../core/files"), { settled } = require("../core/path");
const { library, works, makeBarrier } = require("./barrier"), { starting, remote, hosts, BOX, BOXTO, BOXES, GUARDED: NAMES } = require("./policy/far"), { changesMain } = require("./policy/main"), { unix } = require("./policy/paths"), { gitExe } = require("./find"), { MOVES, execPath, harmless } = require("./guard-git"), { gitChanges } = require("./policy/plan"), makeGrant = require("./grants").grant, WIN = process.platform === "win32", GIT = ["git", "gh", "glab"];
const q = (t) => `'${String(t).replace(/'/g, "'\\''")}'`, sh = unix;

module.exports = (ctx, { repos = () => [], plans = () => false, autos = () => false, stopped = () => {}, ran = () => {}, reach = async () => false, claude = () => 0, whose = () => "", lib: from = path.join(__dirname, "barrier.so"), test = false, PATH: given = "", temp = [os.tmpdir(), "/tmp"] } = {}) => {
  const dir = path.join(ctx.data, "guard"), bin = path.join(dir, "bin"), core = path.join(dir, "git"), envFile = path.join(dir, "env.sh"), grants = new Map(), open = new Set(); const barrier = makeBarrier(ctx, { repos }); let lib = "", libTmp = "", server = null, sock = "", tmp = "", ready = null, over = false, theGit = { quick: [], exec: "", git: "" };
  const PATH = () => given || process.env.PATH || "";        // (read each time: the PATH of his terminal comes a moment after the start, ../core/path.js)
  const search = () => [...new Set([...PATH().split(path.delimiter), "/usr/local/bin", "/usr/bin", "/bin", "/usr/sbin", "/opt/homebrew/bin", path.join(os.homedir(), ".local/bin"), ...ros()])].filter((d) => d && path.resolve(d) !== bin);
  const ros = () => { try { return fs.readdirSync("/opt/ros").map((n) => path.join("/opt/ros", n, "bin")); } catch { return []; } };
  // Git's quick ones go on without asking, and its helpers for http when git itself starts them (5D3: a clone was stopped). Its own folder of programs only for the git it belongs to.
  const fast = () => { const l = theGit.quick.join("|"); return { git: `case "$1" in ${l}|--version|--exec-path|--help) go=1 ;; branch) [ $# -eq 1 ] || { [ $# -eq 2 ] && [ "$2" = --show-current ]; } && go=1 ;; remote-http|remote-https|remote-ftp|remote-ftps) if [ -r "/proc/$PPID/comm" ]; then read -r by < "/proc/$PPID/comm"; else by=$(ps -o comm= -p "$PPID"); fi; [ "\${by##*/}" = git ] && go=1 ;; -C) case "$3" in ${l}) go=1 ;; esac ;; esac`, gh: 'case "$1 $2" in "pr merge"|"pr -"*|-*|api*|alias*) ;; *) go=1 ;; esac', glab: 'case "$1 $2" in "mr merge"|"mr accept"|"mr -"*|-*|api*|alias*) ;; *) go=1 ;; esac' }; };
  // Every git he has (the system's and Homebrew's, one of conda) gets a folder of its own (guard-git.js), by the program itself: {path as PATH writes it -> {exec, git}}.
  const gits = new Map(), folders = new Map(), more = new Set(); let first = "";        // more: folders with a git that a command of his brought (conda activate)
  function gitAt(f) {
    if (WIN) return null; let r; try { r = fs.realpathSync(f); if (!fs.statSync(r).isFile()) return null; fs.accessSync(r, fs.constants.X_OK); } catch { return null; } if (folders.has(r)) { gits.set(f, folders.get(r)); return folders.get(r); } first ||= r; const at = r === first ? core : `${core}-${crypto.createHash("sha256").update(r).digest("hex").slice(0, 12)}`; let x = null;
    try { x = execPath(at, r === first ? f : r, { q }); } catch (e) { ctx.log(`guard: git ${e.stack}`); } if (!x?.exec) return null; folders.set(r, x); gits.set(f, x); return x;
  }
  /** One that a command brought: its folder needs the script now. (ensure() writes them when it knows all: before that each would be written twice for every command, and a hook of another chat finds none meanwhile) */
  const met = (f) => { const x = gitAt(f); if (x) keep(path.join(x.exec, "git"), script("git")); return x; };
  const known = () => [...folders.values()].map((x) => [[...gits].filter(([, y]) => y.exec === x.exec).map(([f]) => q(f)).join("|"), x.exec]).filter(([l]) => l);
  const run = () => (gits.size ? [`  case "$1" in`, ...known().map(([l, exec]) => `    ${l}) GIT_EXEC_PATH=${q(exec)}; export GIT_EXEC_PATH ;;`), `    *) case "$GIT_EXEC_PATH" in ${q(core)}*) unset GIT_EXEC_PATH ;; esac ;;`, "  esac"] : []);
  const script = (n, f = fast()[n]) => ["#!/bin/sh", `# Kural keeps this in front of ${n}, for the commands of its chats only. It asks Kural first, and then runs the real one.`,
    "run() {", ...(n === "git" ? run() : []), '  exec "$@"', "}",
    ...(f ? ["go=", f, 'if [ -n "$go" ]; then', `  was=$IFS; IFS=:`, "  for d in $PATH; do", `    case "$d" in ${q(sh(bin))}|${q(sh(core))}*) continue ;; esac`, ...(n === "git" && gits.size ? [`    if [ -f "$d/git" ] && [ -x "$d/git" ]; then case "$d/git" in ${known().map(([l]) => l).join("|")}) ;; *) break ;; esac; fi`] : []), `    if [ -f "$d/${n}" ] && [ -x "$d/${n}" ]; then IFS=$was; run "$d/${n}" "$@"; fi`, "  done", "  IFS=$was", "fi"] : []),
    // (what he sets for his own Node is not for this one: with --openssl-legacy-provider it would end at once)
    `real=$(unset NODE_OPTIONS NODE_V8_COVERAGE NODE_DEBUG NODE_REPL_EXTERNAL_MODULE; ELECTRON_RUN_AS_NODE=1 ${[process.execPath, path.join(__dirname, "guard-ask.js"), sock, sh(bin), sh(core)].map((x) => q(WIN && x === sock ? x : sh(x))).join(" ")} ${n} "$@" </dev/null) || exit $?`, ...(n === "git" ? ['case "$real" in *"|"*) GIT_EXEC_PATH=${real%%"|"*}; export GIT_EXEC_PATH; exec "${real#*"|"}" "$@" ;; esac'] : []), 'run "$real" "$@"', ""].join("\n");
  const keep = (f, t) => { let was = ""; try { was = fs.lstatSync(f).isFile() && (WIN || fs.statSync(f).mode & 0o100) ? fs.readFileSync(f, "utf8") : ""; } catch { /* new */ } if (was !== t) { if (!was) fs.rmSync(f, { recursive: true, force: true }); files.write(f, t); fs.chmodSync(f, 0o700); } };
  /** (Somebody cleaned the folder for temporary files, or it was never built: then the reader is strict again.) */
  function load() { try { ({ lib, tmp: libTmp } = library(from, dir)); } catch (e) { ctx.log(`barrier: ${e.message}`); lib = ""; } if (!lib) ctx.log("barrier: not there, Kural asks for every program whose machine it can't read"); }
  /** What is in a folder of PATH: read again when the folder says that it changed. (With a hundred agents each start read /usr/bin again.) One that changed a moment ago can change again under the same time, so that answer isn't kept. */
  const inside = new Map(), names = (d) => { const at = fs.statSync(d, { bigint: true }), sig = `${at.dev}:${at.ino}:${at.mtimeNs}:${at.ctimeNs}`, had = inside.get(d); if (had?.sig === sig) return had.l; const l = fs.readdirSync(d); if (Date.now() - Number(at.ctimeMs) > 2000) inside.set(d, { sig, l }); else inside.delete(d); if (inside.size > 200) inside.clear(); return l; };
  /** The scripts are there, and as Kural wrote them. Only for programs this computer has, or "command -v nc" would lie. */
  function ensure() {
    barrier.meet(); if (lib && !fs.existsSync(lib)) load();
    fs.mkdirSync(bin, { recursive: true, mode: 0o700 }); const has = new Map(); for (const d of search()) { try { for (const n of names(d)) if (!has.has(n)) has.set(n, path.join(d, n)); } catch { /* no such folder */ } } const file = (n) => has.get(WIN ? `${n}.exe` : n), here = new Set(NAMES.filter(file));
    for (const n of fs.readdirSync(bin)) if (!here.has(n)) fs.rmSync(path.join(bin, n), { recursive: true, force: true }); first = ""; gits.clear(); folders.clear(); const l = [...search(), ...more].map((d) => `${d}/git`); for (const f of l) gitAt(f); theGit = gits.get(l.find((f) => gits.has(f))) || execPath(core, "", { q });
    for (const n of here) keep(path.join(bin, n), script(n)); for (const x of folders.values()) keep(path.join(x.exec, "git"), script("git"));
    // Claude Code reads his shell's profile first, which may put other folders in front. It runs this file after the profile, before every command (seen with 2.1.326).
    const his = process.env.CLAUDE_ENV_FILE, e = `${his ? `. ${q(sh(his))}\n` : ""}case "$PATH" in ${q(sh(bin))}:*) ;; *) export PATH=${q(sh(bin))}:"$PATH" ;; esac\n${lib ? `case ":$LD_PRELOAD:" in *:${lib}:*) ;; *) export LD_PRELOAD=${lib}\${LD_PRELOAD:+:$LD_PRELOAD} ;; esac\n` : ""}`; let was = ""; try { was = fs.readFileSync(envFile, "utf8"); } catch { /* new */ } if (was !== e) files.write(envFile, e);
  }
  /** What a Claude of this chat gets in its environment. */
  const env = (chat, base = {}) => ({ PATH: [bin, base.PATH || PATH()].join(path.delimiter), CLAUDE_ENV_FILE: envFile, KURAL_GUARD: chat, ...(lib ? { LD_PRELOAD: [lib, base.LD_PRELOAD || process.env.LD_PRELOAD].filter(Boolean).join(":"), KURAL_BARRIER: sock, KURAL_BARRIER_BIN: bin, KURAL_BARRIER_UP: String(process.pid), KURAL_BARRIER_TEST: test ? "1" : "", ASAN_OPTIONS: [base.ASAN_OPTIONS || process.env.ASAN_OPTIONS, "verify_asan_link_order=0"].filter(Boolean).join(":") } : {}) });
  /** For one command he said yes to: what of it may run (grants.js). It ends with the command. */
  function grant(chat, o) { const id = crypto.randomBytes(16).toString("hex"); let g; try { g = makeGrant(o); } catch (e) { ctx.log(`guard: ${e.stack}`); g = { use: () => false }; } grants.set(id, { chat, main: !!o.main, ...g }); return id; }
  const drop = (id) => grants.delete(id), forget = (chat) => { for (const [id, g] of grants) if (g.chat === chat) grants.delete(id); };

  /** null: it may run. Else why not. env: a few settings of the one who calls. */
  function judge({ prog, args = [], cwd = "/", chat = "", grant: id = "", gitDir = "", env = {} }) {
    const g = grants.get(id), call = { prog, args: args.map(String), cwd }, words = (l) => [prog, ...l].map((t) => ({ t: String(t).slice(0, 8000), raw: false, subs: [], at: [] })), may = (k, w = words(args)) => !!g && g.chat === chat && g.use(call, k, w);
    if (!GIT.includes(prog)) {
      const set = /^(docker|docker-compose|podman)$/.test(prog) ? [["-H", env.DOCKER_HOST || env.CONTAINER_HOST], ["--context", env.DOCKER_CONTEXT]].flatMap(([o, v]) => (v ? [o, v] : [])) : /^(kubectl|oc)$/.test(prog) && env.KUBECONFIG && !args.some((t) => /^--kubeconfig/.test(t)) ? ["--kubeconfig", env.KUBECONFIG] : /^(psql|pg_\w+)$/.test(prog) && env.PGHOST && !args.some((t) => /^(-h|--host)/.test(t)) ? ["-h", env.PGHOST] : [];
      const w = words([...set, ...args]), free = autos(chat), why = starting(prog, w, free, { at: cwd, local: env.ROS_LOCALHOST_ONLY === "1" || /^(LOCALHOST|OFF)$/i.test(env.ROS_AUTOMATIC_DISCOVERY_RANGE || "") }) || (free && BOXES.test(prog) ? remote([prog, ...call.args].map(q).join(" "), cwd, { sure: true }) : ""); if (!why) return null; const to = hosts(prog, w); if (!may("far", w)) return { far: why, to }; ran(chat, { prog, to, grant: id }); return null;
    }
    // (the chat is on Plan: a script commits no more than the AI itself may)
    if (prog === "git" && plans(chat)) { const plan = gitChanges(call.args, cwd, repos(), gitDir); if (plan) return { plan }; }
    if (autos(chat)) return null;      // (Auto asks nothing about main; what goes to a machine was looked at above)
    let why = "", ours = ""; if (prog !== "git") why = changesMain([prog, ...args.slice(0, 40)].map((t) => q(String(t).slice(0, 8000))).join(" "), cwd) || (args[0] === "pr" || args[0] === "mr" ? "" : args.some((t) => /\/merges?\b|\/git\/refs|mergePullRequest|updateRef/.test(t)) ? "It may change the main branch on the server." : "");
    else { let n = 0; const l = call.args.map((t) => t.slice(0, 8000)).filter((t) => (n += t.length + 3) < 1e5 || /(^|[:/+])(main|master|trunk)$/.test(t)); const more = Array.from({ length: Math.min(+env.GIT_CONFIG_COUNT || 0, 40) }, (_, i) => ["-c", `${env[`GIT_CONFIG_KEY_${i}`]}=${env[`GIT_CONFIG_VALUE_${i}`]}`]).flat(); why = changesMain([prog, ...more, ...(gitDir ? [`--git-dir=${gitDir}`] : []), ...l].map(q).join(" "), cwd); if (why) ours = harmless({ args: call.args, cwd, gitDir, env }, { git: theGit.git || gitExe(), mine: repos(), temp }); }
    return why && !ours && !may("main") ? { main: why } : null;
  }
  const say = (prog, v) => v.plan ? `Kural stopped ${prog}. ${v.plan}` : `Kural stopped ${prog}. ${v.far || v.main} ${v.far ? "A person must confirm that first" : "The user must say yes to that first"}, on a card that shows the command: run it directly, as a command of its own, not from a script or a function. Or run the same command once more: then Kural asks for all of it.`;
  /** A container that needs no word from here: the barrier asks in a moment, when docker itself starts, and there it can wait for his answer; or Claude Code
   *  starts one of his own servers in it. */
  const ours = (r) => (lib && String(r.env?.LD_PRELOAD || "").split(/[ :]/).includes(lib)) || (!barrier.idOf(r) && barrier.line(r.pid).some((p) => p.pid === claude(r.chat)));
  /** A program stands before a connection to a machine (barrier.c) and waits: "1" or "0". It ends, or its command: nobody needs the answer any more. */
  async function asked(c, r) {
    const gone = new AbortController(); c.on("close", () => gone.abort()); let ok = false; try {
      if (typeof r.what !== "string" || typeof r.chat !== "string") return void c.end("0"); r.what = Buffer.from(r.what, "latin1").toString("utf8"); r.argv = Array.isArray(r.argv) ? r.argv.map((t) => Buffer.from(String(t), "latin1").toString("utf8")) : []; let near = null;
      const sure = !!autos(r.chat); if (sure && r.net === "engine") return void c.end("1");      // (Auto: the containers of this computer are free)
      if (r.net === "exec") { near = barrier.blind(r, bin, sure); if (!near) return void c.end("1"); } const why = await barrier.free(r, claude(r.chat)); if (why) ctx.log(`barrier: ${r.what}${r.port ? `:${r.port}` : ""} goes on (${why})`); ok = !!why || (await reach(r.chat, { ...r, near }, gone.signal)) === true;
    } catch (e) { ctx.log(`barrier: ${e.stack}`); } if (!c.destroyed) c.end(ok ? "1" : "0");
  }
  function start() {
    return (ready ||= (async () => {
      fs.mkdirSync(dir, { recursive: true, mode: 0o700 }); fs.chmodSync(dir, 0o700); sock = WIN ? `\\\\.\\pipe\\kural-${crypto.randomBytes(12).toString("hex")}` : path.join(dir, "s"); if (!WIN && Buffer.byteLength(sock) > 100) { tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kural-")); sock = path.join(tmp, "s"); } if (!WIN) fs.rmSync(sock, { force: true });
      server = net.createServer((c) => {
        open.add(c); let b = ""; c.setEncoding("utf8"); c.on("close", () => open.delete(c)); c.on("error", () => {}); c.on("data", (d) => {
          b += d; if (b.length > 4 << 20) return c.destroy(); const i = b.indexOf("\n"); if (i < 0) return; let a = { why: "Kural could not read this." };
          try { const r = JSON.parse(b.slice(0, i)); if (r.net || r.grant) { const l = barrier.line(r.pid); r.chat = whose(barrier.own(l), l) || r.chat; } /* (an agent that calls itself another chat) */ if (r.net) return void asked(c, r); let v = NAMES.includes(r.prog) && Array.isArray(r.args) ? judge(r) : { far: "" }; if ((v?.far === BOX || v?.far === BOXTO) && ours(r)) v = null; let exec = ""; if (!v && r.prog === "git" && !WIN && typeof r.at === "string") { exec = (gits.get(r.at) || met(r.at))?.exec || ""; if (exec) more.add(path.dirname(r.at)); else if (gits.size && r.args.some((t) => MOVES.includes(t)) && !grants.get(r.grant)?.main && !autos(r.chat)) v = { main: `Kural doesn’t know this Git (${r.at}), so it can’t see what its hooks do.` }; } a = v ? { why: say(r.prog, v) } : { ok: true, exec }; if (v) { ctx.log(`guard: ${r.prog} stopped (${v.far || v.main || "Plan"})`); if (!v.plan) stopped(r.chat, { ...v, prog: r.prog, grant: r.grant }); } } catch (e) { ctx.log(`guard: ${e.stack}`); } c.end(`${JSON.stringify(a)}\n`); });
      });
      await settled(); if (over) return;        // (Kural closed while his shell was still answering)
      await new Promise((ok, no) => { server.once("error", no); server.listen(sock, ok); }); if (!WIN) fs.chmodSync(sock, 0o600); load(); ensure();
    })().catch((e) => { ready = null; server?.close(); throw e; }));      // (the disk was full: the next chat tries it again)
  }
  function stop() { over = true; for (const c of open) c.destroy(); server?.close(); if (sock && !WIN) fs.rmSync(sock, { force: true }); for (const d of [tmp, libTmp]) if (d) fs.rmSync(d, { recursive: true, force: true }); grants.clear(); }
  return { start, stop, ensure, env, grant, drop, forget, judge, dir, bin, barrier, get lib() { return lib; } };
};
