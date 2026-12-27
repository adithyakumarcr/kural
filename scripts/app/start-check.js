#!/usr/bin/env node
// Does a finished Kural 2 really work? The same on Linux, the Mac and Windows; needs only Node 22 or newer and the repository.
//   node scripts/app/start-check.js <program> <empty folder for its data> [more arguments of the program]
// (A flag VS Code does not know needs its "=1": without it the next argument, the folder, counts as its value.)
// It starts the program with data of its own and a stand-in for Claude, and does what a person would do first:
//   the window is there and shows Kural's page > the host runs > the folder is opened and trusted > a sentence, Enter > the chat
//   answers > the editor of the project is there > it closes when it is asked to.
// <folder>/kural.png (Chat) and kural-code.png are pictures of the window. Any step that doesn't come ends with 1 and the logs.
const { spawn, execFileSync } = require("child_process"), fs = require("fs"), net = require("net"), path = require("path");
const WIN = process.platform === "win32", MAC = process.platform === "darwin", [program, folder, ...more] = process.argv.slice(2);
if (!program || !folder) { console.error("start-check.js <program> <empty folder> [arguments]"); process.exit(2); }
const dir = path.resolve(folder), at = (...p) => path.join(dir, ...p), data = at("p", "user-data"), project = at("cell"), T0 = Date.now();
for (const d of [data, project, at("home"), at("fake"), at("tmp")]) fs.mkdirSync(d, { recursive: true });
fs.writeFileSync(path.join(project, "a.txt"), "hello\n");
const say = (t) => console.log(`${((Date.now() - T0) / 1000).toFixed(1).padStart(6)} s  ${t}`), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const read = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } };

/** The stand-in for Claude, started with the Node that runs this: a Mac may have no `node` in its PATH. Windows starts only real programs, so there a tiny one is made. */
function standIn() {
  const fake = path.join(__dirname, "../../app/host/claude/test/fake-claude.js"), sh = (s) => `'${s.replace(/'/g, "'\\''")}'`;
  if (!WIN) { const f = at("fake", "claude"); fs.writeFileSync(f, `#!/bin/sh\nexec ${sh(process.execPath)} ${sh(fake)} "$@"\n`, { mode: 0o755 }); return f; }
  const exe = at("fake", "claude.exe"), code = at("fake", "claude.cs"), q = (s) => JSON.stringify(s);
  fs.writeFileSync(code, `using System; using System.Diagnostics;
class P { static int Main() { string c = Environment.CommandLine; int i = c[0] == '"' ? c.IndexOf('"', 1) + 1 : c.IndexOf(' ');
  var s = new ProcessStartInfo(${q(process.execPath)}, "\\"" + ${q(fake)} + "\\" " + (i < 0 || i >= c.Length ? "" : c.Substring(i))) { UseShellExecute = false };
  using (var p = Process.Start(s)) { p.WaitForExit(); return p.ExitCode; } } }\n`);
  execFileSync("powershell.exe", ["-NoProfile", "-NonInteractive", "-Command", "Add-Type -Path $env:CS -OutputType ConsoleApplication -OutputAssembly $env:EXE"], { env: { ...process.env, CS: code, EXE: exe }, stdio: "inherit" });
  return exe;
}

let kid = null, gone = false, asked = false, out = "", ws = null, n = 0; const open = new Map();
function end(code, why) {
  asked = true;
  if (why) {
    console.error(`${process.env.GITHUB_ACTIONS ? "::error::" : ""}${why}`); console.error(out.slice(-4000));
    for (const f of [path.join(data, "kural", "host.log"), ...logs()]) if (read(f)) console.error(`--- ${f}\n${read(f).slice(-4000)}`);
  }
  if (kid && !gone) { try { WIN ? execFileSync("taskkill", ["/pid", String(kid.pid), "/T", "/F"], { stdio: "ignore" }) : process.kill(-kid.pid, "SIGKILL"); } catch { /* it is gone */ } }
  setTimeout(() => process.exit(code), 500);
}
// VSCodium keeps the logs elsewhere on Linux (portable/user-state); on the Mac and Windows they are with the data
const logs = () => [path.join(data, "logs"), at("p", "user-state"), at("p", "user-state", "logs")].flatMap((d) => { try { return fs.readdirSync(d).map((x) => path.join(d, x, "main.log")).filter((f) => fs.existsSync(f)); } catch { return []; } });
const send = (method, params = {}) => new Promise((r) => { const id = ++n, t = setTimeout(() => { open.delete(id); r({}); }, 5000); open.set(id, (v) => { clearTimeout(t); open.delete(id); r(v || {}); }); ws.send(JSON.stringify({ id, method, params })); });
const run = async (expression) => (await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true })).result?.value;
async function until(what, f, s = 60) {
  const t = Date.now();
  for (;;) {
    let v; try { v = await f(); } catch { /* not yet */ }
    if (v) { say(what); return v; }
    if (Date.now() - t > s * 1000) { console.error(`pages: ${await pages()}`); await picture("kural-failed.png"); end(1, `not within ${s} s: ${what}`); await wait(1e8); }
    await wait(300);
  }
}
let list = async () => [];
/** For the log of a run that nobody watched: what is there, and what it says about itself. */
async function pages() { try { return JSON.stringify([(await list()).map((t) => `${t.type} ${t.title} ${t.url.slice(0, 90)}`), ws ? await run("[location.href.slice(0, 90), document.visibilityState, innerWidth, document.body.innerText.slice(0, 1500), [...document.querySelectorAll('[role=dialog],[role=alert],[role=status]')].map((x) => x.innerText), [...document.querySelectorAll('button')].map((x) => x.innerText.trim()).filter(Boolean).join(' | ')]") : "none answers"]); } catch (e) { return e.message; } }
async function picture(name, socket) {
  try { const p = (await send("Page.captureScreenshot", { format: "png" })).data; if (p) fs.writeFileSync(at(name), Buffer.from(p, "base64")); return p?.length > 8000; } catch { return false; }
}
const free = () => new Promise((r) => { const s = net.createServer().listen(0, "127.0.0.1", () => { const { port } = s.address(); s.close(() => r(port)); }); });

