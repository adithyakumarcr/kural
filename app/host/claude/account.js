// The user's Claude Code: is it there, new enough, signed in; how much of the plan is used; and everything that stops Kural from
// working, as one sentence with one button (state.faults). Kural starts his own program and never reads or stores its login.
const fs = require("fs"), os = require("os"), net = require("net"), path = require("path"), { spawn, run: runs, end } = require("./kids"), { installer, fault: saidBy } = require("../core/installer"), { held, HELD } = require("../core/hold");
const { findClaude, askShell, cleanEnv, bash, NEEDS, WIN } = require("./find"), { settled } = require("../core/path"), { killTree } = require("./killtree"), files = require("../core/files"), { Claude } = require("./process");
const OLDEST = "2.1.0", BASIC = [{ id: "opus", name: "Opus" }, { id: "sonnet", name: "Sonnet" }, { id: "haiku", name: "Haiku" }];
const older = (a, b) => { const x = a.split(".").map(Number), y = b.split(".").map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) < (y[i] || 0); return false; };
const clock = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }), day = (t) => `${new Date(t).toLocaleDateString("en-GB", { weekday: "long" })}, ${clock(t)}`;

/** What went wrong, from the words of Claude Code: login | limit | plan | blocked | offline | busy | "" */
function kindOf(text) {
  const t = String(text || "");
  if (/usage limit|hit your .{0,30}limit|limit reached|out of (extra )?usage/i.test(t)) return "limit";
  if (/not logged in|\/login|invalid api key|oauth|authentication|\b401\b/i.test(t)) return "login";
  if (/does not include|credit balance|no claude code|\b403\b/i.test(t)) return "plan";
  if (/certificate|self.signed|CERT_/i.test(t)) return "blocked";
  if (/ENOTFOUND|EAI_AGAIN|ECONNREFUSED|ECONNRESET|ENETUNREACH|EHOSTUNREACH|ETIMEDOUT|connection error|unable to connect|fetch failed|network/i.test(t)) return "offline";
  if (/overloaded|\b(429|500|502|503|529)\b|internal server error/i.test(t)) return "busy";
  return "";
}
/** rate_limit_event -> {session, week: {used, resets}, refused, until, long: it is the week's limit} */
function usageOf(m) {
  const i = m?.rate_limit_info; if (!i) return null; const w = i.unifiedWindows || {}, one = (x) => x && typeof x.utilization === "number" ? { used: Math.min(100, Math.round(x.utilization * 100)), resets: x.resetsAt ? x.resetsAt * 1000 : 0 } : null;
  const s = one(w.five_hour) || (/^five/.test(i.rateLimitType || "") ? one(i) : null), k = one(w.seven_day) || (/^seven/.test(i.rateLimitType || "") ? one(i) : null);
  return { session: s, week: k, refused: i.status === "rejected", until: i.resetsAt ? i.resetsAt * 1000 : 0, long: /^seven/.test(i.rateLimitType || "") };
}
/** The windows of a limit as they are now: one that is over is empty again, also when nobody has said a new number since. */
const fresh = (l, now = Date.now()) => Object.fromEntries(Object.entries(l || {}).map(([k, w]) => [k, w?.resets && w.resets <= now ? { used: 0, resets: 0 } : w]));
const RANK = ["claude", "login", "limit", "offline", "slow"], STOPS = new Set(["claude", "login", "limit", "offline"]);

