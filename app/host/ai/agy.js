// Gemini: Google's own `agy` (Antigravity), with the user's Google account (moved from 1.x lib/ai/agy.js). It gets a task and copies of the
// named files in an empty folder. Its tools are held three times: agy itself refuses in print mode what needs a yes, agy-hook.js says no to
// everything but looking there and making pictures, and when that hook does not run, the first other tool ends it (watch, below).
// Not tried with a real account yet: how it signs in on its own screen (recorded from 1.3.4), and how pictures come back.
const fs = require("fs"), os = require("os"), path = require("path"), kids = require("../claude/kids"), { start, run, killTree, oneLine, strip, Trouble, WIN } = require("./run"), { allowed } = require("./agy-hook");
const LOGIN = /not logged in|no controlling terminal|You are not logged into Antigravity|auth(entication)? (error|failed|timed out)|sign in/i, LIMIT = /quota|rate limit|\b429\b|RESOURCE_EXHAUSTED|limit reached/i, PIC = /\.(png|jpe?g|webp)$/i;
function wrong(t) { t = String(t || ""); if (LOGIN.test(t)) return new Trouble("login", "Gemini needs you to sign in.", { raw: t }); if (LIMIT.test(t)) return new Trouble("limit", "Gemini’s limit is used up.", { until: 0, raw: t }); const l = oneLine(t); return new Trouble("other", l ? `Gemini stopped: ${l.slice(0, 200)}` : "Gemini stopped by itself.", { raw: t }); }

