// The app of a project that can run beside the chat (the preview). Started only by the user's click, in the repository's
// folder, in its own process group, and stopped with the host. Kural binds nothing to another address than this computer.
const fs = require("fs"), path = require("path"), net = require("net"), { spawn, spawnSync, execFile } = require("child_process");
const files = require("../core/files"), { hisPath } = require("../core/path"), { serveFolder } = require("./static");

const LINES = 200, WIN = process.platform === "win32";
const strip = (s) => s.replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\)|\x1b\[[0-9;?]*[ -/]*[@-~]|\x1b./g, "").replace(/\r(?!\n)/g, "\n").replace(/\r/g, "");
const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\]|0\.0\.0\.0|\[::\])$/;
/** The address a server prints, as one the preview may open, or "". */
function addressIn(line) {
  const m = line.match(/\bhttps?:\/\/(?:localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1?\])(?::\d+)?(?:\/[^\s"'<>)\]]*)?/i);
  if (m) return m[0].replace(/\/\/(0\.0\.0\.0|\[::\])/, "//localhost").replace(/[.,;]+$/, "");
  return "";
}
/** A Mac listens on these two itself. */
const airplay = (port, platform = process.platform) => (platform === "darwin" && [5000, 7000].includes(+port) ? " On a Mac this is often AirPlay Receiver: System Settings, General, AirDrop & Handoff." : "");
/** (Vite and Next say which one is in use before they take another) */
const portIn = (line) => +(!/\b(in use|already used|taken|occupied)\b/i.test(line) && line.match(/(?:\bport\b|listening|running (?:on|at)|serving|\bon)\D{0,12}?\b([1-9]\d{3,4})\b/i)?.[1] || 0);
/** The port a server could not have because another program holds it, 0 when that is not what happened. */
function takenPort(out) {
  const t = out.join("\n"), why = /EADDRINUSE|address already in use/i; if (!why.test(t)) return 0;
  return +(t.match(/(?:EADDRINUSE|address already in use)[^\n]*?:(\d{2,5})\b/i)?.[1] || t.match(/\bport:?\s*(\d{2,5})\b/i)?.[1] || -1);
}
/** cmd.exe has no code of its own for a command that isn't there: 1 or 9009, and it says so in the words of his Windows. */
const unknown = (code, out, win = WIN) => win && (code === 9009 || (code === 1 && out.length > 1 && /^'[^']+' is not recognized as an internal or external command/.test(out[1])));
/** "" or the address as the preview may use it: only this computer. */
function localUrl(u) {
  try { const x = new URL(/^\d+$/.test(u) ? `http://localhost:${u}` : /^https?:\/\//i.test(u) ? u : `http://${u}`); return /^https?:$/.test(x.protocol) && LOCAL.test(x.hostname) && !x.username ? x.href : ""; } catch { return ""; }
}
const open1 = (host, port) => new Promise((done) => { const s = net.connect({ host, port }); const end = (v) => { s.destroy(); done(v); }; s.setTimeout(500, () => end(false)); s.once("connect", () => end(true)); s.once("error", () => end(false)); });
const listening = async (port) => (await open1("127.0.0.1", port)) || (await open1("::1", port));

/** Which process this is, so that a number that was given to another one is never stopped: its start and its command. */
async function identity(pid, { win = WIN, run = execFile } = {}) {
  if (win) return new Promise((done) => run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `Get-CimInstance Win32_Process -Filter 'ProcessId=${+pid}' | ForEach-Object { $_.CreationDate.ToUniversalTime().ToString('o'); $_.CommandLine }`], { windowsHide: true, timeout: 15000 }, (e, out) => { const [started, ...command] = String(out || "").trim().split(/\r?\n/); done(e || !command.length ? null : { started, command: command.join("\n") }); }));
  try {
    const stat = fs.readFileSync(`/proc/${pid}/stat`, "utf8"), boot = fs.readFileSync("/proc/sys/kernel/random/boot_id", "utf8").trim();
    // (for a moment after its start Linux has no command for it yet: noted like that, nobody would know it again)
    let command = ""; for (let i = 0; i < 10 && !(command = fs.readFileSync(`/proc/${pid}/cmdline`, "utf8")); i++) await new Promise((r) => setTimeout(r, 10));
    return { started: `${boot} ${stat.slice(stat.lastIndexOf(")") + 2).split(" ")[19]}`, command };
  } catch { if (process.platform === "linux") return null; }
  return new Promise((done) => execFile("/bin/ps", ["-o", "lstart=", "-o", "command=", "-p", String(pid)], (e, out) => { const m = String(out || "").trim().match(/^(.{24})\s+(.*)$/); done(e || !m ? null : { started: m[1], command: m[2] }); }));
}

/** Windows: this process and all that came from it, {pid: as identity() says it}. When a host is killed the system ends what it started itself, the cmd.exe of
 *  an app, and not what that one started: afterwards nobody finds the server by its parent. */
const tree = (pid, { run = execFile } = {}) => new Promise((done) => run("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", `$l = @(Get-CimInstance Win32_Process); function t($p) { $p; foreach ($c in $l) { if ($c.ParentProcessId -eq $p.ProcessId -and $c.ProcessId -ne $p.ProcessId -and $c.CreationDate -ge $p.CreationDate) { t $c } } }; foreach ($p in $l) { if ($p.ProcessId -eq ${+pid}) { t $p | ForEach-Object { [string][char]1 + $_.ProcessId; $_.CreationDate.ToUniversalTime().ToString('o'); $_.CommandLine } } }`], { windowsHide: true, timeout: 15000, maxBuffer: 8 << 20 }, (e, out) => done(e ? {} : Object.fromEntries(String(out).split("\x01").map((x) => x.trim().split(/\r?\n/)).filter((x) => /^\d+$/.test(x[0]) && x.length > 2).map(([n, started, ...command]) => [n, { started, command: command.join("\n") }])))));

/** What can be started in a repository, from its files. up: the folder above it whose lock file counts, too. */
function detect(dir, up = dir) {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")), s = ["dev", "start", "serve"].find((n) => typeof p.scripts?.[n] === "string");
    // (an extension or a desktop app has "start" too: nothing for a preview)
    if (s && !p.engines?.vscode && !p.devDependencies?.electron && !p.dependencies?.electron) {
      const has = (f) => fs.existsSync(path.join(dir, f)) || fs.existsSync(path.join(up, f)), tool = has("pnpm-lock.yaml") ? "pnpm" : has("yarn.lock") ? "yarn" : has("bun.lockb") || has("bun.lock") ? "bun" : "npm";
      return { cmd: s === "start" && tool !== "bun" ? `${tool} start` : `${tool} run ${s}`, url: "" };
    }
    return null;
  } catch { /* no package.json, or a broken one */ }
  return fs.existsSync(path.join(dir, "index.html")) ? { cmd: "", url: "", static: true } : null;
}
/** The one that is a web page comes first, the server behind it last: the preview and the AI's browser take the first. By its folder's name and by what it is built with. */
const PAGE = /^(web|website|webapp|frontend|front|client|ui|app|site|www)$/i, SERVER = /^(api|server|backend|back|service|worker)$/i, BUILT = ["vite", "next", "react-scripts", "svelte", "@sveltejs/kit", "astro", "nuxt", "gatsby", "@angular/core", "@vue/cli-service"];
function pageLike(dir) {
  const words = path.basename(dir).split(/[-_.\s]+/), server = words.some((w) => SERVER.test(w)); let n = server ? -2 : words.some((w) => PAGE.test(w)) ? 1 : 0;
  try { const p = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")); if (BUILT.some((b) => p.dependencies?.[b] || p.devDependencies?.[b])) n += 2; } catch { /* its name says it */ } return n;
}
/** The apps in the folders right below a repository that has none at its top: [{name, found}]. Only those that say themselves how they start: a page alone is
 *  mostly a report or an example there. A link may lead out of the folder he trusts, so none is followed. */
const NOISE = /^(\.|(node_modules|vendor|dist|build|out|target|coverage|venv|__pycache__)$)/i;
function below(dir) {
  try {
    const p = JSON.parse(fs.readFileSync(path.join(dir, "package.json"), "utf8")); if (p.engines?.vscode || p.devDependencies?.electron || p.dependencies?.electron) return [];      // (what lies in it are its parts)
  } catch { /* none, or a broken one */ }
  try {
    let off = []; try { off = fs.readFileSync(path.join(dir, ".gitignore"), "utf8").split(/\r?\n/).map((l) => l.trim().replace(/^\/|\/$/g, "")); } catch { /* none */ }
    const names = fs.readdirSync(dir, { withFileTypes: true }).filter((e) => e.isDirectory() && !NOISE.test(e.name) && !off.includes(e.name)).map((e) => e.name).sort().slice(0, 100), out = [];
    for (const name of names) { const found = detect(path.join(dir, name), dir); if (found?.cmd) out.push({ name, found, page: pageLike(path.join(dir, name)) }); }
    return out.sort((a, b) => b.page - a.page).slice(0, 12).map(({ name, found }) => ({ name, found }));
  } catch { return []; }
}

module.exports = (ctx, model) => {
  const file = path.join(ctx.data, "apps.json"), mine = files.readJson(file) || {};   // project -> app -> {cmd, url}: what the user set
  const live = new Map();     // "project app" -> {state, out, url, note, child, server, run}
  let timer = null, stopped = false;
  const key = (p, a) => `${p} ${a}`;
  // what runs, on disk: a host that is killed cannot stop its apps, the next one does
  const ledger = path.join(ctx.data, "apps-running.json"), running = {};
  let unread = 0, again = null; const writeLedger = () => { if (!unread) files.writeJson(ledger, running); };
  const forget = (pid) => { const l = Object.keys(running).filter((n) => +n === pid || running[n].of === pid); for (const n of l) delete running[n]; if (l.length) writeLedger(); };
  async function note(child) { if (!child.pid) return; const l = WIN ? await tree(child.pid) : { [child.pid]: await identity(child.pid) }; if (l[child.pid] && child.exitCode === null && child.signalCode === null) { for (const [n, id] of Object.entries(l)) running[n] = +n === child.pid ? id : { ...id, of: child.pid }; writeLedger(); } }
  async function killLeftovers() {
    // It can't be opened now (a virus scanner holds it): it is asked for again, and until then nothing is written over it. After a minute nobody will: it is kept beside its place.
    let old = {}; const mineNow = [], late = unread; try { old = files.readJson(ledger) || {}; } catch (e) {
      if (!unread++) ctx.log(`apps: ${e.message}`); if (unread < 20) { if (!stopped) again = setTimeout(() => killLeftovers().catch((x) => ctx.log(`apps: ${x.message}`)), 3000); return; }
      try { fs.renameSync(ledger, `${ledger}.unread`); } catch { /* it stays */ }
    }
    unread = 0;
    await Promise.all(Object.entries(old).map(async ([pid, was]) => {
      const now = +pid > 1 && await identity(+pid);
      if (now && now.started === was.started && now.command === was.command) mineNow.push({ pid: +pid });
    }));
    for (const c of mineNow) killGroup(c, "SIGTERM");
    for (let i = 0; i < 20 && mineNow.some(groupAlive); i++) await new Promise((r) => setTimeout(r, 100));
    for (const c of mineNow) if (groupAlive(c)) killGroup(c, "SIGKILL");
    if (late || Object.keys(old).length) writeLedger();
  }

  function listOf(p) {
    const out = [];
    const put = (id, found) => {
      const own = mine[p.id]?.[id], l = live.get(key(p.id, id)); if (!own?.cmd && !own?.url && !found && !l) return false;
      const cmd = own?.cmd ?? found?.cmd ?? "";
      out.push({ id, repo: id, cmd, url: l?.url || own?.url || "", at: own?.url || "", state: l?.state || "off", out: l?.out.slice() || [], note: l?.note || "", ...(l?.n ? { n: l.n } : {}) }); return true;
    };
    for (const r of p.repos) {
      const own = mine[p.id]?.[r.id], found = r.missing ? null : detect(r.dir); put(r.id, found);
      // none at its top, and he said none: the ones in its folders, each as "repo/folder". One that runs stays in the list whatever happens to its files
      const subs = found || own?.cmd || own?.url ? [] : subsOf(p, r), runs = [...live.keys()].filter((k) => k.startsWith(key(p.id, `${r.id}/`)) && live.get(k).state !== "off").map((k) => k.slice(p.id.length + 1));
      for (const s of subs) put(s.id, s.found); for (const id of runs) if (!subs.some((s) => s.id === id)) put(id, null);
    }
    return out;
  }
  const subsOf = (p, r) => (r.missing ? [] : below(r.dir).map((s) => ({ ...s, id: `${r.id}/${s.name}`, dir: path.join(r.dir, s.name) })).filter((s) => !p.repos.some((x) => x.dir === s.dir)));
  /** An app by its id: a repository, or a folder in one, which has to be one of those that are offered. -> {r, dir, found} or null */
  function appAt(p, app) {
    const r = p.repos.find((x) => x.id === String(app).split("/")[0]); if (!r) return null; if (r.id === app) return { r, dir: r.dir, found: r.missing ? null : detect(r.dir) };
    const s = subsOf(p, r).find((x) => x.id === app); return s ? { r, dir: s.dir, found: s.found } : null;
  }
  const publishNow = () => { timer = null; const all = {}; for (const p of ctx.S.projects) { const l = p.closed ? [] : listOf(p); if (l.length) all[p.id] = l; } if (JSON.stringify(all) !== JSON.stringify(ctx.S.apps)) ctx.set("apps", all); };
  const publish = () => { if (!timer && !stopped) timer = setTimeout(publishNow, 150); };

  const killGroup = (child, sig, go = spawn) => { if (!child?.pid) return; try { if (WIN) go("taskkill", ["/pid", String(child.pid), "/T", "/F"], { windowsHide: true, stdio: "ignore", timeout: 5000 }).on?.("error", () => {}); else process.kill(-child.pid, sig); } catch { /* gone */ } };
  const groupAlive = (child) => { if (WIN && child.exitCode !== undefined) return child.exitCode === null; try { process.kill(WIN ? child.pid : -child.pid, 0); return true; } catch { return false; } };
  // a program that left its group can hold the pipes open for ever: Kural stops listening to it
  const letGo = (c) => { c.stdout?.destroy(); c.stderr?.destroy(); };
  // if the host ends in a hurry, its apps must not stay behind (Windows ends taskkill together with the host, so there it is waited for)
  const onExit = () => { for (const l of live.values()) if (l.child) killGroup(l.child, "SIGKILL", spawnSync); }; process.on("exit", onExit);

  async function halt(k) {
    const l = live.get(k); if (!l) return; l.run++; l.state = "off"; l.note = ""; l.out = []; l.url = "";
    clearInterval(l.poll); l.server?.close(); l.server = null;
    const c = l.child; l.child = null; publish();
    if (!c) return;
    killGroup(c, "SIGTERM");
    for (let i = 0; i < 20 && groupAlive(c); i++) await new Promise((r) => setTimeout(r, 100));
    if (groupAlive(c)) killGroup(c, "SIGKILL");
    letGo(c); forget(c.pid);
  }

  // moved: {from, to}, when the port it wanted was taken and it is started once more with another
  async function start({ project, app }, moved = null) {
    const p = model.need(project), it = appAt(p, app), r = it?.r; if (!r) throw ctx.no("gone", "This app is not there any more.");
    const k = key(p.id, app), was = live.get(k); if (was && (was.state === "start" || was.state === "run")) return {};
    if (r.trust !== "yes") throw ctx.no("trust", `Trust the folder ${r.id} first. Its app runs programs from it.`);
    if (r.missing || !fs.existsSync(it.dir)) throw ctx.no("missing", `The folder of ${r.id} isn't there.`);
    const own = mine[p.id]?.[app], { dir, found } = it, cmd = own?.cmd ?? found?.cmd ?? "", url = own?.url || "";
    const l = { state: "start", out: [], url, note: "", child: null, server: null, run: (was?.run || 0) + 1 }; live.set(k, l); publish();
    const n = l.run, mineStill = () => live.get(k) === l && l.run === n;
    const add = (s) => { l.out.push(s.slice(0, 1000)); if (l.out.length > LINES) l.out.splice(0, l.out.length - LINES); publish(); };
    // (noted again once it runs: by then the shell has become the program)
    const run = () => { if (l.state !== "start") return; l.state = "run"; l.note = moved ? `Port ${moved.from} was taken, so it runs on ${moved.to}.` : ""; clearInterval(l.poll); if (l.child) note(l.child); publish(); };
    if (!cmd) {
      if (url) { run(); return {}; }     // somebody else runs it; he gave the address
      if (!found?.static) { l.state = "off"; publish(); throw ctx.no("cmd", "Say how this app starts first."); }
      try { l.server = await serveFolder(dir, () => {}, () => { l.n = (l.n || 0) + 1; publish(); }); } catch (e) { l.state = "crash"; l.note = e.message; publish(); return {}; }
      if (!mineStill()) { l.server.close(); return {}; }
      l.url = l.server.url; add(`Serving ${r.id} at ${l.url}`); run(); return {};
    }
    const port = url ? +(new URL(url).port || (url.startsWith("https") ? 443 : 80)) : 0;
    if (port && await listening(port)) { l.state = "crash"; l.note = `Something else already uses port ${port}.`; publish(); return {}; }
    add(`$ ${cmd}`);
    const env = { PYTHONUNBUFFERED: "1" /* Python keeps its words back when nobody watches: "python3 -m http.server" said its address only at its end */, ...process.env, PATH: await hisPath(), BROWSER: "none", NO_COLOR: "1", FORCE_COLOR: "0" };
    for (const v of Object.keys(env)) if (/^(ELECTRON_|VSCODE_|KURAL_)/.test(v)) delete env[v];
    if (moved) env.PORT = String(moved.to);
    if (stopped || !mineStill()) return {};
    const child = WIN ? spawn(cmd, { cwd: dir, env, shell: true, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] })
      : spawn("/bin/sh", ["-c", cmd], { cwd: dir, env, detached: true, stdio: ["ignore", "pipe", "pipe"] });
    l.child = child; note(child);
    let guess = 0;
    const heard = (stream) => {
      let rest = "";
      stream.setEncoding("utf8");
      stream.on("data", (d) => {
        if (!mineStill()) return;
        const lines = (rest + strip(d)).split("\n"); rest = lines.pop().slice(-4000);
        for (const line of lines) {
          add(line);
          const a = addressIn(line);
          if (a && !url && l.state === "start") { l.url = a; run(); } else if (!url && (!guess || guess === takenPort(l.out))) guess = portIn(line) || guess;
        }
        if (!url && l.state === "start" && addressIn(rest)) { l.url = addressIn(rest); run(); }
      });
    };
    heard(child.stdout); heard(child.stderr);
    const t0 = Date.now();
    l.poll = setInterval(async () => {
      if (!mineStill() || l.state !== "start") return clearInterval(l.poll);
      const at = port || guess;      // (what answers on a port his app could not have is another program)
      if (at && at !== takenPort(l.out) && await listening(at) && mineStill() && l.state === "start") { if (!url) l.url = `http://localhost:${at}/`; run(); }
      else if (Date.now() - t0 > 60000 && !l.note) { l.note = "No address yet. Set it for this app."; publish(); }
    }, 300);
    const gone = async (why) => {
      if (!mineStill() || l.child !== child) return; l.child = null; clearInterval(l.poll); killGroup(child, "SIGKILL"); letGo(child); forget(child.pid);
      const taken = takenPort(l.out);
      // once more on the next free port: most servers take PORT. No stack trace for him to read
      if (taken > 0 && !moved && !url) {
        let to = taken + 1; while (to < taken + 20 && await listening(to)) to++;
        if (!mineStill()) return;
        l.state = "off"; return start({ project, app }, { from: taken, to });
      }
      l.state = "crash"; l.note = why;
      if (taken) { l.note = `${moved ? `Port ${moved.from}` : taken > 0 ? `Port ${taken}` : "Its port"} is already used by another program. Stop that program, then start again.${airplay(moved?.from || taken)}`; l.out = [`$ ${cmd}`, l.note]; }
      publish();
    };
    child.on("error", (e) => gone(e.message));
    // close comes when its last words are read, which tell why it ended; something it left running can hold that back, so
    // half a second after the end is enough
    const why = (code, sig) => (code === 127 || unknown(code, l.out) ? "The command wasn't found." : sig ? `It was stopped (${sig}).` : `It ended with code ${code}.`);
    child.on("exit", (code, sig) => setTimeout(() => gone(why(code, sig)), 500));
    child.on("close", (code, sig) => gone(why(code, sig)));
    return {};
  }

  return {
    publish: publishNow, killLeftovers,
    start,
    async stop({ project, app }) { await halt(key(project, app)); publishNow(); return {}; },
    set({ project, app, set }) {
      const p = model.need(project); if (!appAt(p, app)) throw ctx.no("gone", "This app is not there any more.");
      const next = { ...mine[p.id]?.[app] };
      if (typeof set.cmd === "string") { const c = set.cmd.trim(); if (/[\x00\n\r]/.test(c)) throw ctx.no("cmd", "One command, on one line."); if (c) next.cmd = c; else delete next.cmd; }
      if (typeof set.url === "string") { const u = set.url.trim(); if (!u) delete next.url; else { const ok = localUrl(u); if (!ok) throw ctx.no("url", "Give an address of this computer, like localhost:3000."); next.url = ok; } }
      (mine[p.id] ||= {})[app] = next; files.writeJson(file, mine); publishNow(); return {};
    },
    /** He closed the project: its apps stop, their commands stay. */
    async close(project) { for (const k of [...live.keys()]) if (k.startsWith(`${project} `)) await halt(k); publishNow(); },
    /** A repository or a project goes away: its apps stop. */
    async drop(project, repo) {
      const of = (a) => !repo || a === repo || a.startsWith(`${repo}/`), kept = Object.fromEntries(Object.entries(mine[project] || {}).filter(([a]) => of(a)));
      for (const k of [...live.keys()]) { const [p, a] = [k.slice(0, k.indexOf(" ")), k.slice(k.indexOf(" ") + 1)]; if (p === project && of(a)) { await halt(k); live.delete(k); } }
      if (mine[project]) { if (repo) for (const a of Object.keys(kept)) delete mine[project][a]; else delete mine[project]; files.writeJson(file, mine); }
      publishNow(); return kept;
    },
    /** A folder taken out and put back: its command is his again. */
    keep(project, set) { if (!set) return; Object.assign(mine[project] ||= {}, set); files.writeJson(file, mine); publishNow(); },
    async stopAll() { stopped = true; clearTimeout(timer); clearTimeout(again); await Promise.all([...live.keys()].map(halt)); process.off("exit", onExit); },
  };
};
Object.assign(module.exports, { detect, below, identity, tree, unknown, takenPort, addressIn, portIn, localUrl, airplay });