/** release(now): what stopped the chats is over. now: it is the limit itself, or he said "Continue now"; not only an answer of another one that worked. */
module.exports = (ctx, { release, stopChat }) => {
  const T = process.env, opt = { ...(T.KURAL_TEST_COPY && T.KURAL_TEST_CLAUDE_INSTALL ? { install: ["/bin/sh", ["-c", T.KURAL_TEST_CLAUDE_INSTALL]] } : {}), ...ctx.options.claude }, bin = () => findClaude(opt.bin), env = () => cleanEnv(opt.env), saved = path.join(ctx.data, "claude.json"), acts = {}; let off = false, checking = null, working = false, login = null, tries = 0, limit = null;
  const every = {}, repeat = (k, ms, f) => { clearInterval(every[k]); if (ms) { every[k] = setInterval(f, ms); every[k].unref?.(); } };
  if (files.readJson(saved, true)?.models) ctx.S.claude.had = true;      // he has worked with it here: a failure of it doesn’t take his new chats to ChatGPT (ui/src/core/ais.js)
  const run = (args, ms = 15000) => { const b = bin(); return b ? runs(b, args, { cwd: os.tmpdir(), env: env(), ms }) : Promise.resolve({ code: 1, out: "", err: "missing" }); };
  /** His own Claude Code, in a test copy: it is neither updated nor signed in or out. */
  const his = () => held(bin(), findClaude(""));

  // ---------- faults
  function fault(id, f, act, now = false) {
    if (off) return; const l = ctx.S.faults.filter((x) => x.id !== id), was = ctx.S.faults.find((x) => x.id === id); acts[id] = f ? act : null;
    if (f) { const now = { id, tone: "wait", ...f }; if (JSON.stringify(was) === JSON.stringify(now)) return; l.push(now); } else if (!was) return;
    const rank = (x) => { const n = RANK.indexOf(x.id); return n < 0 ? 99 : n; };
    ctx.set("faults", l.sort((a, b) => rank(a) - rank(b))); if (!f) { repeat(id, 0); if (STOPS.has(id) && !blocked()) release(now); }
  }
  const has = (id) => ctx.S.faults.some((f) => f.id === id), blocked = () => ctx.S.faults.find((f) => STOPS.has(f.id))?.id || "";
  const claude = (o) => { const n = { ...ctx.S.claude, ...o }; if (JSON.stringify(n) !== JSON.stringify(ctx.S.claude)) ctx.set("claude", n); };

  function missing() {
    claude({ state: "missing", version: "", t: "" });
    fault("claude", { t: "Kural works with Claude Code. It isn’t on this computer.", button: "Install" }, install); waits(bin);
  }
  /** He may put it there himself, in a terminal: Kural goes on by itself then. Too old, or it doesn't start: when its file is another one (nothing is started to see that). */
  const waits = (there) => repeat("claude", opt.poll || 5000, () => { if (there()) check(); }), its = () => { try { const f = bin(), s = fs.statSync(f); return `${f} ${s.size} ${s.mtimeMs}`; } catch { return ""; } }, mended = (was = its()) => waits(() => its() !== was);
  function tooOld(version, t = "") { claude({ state: "old", version }); fault("claude", { t: "Claude Code is too old for this Kural.", button: "Update", raw: t || `Claude Code ${version}. Kural needs ${OLDEST} or newer.` }, update); mended(); }
  let poor = null;      // his account has no paid plan: what Claude Code said about it
  function out(raw = "") {
    poor = null; claude({ state: "out" }); if (login) return; fault("login", { t: "Claude needs you to sign in.", button: "Sign in", ...(raw ? { raw } : {}) }, signIn);
    repeat("login", opt.poll || 20000, async () => { if (!login && has("login") && (await auth())?.loggedIn) check(); });      // he may sign in in a terminal
  }
  /** Signed in, but without a paid plan. Another account, or the same one with a plan by now (told apart by what Claude Code says about it), and the chats go on. */
  function noPlan(raw) {
    poor = raw || " "; if (login) return; const was = `${ctx.S.claude.who} ${ctx.S.claude.plan}`; fault("login", { t: "This account has no Claude Code. It needs a paid plan.", button: "Use another account", raw }, signIn);
    repeat("login", opt.poll || 20000, async () => { const a = !login && has("login") && (await auth()); if (a?.loggedIn && `${a.email || ""} ${planOf(a)}` !== was) { poor = null; check(); } });
  }

  /** What was used up belongs to the account that is gone. */
  function forget() { ctx.set("usage", null); keepUsage(); if (has("limit")) { fs.rmSync(limitFile, { force: true }); fault("limit", null); } }

  // ---------- the check
  const auth = async () => { const r = await run(["auth", "status", "--json"]); try { const j = JSON.parse(r.out.trim()); return typeof j.loggedIn === "boolean" ? j : null; } catch { return null; } };
  const planOf = (a) => (a?.subscriptionType ? a.subscriptionType[0].toUpperCase() + a.subscriptionType.slice(1) : a?.authMethod && /api_?key/i.test(a.authMethod) ? "API key" : "");
  /** The first one is the one that answers a chat without a model: Claude's own default, if it says which that is. */
  const modelsOf = (r) => {
    const OURS = /\b(opus|sonnet|haiku|fable)\b/i, d = (r?.models || []).find((m) => m.value === "default") || {}, usual = [d.resolvedModel, d.description, d.displayName].map((t) => OURS.exec(t || "")?.[1].toLowerCase()).find(Boolean);
    const l = (r?.models || []).filter((m) => /^(opus|sonnet|haiku|fable)$/.test(m.value)).map((m) => ({ id: m.value, name: m.displayName || m.value, s: m.description || "" })); return l.length ? l.sort((a, b) => (b.id === usual) - (a.id === usual)) : null;
  };
  /** What Claude is asked for: the model of the chat, or "" (its default) when his Claude doesn't have that one any more. */
  const modelFor = (id) => { const l = ctx.S.claude.models; return !l.length || l === BASIC || l.some((m) => m.id === id) ? id : ""; };
  /** The models of his Claude Code, from its answer to `initialize`. No request to Claude. */
  const models = () => new Promise((done) => {
    const p = new Claude({ bin: bin(), cwd: os.tmpdir(), tmp: path.join(ctx.data, "claude-tmp", "look"), model: "haiku", safe: true, env: opt.env }, { exit: () => done(null) }).start();
    p.ask({ subtype: "initialize" }, 15000).then((r) => { p.kill(); done(modelsOf(r)); });
  });
  const check = () => (working ? Promise.resolve() : (checking ||= look().finally(() => { checking = null; })));      // not while it is installed or updated: its line would become a button for a second one
  async function look() {
    await settled();        // (the PATH of his terminal: nvm, Homebrew. Claude’s own hooks and servers need it too)
    if (!bin()) { await askShell(); if (!bin()) return missing(); }
    const v = await run(["--version"], 30000), version = /(\d+\.\d+\.\d+)/.exec(v.out)?.[1] || ""; if (off) return;
    if (!version) { claude({ state: "missing", version: "" }); fault("claude", { t: "Claude Code doesn’t start.", button: "Try again", raw: (v.err || v.out).slice(-600) }, check); return mended(); }
    if (older(version, OLDEST)) return tooOld(version); if (WIN && !bash()) { claude({ state: "missing", version }); fault("claude", { t: NEEDS, button: "Try again" }, check); return waits(bash); }
    const a = await auth(); if (off) return; if (a?.loggedIn === false) { claude({ version }); out(); return fault("claude", null); }
    const plan = planOf(a);
    if (ctx.S.claude.who && a?.email && a.email !== ctx.S.claude.who) forget();
    claude({ state: "ok", version, who: a?.email || "", plan, t: "", ...(a?.loggedIn ? { had: true } : {}), models: ctx.S.claude.models.length ? ctx.S.claude.models : BASIC }); fault("claude", null); if (a && !poor) fault("login", null); knows();
    const key = `${version} ${plan} first`, old = files.readJson(saved, true); let l = old?.key === key ? old.models : null; if (!l && (l = await models()) && !off) files.writeJson(saved, { key, models: l }); if (l && !off) claude({ models: l });
  }

  // ---------- the buttons
  /** Runs something that takes a while and says how long, in the fault's own line. */
  async function busy(id, words, start, ms) {
    working = true; repeat(id, 0); const t0 = Date.now(), p = start(), out = [], say = () => fault(id, { tone: "grey", t: `${words}, ${Math.round((Date.now() - t0) / 1000)} s` }); say(); const t = setInterval(say, 5000), long = setTimeout(() => end(p), ms); for (const s of [p.stdout, p.stderr]) s?.on("data", (d) => out.push(String(d)));
    const code = await new Promise((r) => { p.on("error", (e) => { out.push(e.message); r(1); }); p.on("close", r); }); clearInterval(t); clearTimeout(long); working = false; return { code, raw: out.join("").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").trim().slice(-1200) };
  }
  // Anthropic's own installer (code.claude.com/docs/en/setup), only after a click on "Install"
  const INSTALL = { url: "https://claude.ai/install", hosts: ["claude.ai", "claude.com", "anthropic.com"] };
  async function install() {
    if (held(opt.install)) return fault("claude", { t: HELD, button: "Try again" }, install);
    const r = await busy("claude", "Installing Claude Code", () => (opt.install ? spawn(...opt.install, { cwd: os.tmpdir(), env: env(), stdio: ["ignore", "pipe", "pipe"] }) : installer(INSTALL, env())), 600000); await askShell();
    if (bin()) return check(); const why = saidBy(r.raw), net = !why && (/curl: \((5|6|7|28)\)/.test(r.raw) || kindOf(r.raw) === "offline" || !(await reach())); if (off) return; if (bin()) return check();
    fault("claude", { t: net ? "No connection to claude.ai, so Claude Code was not installed. Check the internet." : why || "Claude Code could not be installed.", button: "Try again", raw: r.raw }, install); waits(bin);
  }
  async function update() {
    if (his()) return fault("claude", { t: HELD, button: "Try again" }, update); const e = env(); delete e.DISABLE_AUTOUPDATER; const r = await busy("claude", "Updating Claude Code", () => spawn(bin(), ["update"], { cwd: os.tmpdir(), env: e, stdio: ["ignore", "pipe", "pipe"] }), 300000); await check();
    if (has("claude")) fault("claude", { t: "Claude Code could not update itself. Update it the way you installed it.", button: "Try again", raw: r.raw }, update);
  }
  /** Claude Code's own sign-in: it opens the browser and waits. Kural only starts it and hears how it ended. */
  async function signIn() {
    if (login) return; if (his()) return fault("login", { t: HELD, button: "Sign in" }, signIn); const p = (login = spawn(bin(), ["auth", "login"], { browser: true, cwd: os.tmpdir(), env: env(), stdio: ["ignore", "pipe", "pipe"] })); let raw = "", stopped = false; for (const s of [p.stdout, p.stderr]) s.on("data", (d) => { raw = (raw + d).slice(-2000); });
    fault("login", { tone: "grey", t: "Waiting for your browser.", button: "Cancel" }, () => { stopped = true; end(p); }); const t = setTimeout(() => end(p), 600000), code = await new Promise((r) => { p.on("error", () => r(1)); p.on("close", r); }); clearTimeout(t); login = null; if (off) return;
    if (code === 0) { poor = null; await check(); } if (ctx.S.claude.state === "ok" && !has("login")) return; if (stopped) return poor ? noPlan(poor) : out(); fault("login", { t: "The sign-in didn’t work.", button: "Try again", raw: raw.replace(/https?:\S+/g, "(address)") }, signIn);
  }

  // ---------- limit, internet, slow
  const usageFile = path.join(ctx.data, "usage.json"), keepUsage = files.later(() => files.writeJson(usageFile, ctx.S.usage), 1000);
  function usage(m) {
    const u = usageOf(m); if (!u) return; const old = ctx.S.usage || {}, now = { session: u.session || old.session || null, week: u.week || old.week || null };
    if (JSON.stringify(now) !== JSON.stringify(ctx.S.usage)) { ctx.set("usage", now); keepUsage(); } if (u.refused) limit = { until: u.until, long: u.long }; ages();
  }
  /** What he reads at the top must not outlive its time: "Limit until 22:46" at 22:47. */
  function ages() { repeat("usage", Object.values(ctx.S.usage || {}).some((w) => w?.resets) ? opt.poll || 15000 : 0, () => { const now = fresh(ctx.S.usage); if (JSON.stringify(now) !== JSON.stringify(ctx.S.usage)) { ctx.set("usage", now); keepUsage(); ages(); } }); }
  const limitFile = path.join(ctx.data, "limit.json");
  function limited(raw) {
    const s = ctx.S.usage?.session, w = ctx.S.usage?.week, now = Date.now(); let { until = 0, long = false } = limit || {}; limit = null;
    if (!(until > now)) { if (w?.used >= 100 && w.resets > now) { until = w.resets; long = true; } else until = s?.resets > now ? s.resets : now + 30 * 60000; } if (until - now > 6 * 36e5) long = true;
    if (!has("limit")) tries++; /* a hundred agents that reach it together are one limit */ lasts(until, long, !long && tries < 3, raw); return until;
  }
  /** wait: it goes on by itself. Kept on disk: the limit does not end when Kural closes. */
  function lasts(until, long, wait, raw = "") {
    files.writeJson(limitFile, { until, long, wait }); const free = () => { fs.rmSync(limitFile, { force: true }); fault("limit", null, null, true); }, ask = () => fault("limit", { t: "Your limit is free again. Continue?", button: "Continue" }, free);
    fault("limit", { t: long ? `This week is used up. Free again on ${day(until)}.` : wait ? `Claude’s 5 hours are used up. Kural continues at ${clock(until)}.` : `Claude’s 5 hours are used up. Free again at ${clock(until)}.`, button: "Continue now", raw, until, ...(wait ? { self: true } : {}) }, free);
    // looked at every few seconds, not one long timer: the laptop may sleep over it. Then it asks instead of starting by itself
    const look = () => { const late = Date.now() - until; if (late < 0) return; if (!wait || late > 10 * 60000) { repeat("limit", 0); ask(); } else free(); }; repeat("limit", opt.poll || 15000, look); look();
  }
  let gap = 10000, lastOff = 0, first = null, knows = null; const known = new Promise((r) => (knows = r));       // known: can Claude work? (the list of models takes longer)
  /** Can this computer reach Claude? One connection, nothing is sent. */
  const reach = opt.reach || (() => new Promise((done) => { let h = "api.anthropic.com", p = 443; try { const u = new URL(process.env.HTTPS_PROXY || process.env.https_proxy || ""); h = u.hostname; p = +u.port || 80; } catch { /* no proxy */ } const s = net.connect({ host: h, port: p, timeout: 5000 }), end = (v) => { s.destroy(); done(v); }; s.on("connect", () => end(true)); s.on("error", () => end(false)); s.on("timeout", () => end(false)); }));
  function offline(raw) {
    const ago = Date.now() - lastOff; if (ago > 180000) gap = 10000; else if (ago > 5000 && !has("offline")) gap = Math.min(gap * 2, 120000); /* (many agents that notice it together are one time) */ lastOff = Date.now(); let looking = false;
    fault("offline", { tone: "grey", t: "No internet. Kural continues when you are back.", raw }); repeat("offline", opt.poll || gap, async () => { if (looking) return; looking = true; const ok = await reach(); looking = false; if (ok) fault("offline", null); });
  }
  /** After a start: chats still wait for something (review 17). What stops Claude is found out again; when nothing does, they go on. */
  async function again(any) {
    const l = files.readJson(limitFile, true); if (l?.until && (any || l.until > Date.now())) lasts(l.until, !!l.long, !!l.wait); else try { fs.rmSync(limitFile, { force: true }); } catch { /* somebody holds it: it is looked at again */ }; await Promise.race([first, known]); if (off || !any || blocked()) return; if (await reach()) { if (!off && !blocked()) release(); } else if (!off) offline("");
  }
  /** An answer failed. Returns {why, t, held, raw}: what the chat's stop line says, and whether it goes on by itself. */
  function failed(text) {
    const k = kindOf(text), raw = String(text || "").slice(0, 600);
    if (k === "limit") { const until = limited(raw); return { why: "limit", t: ctx.S.faults.find((f) => f.id === "limit")?.t, held: true, until }; }
    if (k === "login") { out(raw); return { why: "login", t: "Claude needs you to sign in.", held: true }; }
    if (k === "offline") { offline(raw); return { why: "error", t: "No internet. Kural continues when you are back.", held: true }; }
    if (k === "blocked") return { why: "error", t: "This network doesn’t let Kural reach Claude.", raw }; if (k === "plan") { noPlan(raw); return { why: "error", t: "This account has no Claude Code.", held: true, raw }; }
    if (k === "busy") return { why: "error", t: "Claude doesn’t answer. Your message is kept.", raw }; return { why: "error", t: raw ? `Claude stopped: ${raw.split("\n")[0].slice(0, 200)}` : "Claude stopped by itself.", raw };
  }
  return {
    /** "Continue" in a chat while his account has no plan: he may have one by now, so it is tried. */
    retry() { if (!poor || login) return false; poor = null; fault("login", null); return true; },
    /** What a chat starts. When the chosen one (KURAL_CLAUDE) is gone, it is still that one, never whichever `claude` is in PATH: a test copy would use the account of whoever tests. */
    program: () => bin() || opt.bin || process.env.KURAL_CLAUDE || "claude",
    bin, env: opt.env, blocked, check, failed, again, usage, tooOld, modelsOf, modelFor, signIn: () => { if (!login) signIn().catch((e) => ctx.log(`sign in: ${e.stack}`)); },
    /** Claude Code's own sign-out: his terminal is signed out with it. */
    async signOut() { if (his()) throw ctx.no("test", HELD); const r = await run(["auth", "logout"], 30000), a = await auth(); if (a?.loggedIn) throw ctx.no("signout", `Claude Code did not sign out. ${(r.err || r.out).trim().split("\n").pop().slice(0, 200)}`.trim()); fs.rmSync(saved, { force: true }); claude({ who: "", plan: "", had: false }); forget(); out(); },
    /** The week's limit is free again and Kural asks whether to go on. yes(): he does, in all his chats. */
    asks: () => blocked() === "limit" && ctx.S.faults.find((f) => f.id === "limit").button === "Continue", yes() { acts.limit(); },
    /** An answer worked: no limit, nothing slow. */
    ok() { tries = 0; fault("slow", null); if (has("limit")) { fs.rmSync(limitFile, { force: true }); fault("limit", null); } fault("offline", null); },
    slow(chat, m) { fault("slow", { tone: "grey", chat, t: m.error_status == null ? "No internet. Kural keeps trying." : "Claude is slow right now. Kural keeps trying.", button: "Stop" }, () => stopChat(chat)); },
    quick(chat) { if (ctx.S.faults.some((f) => f.id === "slow" && f.chat === chat)) fault("slow", null); },
    act(id) { const f = acts[id]; if (!f) return false; Promise.resolve().then(f).catch((e) => ctx.log(`fault ${id}: ${e.stack}`)); return true; },
    start() { const u = files.readJson(usageFile, true); if (u) { ctx.S.usage = fresh({ session: u.session || null, week: u.week || null }); ages(); } if (!opt.quiet) first = check().catch((e) => ctx.log(`check: ${e.stack}`)); },
    stop() { off = true; for (const k of Object.keys(every)) clearInterval(every[k]); keepUsage.now(); },
  };
};
Object.assign(module.exports, { kindOf, usageOf, fresh, older });