/** A stand-in for "open the browser", first in agy's PATH: asked while signed out, agy opens Google's page by itself. Here the address only lands in a file. */
function shim() { if (WIN) return { env: {}, urls: () => [], end() {} }; const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kural-agy-")), f = path.join(dir, "urls"), q = `'${f.replace(/'/g, "'\\''")}'`; for (const n of ["open", "xdg-open", "x-www-browser", "www-browser"]) fs.writeFileSync(path.join(dir, n), `#!/bin/sh\nfor a in "$@"; do last="$a"; done\nprintf '%s\\n' "$last" >> ${q}\n`, { mode: 0o700 }); return { env: { BROWSER: path.join(dir, "xdg-open") }, dir, urls: () => { try { return fs.readFileSync(f, "utf8").split("\n").map((l) => l.trim()).filter(Boolean); } catch { return []; } }, end: () => fs.rmSync(dir, { recursive: true, force: true }) }; }
const withShim = (env, s) => ({ ...env, ...s.env, ...(s.dir ? { PATH: `${s.dir}${path.delimiter}${env.PATH || ""}` } : {}) });
/** One of its own commands, without a question to Gemini: /model, /usage, /logout. */
async function slash(bin, env, cmd, signal) { const s = shim(); try { const r = await run(bin, ["--print", cmd, "--output-format", "json"], { env: withShim(env, s), ms: 30000, signal }); let j = null; for (const l of [r.out, ...r.out.split("\n").reverse()]) try { j = JSON.parse(l); break; } catch { /* not this one */ } return { ok: j?.status === "SUCCESS", said: String(j?.response || ""), text: `${r.out}\n${r.err}` }; } finally { s.end(); } }
/** "Gemini Models  Weekly Limit Remaining  87%" -> {week: {used: 13}}. The fullest one counts. */
function limitsOf(text) { const l = {}; for (const line of String(text || "").split("\n")) { const c = line.split("\t").map((x) => x.trim()).filter(Boolean), p = /(\d+(?:\.\d+)?)\s*%/.exec(c.at(-1) || ""); if (!p || c.length < 2) continue; const used = Math.max(0, Math.min(100, Math.round(/remaining/i.test(line) ? 100 - p[1] : +p[1]))), k = /week/i.test(line) ? "week" : "session"; if (!l[k] || l[k].used < used) l[k] = { used, resets: 0 }; } return l; }

async function check(bin, env) {
  const v = await run(bin, ["--version"], { env }), version = /(\d+\.\d+\.\d+)/.exec(v.out)?.[1] || ""; if (!version) return { state: "bad", version: "", t: `agy does not start: ${oneLine(v.err || v.out) || "it said nothing"}` };
  const m = await slash(bin, env, "/model"); if (!m.ok) return LOGIN.test(m.text) ? { state: "out", version, who: "", plan: "", limits: {} } : { state: "bad", version, t: `Gemini’s program says: ${oneLine(m.text).slice(0, 160) || "nothing"}` };
  const u = await slash(bin, env, "/usage"); return { state: "ok", version, who: (/[\w.+-]+@[\w-]+\.[\w.-]+/.exec(m.said) || [""])[0], plan: "", limits: u.ok ? limitsOf(u.said) : {} };
}

// ---------- signing in: agy has no command for it, only its own screen. Kural runs that screen out of sight, opens Google's page, and types the code he gets there.
/** The address on the screen, put together again when it was wrapped over several lines (agy 1.3.4 at 80 columns: test/fixtures/agy-1.3.4-login-screen.bin). */
function addressIn(text) {
  const l = strip(text).replace(/\r\n?/g, "\n").split("\n");
  for (let i = 0; i < l.length; i++) { const m = /https:\/\/[^\s"'<>]+/.exec(l[i]); if (!m) continue; let u = m[0]; const w = l[i].trimEnd().length, full = (t, j) => (j === i ? /https:\/\/\S+$/.test(t.trimEnd()) : t.trimEnd().length === w), more = (t, j) => /^[^\s"'<>]+$/.test(t.trim()) && (j > i || /[/?=&%]/.test(t)); for (let j = i; full(l[j] || "", j) && more(l[j + 1] || "", j); j++) u += l[j + 1].trim(); if (/accounts\.google\.com|oauth|auth|login|signin/i.test(u)) return u; } return "";
}
/** A piece of Google's address gets "Required parameter is missing". */
const whole = (u) => !/^https:\/\/accounts\.google\.com\/o\/oauth2\//.test(u) || (/[?&]response_type=/.test(u) && /[?&]redirect_uri=/.test(u) && /[?&]client_id=[^&]+\.apps\.googleusercontent\.com(&|$)/.test(u));
const asksCode = (t) => /(enter|paste|type|input|provide)[^.]{0,60}\bcode\b|\b(authori[sz]ation|verification|authenticator|auth|login)\s+code\b|\bcode\s*[:>?]\s*$/i.test(strip(t).replace(/\r\n?/g, "\n").split("\n").map((l) => l.trim()).filter(Boolean).slice(-4).join(" "));
/** url(address), code(true): it waits for the code; type(f): f(code) types it. Ends when agy is signed in. */
async function signIn(bin, env, { url, code, type, signal, poll = 4000 }) {
  // (a program can't have a screen without a terminal. Linux has `script` for that; elsewhere he signs in in his own terminal, and Kural notices)
  if (process.platform !== "linux") { code("terminal"); for (;;) { await new Promise((r) => { const t = setTimeout(r, poll * 4); signal.addEventListener("abort", () => { clearTimeout(t); r(); }, { once: true }); }); if (signal.aborted) break; if ((await slash(bin, env, "/model", signal)).ok) return; } throw new Trouble("stop", "Stopped."); }
  const s = shim(), dir = fs.mkdtempSync(path.join(os.tmpdir(), "kural-agy-in-")), p = kids.spawn("script", ["-qfec", `stty cols 200 rows 50 2>/dev/null; exec '${bin.replace(/'/g, "'\\''")}'`, "/dev/null"], { cwd: dir, env: { ...withShim(env, s), TERM: "xterm-256color" }, stdio: ["pipe", "pipe", "pipe"] });
  let all = "", tail = "", last = 0, asked = false, shown = "", over = "", looking = false; p.stdin.on("error", () => {}); for (const o of [p.stdout, p.stderr]) o.on("data", (d) => { all = (all + d).slice(-20000); tail = (tail + d).slice(-3000); last = Date.now(); }); p.on("error", (e) => (over = e.message)); p.on("close", () => (over ||= oneLine(all) || "it closed"));
  type((c) => { tail = ""; asked = false; code(false); p.stdin.write(`${c.trim()}\r`); }); const open = (u) => { if (u && u !== shown && /^https:\/\//.test(u) && whole(u)) { shown = u; url(u); } }; let next = Date.now() + poll;
  try {
    for (;;) {
      await new Promise((r) => setTimeout(r, 150)); if (signal.aborted) throw new Trouble("stop", "Stopped."); const quiet = Date.now() - last, own = s.urls().at(-1); if (own) open(own); else if (last && quiet > 1500 && !shown) open(addressIn(all));
      if (!asked && last && quiet > 600 && asksCode(tail)) { asked = true; if (!shown) open(addressIn(all)); code(true); }
      if ((over || (Date.now() > next && !asked)) && !looking) { looking = true; const ok = (await slash(bin, env, "/model", signal)).ok; if (signal.aborted) throw new Trouble("stop", "Stopped."); looking = false; next = Date.now() + poll; if (ok) return; if (over) throw new Trouble("other", over.slice(0, 200)); }
    }
  } finally { await kids.end(p); /* (`script` gives agy a session of its own: killTree doesn’t reach it) */ s.end(); fs.rmSync(dir, { recursive: true, force: true }); }
}
/** Its own /logout. Kural doesn't touch where Google keeps the login; when agy is still signed in afterwards, it says so. */
async function signOut(bin, env) { await slash(bin, env, "/logout"); if ((await slash(bin, env, "/model")).ok) throw new Trouble("other", "Gemini’s program is still signed in. Run agy in a terminal and type /logout there."); }

const SYSTEM = "You help another assistant inside the app Kural. You get one task and maybe some files as copies in your folder. You can't see the user's project or computer, can't run commands and can't ask back: do the task with what is here, and say in one sentence what you assumed. Answer short and plain.";
const PICTURE = "Make the picture with your tool generate_image. Don't draw it as code or SVG, and don't only describe it. Afterwards say in one sentence what it shows.";
/** o: as in codex.js. */
async function ask(bin, env, { dir, task, kind, files = [], signal }) {
  const note = path.join(path.dirname(dir), "note.json"), q = (t) => JSON.stringify(t), t0 = Date.now(), pics = new Map(); let where = "", text = "", said = "";
  fs.mkdirSync(path.join(dir, ".agents"), { recursive: true }); fs.writeFileSync(path.join(dir, ".agents", "hooks.json"), JSON.stringify({ kural: { PreToolUse: [{ matcher: "*", hooks: [{ type: "command", command: [process.execPath, path.join(__dirname, "agy-hook.js"), dir, note].map(q).join(" "), timeout: 15 }] }] } }));
  const p = start(bin, ["--input-format", "stream-json", "--output-format", "stream-json", "--disable-slash-commands", "--print-timeout", "30m", "--add-dir", dir], { env: { ...env, ELECTRON_RUN_AS_NODE: "1" }, cwd: dir }); let err = "", b = "", end; const over = new Promise((ok, bad) => { end = { ok, bad }; }); over.catch(() => {});
  const stop = () => end.bad(new Trouble("stop", "Stopped.")); signal.addEventListener("abort", stop); if (signal.aborted) stop(); p.stdin.on("error", () => {}); p.stderr.on("data", (d) => (err = (err + d).slice(-3000))); p.on("error", (e) => end.bad(wrong(e.message))); p.on("close", () => end.bad(wrong(err)));
  const step = (u) => {
    if (u.step_type === "agent_response") { if (u.text_delta) text += u.text_delta; else if (u.state === "DONE" && text && !text.endsWith("\n")) text += "\n\n"; return; } if (u.step_type !== "tool") return; const i = u.tool_info || {}, name = i.name || u.tool_name || "";
    // The watch: the hook did not run (it writes the note), and this tool is not one of the few. (The hook gets a moment: agy tells of a tool before it asks.)
    const watch = () => { if (!fs.existsSync(note)) end.bad(new Trouble("other", `Kural stopped Gemini: it wanted to use ${name || "a tool"}, which it may not here.`)); }; if (u.state !== "ERROR" && !allowed(name, i.parameters || (u.state === "DONE" ? { path: dir } : null), [dir])) { if (u.state === "DONE") watch(); else setTimeout(watch, 1500).unref(); }
    if (u.state === "DONE" && name === "generate_image") said += ` ${typeof i.output === "string" ? i.output : JSON.stringify(i.output || "")}`;
  };
  p.stdout.setEncoding("utf8"); p.stdout.on("data", (d) => { b += d; for (let i; (i = b.indexOf("\n")) >= 0;) { const l = b.slice(0, i); b = b.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } if (m.event === "init") where = String(m.conversation_id || ""); if (m.event === "step_update") step(m.step_update || {}); if (m.event === "result") { const r = m.result || {}; if (r.status && r.status !== "SUCCESS") end.bad(wrong(typeof r.error === "string" ? r.error : r.error?.message || r.status)); else { if (!text.trim()) text = String(r.response || ""); end.ok(); } } } });
  p.stdin.write(`${JSON.stringify({ event: "user", message: { role: "user", content: [SYSTEM, task, kind === "picture" ? PICTURE : "", files.length ? `Files in your folder: ${files.map((f) => f.name).join(", ")}.` : ""].filter(Boolean).join("\n\n") } })}\n`);
  try {
    await over; let own = ""; try { own = JSON.parse(fs.readFileSync(note, "utf8")).pictures; } catch { /* the hook did not say */ }
    // Pictures: what is new in its folder and where agy keeps them for this conversation, and what the tool named (only from there).
    const homes = [dir, own].filter(Boolean), add = (f) => { try { const s = fs.statSync(f); if (s.isFile() && PIC.test(f) && s.mtimeMs >= t0 - 1000) pics.set(fs.realpathSync(f), s.mtimeMs); } catch { /* not there */ } };
    for (const d of homes) try { for (const n of fs.readdirSync(d, { recursive: true })) if (!files.some((f) => f.name === n && d === dir)) add(path.join(d, String(n))); } catch { /* none */ } if (!own && where) for (const m of said.matchAll(/(?:file:\/\/)?(\/[^\s"'<>)\]]+\.(?:png|jpe?g|webp))/gi)) if (m[1].includes(`/${where}/`)) add(m[1]);
    return { text: text.trim(), pics: [...pics].sort((a, b) => a[1] - b[1]).map(([f]) => ({ path: f })) };
  } finally { signal.removeEventListener("abort", stop); if (signal.aborted) { try { p.kill("SIGINT"); } catch { /* gone */ } } p.stdin.end(); setTimeout(() => killTree(p), signal.aborted ? 300 : 50); }
}
// Google's own installer (antigravity.google/docs/cli), only after a click on "Add"
const INSTALL = { unix: "curl -fsSL https://antigravity.google/cli/install.sh | bash", win: "irm https://antigravity.google/cli/install.ps1 | iex", url: "https://antigravity.google/cli/install", hosts: ["antigravity.google", "google.com"] };
module.exports = { check, signIn, signOut, ask, INSTALL, OLDEST: "1.3.4", test: { limitsOf, addressIn, asksCode, whole, wrong } };
