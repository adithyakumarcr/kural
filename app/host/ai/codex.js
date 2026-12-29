// ChatGPT: OpenAI's own `codex`, with the user's ChatGPT account (moved from 1.x lib/ai/codex.js). `codex app-server` speaks JSON, one object
// per line. Here it helps a chat of Claude: it gets a task and copies of the named files, in an empty folder, read only: no shell, no connectors, no
// browser, no web. A chat that runs on ChatGPT itself is ../chatgpt, with the same Server.
const fs = require("fs"), path = require("path"), { start, run, killTree, oneLine, Trouble } = require("./run");
const OFF = ["shell_tool", "unified_exec", "apps", "plugins", "hooks", "browser_use", "browser_use_external", "in_app_browser", "computer_use"];
const flags = (off) => [...OFF.flatMap((f) => ["-c", `features.${f}=false`]), "-c", 'web_search="disabled"', ...off];

/** One `codex app-server`. on(method, params): what it tells. asked(method, params): what it asks for; without it, or when that gives undefined, the
 *  answer is no. more: more options. */
class Server {
  constructor(bin, env, { cwd, off = [], more = [], on = () => {}, asked = null } = {}) {
    this.n = 0; this.open = new Map(); this.err = ""; this.asked = asked; const p = (this.p = start(bin, ["app-server", ...flags(off), ...more], { env, cwd })); let b = "";
    p.stdout.setEncoding("utf8"); p.stdout.on("data", (d) => { b += d; for (let i; (i = b.indexOf("\n")) >= 0;) { const l = b.slice(0, i); b = b.slice(i + 1); let m; try { m = JSON.parse(l); } catch { continue; } this.got(m, on); } });
    p.stderr.on("data", (d) => (this.err = (this.err + d).slice(-2000))); p.stdin.on("error", () => {}); p.on("error", (e) => this.end(e.message)); p.on("close", () => this.end(oneLine(this.err) || "codex ended by itself."));
  }
  got(m, on) {
    if (m.method && m.id !== undefined) return void this.reply(m);
    if (m.method) return on(m.method, m.params || {}); const x = this.open.get(m.id); this.open.delete(m.id); if (!x) return; if (m.error) x.bad(wrong(m.error)); else x.ok(m.result || {});
  }
  /** It asks for something (a command, a file): never, unless `asked` knows it. */
  async reply(m) { let r; try { r = await this.asked?.(m.method, m.params || {}); } catch { /* no */ } this.write(r === undefined ? { id: m.id, error: { code: -32601, message: "Kural allows nothing here." } } : { id: m.id, result: r }); }
  write(o) { if (!this.gone) this.p.stdin.write(`${JSON.stringify(o)}\n`); }
  ask(method, params, ms = 30000) { return new Promise((ok, bad) => { if (this.gone) return bad(new Trouble("other", this.gone)); const id = ++this.n, t = setTimeout(() => { this.open.delete(id); bad(new Trouble("other", "ChatGPT’s program does not answer.")); }, ms); t.unref(); this.open.set(id, { ok: (v) => { clearTimeout(t); ok(v); }, bad: (e) => { clearTimeout(t); bad(e); } }); this.write({ id, method, params }); }); }
  async hello() { await this.ask("initialize", { clientInfo: { name: "kural", title: "Kural", version: "2" }, capabilities: { experimentalApi: true, requestAttestation: false } }); this.write({ method: "initialized" }); return this; }
  end(why) { if (this.gone) return; this.gone = why || "Stopped."; for (const x of this.open.values()) x.bad(new Trouble("other", this.gone)); this.open.clear(); this.over?.(this.gone); }
  close() { killTree(this.p); }
}
/** Codex's error -> ours. */
function wrong(e = {}) {
  const t = String(e.message || ""), i = e.codexErrorInfo ?? e.data?.codexErrorInfo, k = typeof i === "string" ? i : Object.keys(i || {})[0] || "";
  if (k === "usageLimitExceeded" || /usage limit|limit reached|hit your .{0,30}limit/i.test(t)) return new Trouble("limit", "ChatGPT’s limit is used up.", { until: 0, raw: t }); if (k === "unauthorized" || /\b401\b|not (logged|signed) in|log ?in again|unauthori[sz]ed|authentication required/i.test(t)) return new Trouble("login", "ChatGPT needs you to sign in.", { raw: t });
  return new Trouble("other", t ? `ChatGPT stopped: ${t.split("\n")[0].slice(0, 200)}` : "ChatGPT stopped by itself.", { raw: t });
}
/** rateLimits -> {session, week, month: {used, resets}}, those it has: a free account has only one of 30 days. */
function limitsOf(r) { const l = {}; for (const w of [r?.primary, r?.secondary]) if (w && typeof w.usedPercent === "number") l[(w.windowDurationMins || 300) > 20000 ? "month" : (w.windowDurationMins || 300) > 1440 ? "week" : "session"] = { used: Math.min(100, Math.round(w.usedPercent)), resets: w.resetsAt ? w.resetsAt * 1000 : 0 }; return l; }
/** "GPT-6-Luna" -> "GPT-6 Luna" */
const calm = (n) => String(n || "").replace(/^(GPT-[\d.]+)-(?=\D)/i, "$1 ").replace(/(?<= .*)-/g, " ");
/** What the menu shows of his account's models: [{id: "codex:gpt-6-luna", name, s}], the usual one first. */
const modelsOf = (r, hidden = false) => (r?.data || []).filter((m) => !!m.hidden === hidden && /^[\w.-]+$/.test(m.model || "") && !/(^|-)review$/.test(m.model) /* Codex's own, for checking */).sort((a, b) => !!b.isDefault - !!a.isDefault).map((m) => ({ id: `codex:${m.model}`, name: calm(m.displayName || m.model), s: String(m.description || ""), efforts: (m.supportedReasoningEfforts || []).map((e) => e?.reasoningEffort).filter((e) => /^[a-z]{1,12}$/.test(e || "")), usual: String(m.defaultReasoningEffort || ""), ...(m.isDefault ? { def: true } : {}) }));
/** All of them: {models: his menu, more: those Codex itself doesn't show there, the older ones}. */
async function list(s) { const data = []; let cursor = null; for (let i = 0; i < 5; i++) { const r = await s.ask("model/list", { includeHidden: true, ...(cursor ? { cursor } : {}) }); data.push(...(r.data || [])); if (!(cursor = r.nextCursor)) break; } return { models: modelsOf({ data }), more: modelsOf({ data }, true) }; }
const PLAN = (p) => (!p || p === "unknown" ? "" : p[0].toUpperCase() + p.slice(1));