setTimeout(() => end(1, "it took longer than 8 minutes"), 8 * 60000).unref();      // whatever hangs, this ends
(async () => {
  const port = await free(), env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(ELECTRON_|VSCODE_|KURAL_|CLAUDE)/.test(k)) delete env[k];
  Object.assign(env, { VSCODE_PORTABLE: at("p"), KURAL_TEST_COPY: "1" /* on a Mac and Windows it has the real home folder: it installs nothing and signs in nowhere */, KURAL_CLAUDE: standIn(), FAKE_DIR: at("fake"), KURAL_TEST_CODEX: at("none"), KURAL_TEST_AGY: at("none"), KURAL_TEST_OLD: at("none") });
  if (!MAC && !WIN) Object.assign(env, { HOME: at("home"), TMPDIR: at("tmp") });      // (on a Mac the key store is found through the home folder)
  kid = spawn(program, [`--user-data-dir=${data}`, `--extensions-dir=${at("ext")}`, `--shared-data-dir=${at("shared")}`, `--remote-debugging-port=${port}`, ...(MAC || WIN ? ["--disable-backgrounding-occluded-windows=1"] : []) /* a runner's own window may lie over ours, and then its page counts as hidden */, ...more, project], { env, detached: !WIN, stdio: ["ignore", "pipe", "pipe"] });
  for (const s of [kid.stdout, kid.stderr]) s.on("data", (d) => { out = (out + d).slice(-20000); });
  kid.on("error", (e) => end(1, `it can't be started: ${e.message}`)); kid.on("exit", (c, s) => { gone = true; if (!asked) end(1, `Kural ended by itself (${s || c})`); });
  list = async () => (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).filter((t) => t.webSocketDebuggerUrl && !/^devtools/.test(t.url));
  const join = async (t) => { ws?.close(); ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, b) => { ws.onopen = r; ws.onerror = b; }); ws.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d.result); }; };
  let ours;
  await until("the window is there, with Kural's page in it", async () => {
    for (const t of await list()) if (!/workbench/.test(t.url)) { await join(t); if (await run("!!document.querySelector('#app button') && innerWidth > 400 && document.visibilityState === 'visible'")) { ours = t; return true; } }
  }, 90);
  await until("the host runs", () => /started \(process/.test(read(path.join(data, "kural", "host.log"))));
  const press = (re) => run(`(() => { const e = [...document.querySelectorAll("button,[role=button]")].find((x) => ${re}.test(x.innerText.trim()) && x.getBoundingClientRect().width); e?.click(); return !!e; })()`);
  await until("the folder is open and trusted, the chat box is there", async () => {
    await press("/^Open$/"); await press("/^Yes, I trust/");
    return run(`(() => { const b = [...document.querySelectorAll("[contenteditable=true],textarea")].find((x) => x.getBoundingClientRect().width > 200); b?.focus(); return !!b && !document.querySelector("[role=dialog]"); })()`);
  });
  await send("Input.insertText", { text: "say start check passed" }); await wait(500);
  for (const type of ["rawKeyDown", "char", "keyUp"]) await send("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(type === "char" ? { text: "\r" } : {}) });
  await until("the chat answers", () => run(`[...document.querySelectorAll("#app *")].some((e) => !e.children.length && e.textContent.trim() === "start check passed")`));
  await wait(500); await until("a picture of it", () => picture("kural.png"), 20);
  await press("/^Code$/"); await until("the editor of the project is there", async () => { for (const t of await list()) if (/workbench/.test(t.url)) { await join(t); if (await run("!!document.querySelector('.monaco-workbench .part.editor')")) return true; } }, 90);
  await picture("kural-code.png"); ws?.close();
  asked = true; if (WIN) spawn("taskkill", ["/pid", String(kid.pid)], { stdio: "ignore" }); else process.kill(kid.pid, "SIGTERM");
  for (let i = 0; i < 80 && !gone; i++) await wait(250);
  if (!gone) return end(1, "it didn't close within 20 s of being asked");
  say("it closed when it was asked to"); end(0);
})().catch((e) => end(1, e.stack));