/** Who is signed in, the plan, how much is used. Asks OpenAI's program, not the internet page. */
async function check(bin, env) {
  const v = await run(bin, ["--version"], { env }), version = /(\d+\.\d+\.\d+)/.exec(v.out)?.[1] || ""; if (!version) return { state: "bad", version: "", t: `codex does not start: ${oneLine(v.err || v.out) || "it said nothing"}` };
  const s = new Server(bin, env); try {
    await s.hello(); const a = (await s.ask("account/read", { refreshToken: false })).account; if (!a) return { state: "out", version, who: "", plan: "", limits: {} };
    let r = null; let models = [], more = []; if (a.type === "chatgpt") try { r = (await s.ask("account/rateLimits/read", undefined)).rateLimits; } catch { /* then without */ } try { ({ models, more } = await list(s)); } catch { /* then only as a helper */ } return { state: "ok", models, more, version, who: a.email || "", plan: a.type === "chatgpt" ? PLAN(a.planType || r?.planType) : "API key", limits: limitsOf(r) };
  } catch (e) { return e.kind === "login" ? { state: "out", version, who: "", plan: "", limits: {} } : { state: "bad", version, t: e.t || e.message }; } finally { s.close(); }
}
/** OpenAI's page in his browser. url(address): Kural opens it. */
async function signIn(bin, env, { url, signal }) {
  let ended, id = ""; const done = new Promise((ok, bad) => { ended = { ok, bad }; }); done.catch(() => {});
  const s = new Server(bin, env, { on: (m, p) => { if (m === "account/login/completed" && (!p.loginId || !id || p.loginId === id)) p.success ? ended.ok() : ended.bad(new Trouble("other", p.error || "OpenAI refused it.")); } }); s.over = (t) => ended.bad(new Trouble("other", t));
  const stop = () => { if (id) s.write({ id: ++s.n, method: "account/login/cancel", params: { loginId: id } }); ended.bad(new Trouble("stop", "Stopped.")); }; signal.addEventListener("abort", stop);
  try { await s.hello(); const r = await s.ask("account/login/start", { type: "chatgpt" }); id = r.loginId || ""; if (!/^https:\/\//.test(r.authUrl || "")) throw new Trouble("other", "codex gave no page to sign in."); if (!signal.aborted) url(r.authUrl); await done; } finally { signal.removeEventListener("abort", stop); setTimeout(() => s.close(), 200); }
}
async function signOut(bin, env) { const r = await run(bin, ["logout"], { env }); if (r.code) throw new Trouble("other", oneLine(r.err || r.out) || "codex did not sign out."); }

/** His connectors of Codex stay off here: their names, as options. (A name Codex doesn't know makes it refuse to start, so it is asked.) */
async function connectors(bin, env) {
  const r = await run(bin, ["mcp", "list", "--json"], { env }); let l = []; try { l = JSON.parse(r.out); } catch { /* none */ } if (!Array.isArray(l) || !l.length) return []; const q = (t) => JSON.stringify(String(t));
  return ["-c", `mcp_servers={ ${l.filter((x) => x?.name).map((x) => `${q(x.name)} = { enabled = false, ${x.transport?.url ? `url = ${q(x.transport.url)}` : `command = ${q(x.transport?.command || "true")}`} }`).join(", ")} }`];
}
const SYSTEM = "You help another assistant inside the app Kural. You get one task and maybe some files as copies. You can't see the user's project or computer and can't ask back: do the task with what is here, and say in one sentence what you assumed. Answer short and plain.";
const PICTURE = "Make the picture with your image generation tool. Don't draw it as code or SVG, and don't only describe it. Afterwards say in one sentence what it shows.";
/** o: {dir: an empty folder with copies of the files, task, kind, files: [{name, path, picture, text}], signal, limits(l)} -> {text, pics: [{data} | {path}]} */
async function ask(bin, env, { dir, task, kind, files = [], signal, limits = () => {} }) {
  const said = new Map(), pics = []; let end; const over = new Promise((ok, bad) => { end = { ok, bad }; }); over.catch(() => {}); let bad = null, thread = "", turn = "";
  const on = (m, p) => {
    if (m === "item/agentMessage/delta") said.set(p.itemId, (said.get(p.itemId) || "") + (p.delta || "")); else if (m === "account/rateLimits/updated") limits(limitsOf(p.rateLimits)); else if (m === "error" && !p.willRetry) bad = wrong(p.error);
    else if (m === "item/completed") { const i = p.item || {}; if (i.type === "agentMessage") said.set(i.id, i.text || said.get(i.id) || ""); if (i.type === "imageGeneration") { if (i.failure) bad = i.failure.type === "usageLimitExceeded" ? new Trouble("limit", "ChatGPT’s limit for pictures is used up.", { until: (i.failure.resetsAt || 0) * 1000 }) : new Trouble("other", "ChatGPT could not make the picture."); else if (i.result) pics.push({ data: i.result.replace(/^data:[^,]*,/, "") }); else if (i.savedPath) pics.push({ path: i.savedPath }); } }
    else if (m === "turn/completed") { const t = p.turn || {}; if (t.status === "failed" || (bad && !pics.length)) end.bad(bad || wrong(t.error)); else end.ok(); }
  };
  const off = await connectors(bin, env); if (signal.aborted) throw new Trouble("stop", "Stopped."); const s = new Server(bin, env, { cwd: dir, off, on }); s.over = (t) => end.bad(new Trouble("other", `ChatGPT stopped: ${t}`));
  const stop = () => { if (turn) s.write({ id: ++s.n, method: "turn/interrupt", params: { threadId: thread, turnId: turn } }); end.bad(new Trouble("stop", "Stopped.")); setTimeout(() => s.close(), 300); }; signal.addEventListener("abort", stop);
  try {
    await s.hello(); thread = (await s.ask("thread/start", { cwd: dir, approvalPolicy: "never", sandbox: "read-only", ephemeral: true, developerInstructions: SYSTEM }, 60000)).thread.id; if (signal.aborted) throw new Trouble("stop", "Stopped.");
    const texts = files.filter((f) => !f.picture).map((f) => `<file name=${JSON.stringify(f.name)}>\n${f.text}\n</file>`), names = files.filter((f) => f.picture).map((f) => f.name);
    const text = [task, kind === "picture" ? PICTURE : "", names.length ? `The pictures with this message, in this order: ${names.join(", ")}.` : "", ...texts].filter(Boolean).join("\n\n");
    turn = (await s.ask("turn/start", { threadId: thread, input: [{ type: "text", text }, ...files.filter((f) => f.picture).map((f) => ({ type: "localImage", path: f.path }))] }, 60000)).turn?.id || ""; await over; return { text: [...said.values()].filter(Boolean).join("\n\n").trim(), pics };
  } catch (e) { throw e instanceof Trouble ? e : new Trouble("other", e.message); } finally { signal.removeEventListener("abort", stop); if (!signal.aborted) s.close(); }
}
// OpenAI's own installer (github.com/openai/codex), only after a click on "Add"
const INSTALL = { unix: "curl -fsSL https://chatgpt.com/codex/install.sh | sh", win: "irm https://chatgpt.com/codex/install.ps1 | iex", url: "https://chatgpt.com/codex/install", hosts: ["chatgpt.com", "openai.com"], sh: "sh", env: { CODEX_NON_INTERACTIVE: "1" } };
// (0.180: the first one that was looked at with `isolatedDynamicTools`, which a chat needs: ../chatgpt/process.js)
module.exports = { check, signIn, signOut, ask, INSTALL, OLDEST: "0.180.0", Server, wrong, limitsOf, test: { limitsOf, wrong, flags, modelsOf } };
