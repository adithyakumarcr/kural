// What stops the chats that run on ChatGPT, with the same outside as ../claude/account.js: one sentence with one button above the box, only in those chats
// (state.faults with ai: "codex"). How his account stands comes from ../ai (state.ais.codex), which asks OpenAI's program; Kural never reads its login.
const net = require("net"), { wrong } = require("../ai/codex"), clock = (t) => new Date(t).toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" }), day = (t) => (new Date(t).toDateString() === new Date().toDateString() ? `at ${clock(t)}` : t - Date.now() < 6 * 864e5 ? `on ${new Date(t).toLocaleDateString("en-GB", { weekday: "long" })}, ${clock(t)}` : `on ${new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}`);
const NET = /^\[(httpConnectionFailed|responseStreamConnectionFailed|responseStreamDisconnected)\]|ENOTFOUND|EAI_AGAIN|ECONN|ENETUNREACH|ETIMEDOUT|error sending request|dns error|network/i, NOT_HIS = /model.{0,120}(is not supported|does not exist|not found|not have access)|not have access to.{0,20}model/i, BUSY = /^\[(serverOverloaded|internalServerError|rateLimitExceeded|responseTooManyFailedAttempts|\w+ (429|5\d\d))/;

/** release(): what waited may go on. uses(): is there a chat on ChatGPT at all? waits(): does one wait? */
module.exports = (ctx, { release, stopChat, uses, waits }) => {
  const opt = ctx.options.chatgpt || {}, A = () => ctx.areas.ai, s = () => ctx.S.ais?.codex || { state: "missing" }; let off = false, away = false, slowOne = null, limit = null, was = "", timer = null, looking = false, act = null;
  const hours = () => !!limit?.until && limit.until - limit.at <= 6 * 36e5;      // the short limit: afterwards it goes on by itself. The week's asks first
  const full = () => { const f = s().full; if (f && !limit) limit = { until: f.until, at: Date.now() }; if (!f && limit?.mine) limit = null; /* he looked himself: nothing to ask */ if (!f && limit && !limit.ask) { const late = Date.now() - (limit.until || Date.now()); if (waits() && limit.until && (late > 10 * 60000 || !hours())) limit.ask = true; else limit = null; } return limit; };
  const gone = () => s().state === "missing" && (!s().job || s().job.bad);      // he may install it himself: looked for like Claude (../claude/account.js)
  /** "" or the id of what stops him now. */
  function blocked() { const x = s(); if (["missing", "old", "out", "bad"].includes(x.state)) return "codex"; if (away) return "codex-offline"; return full() ? "codex-limit" : ""; }
  function fault() {
    const x = s(), b = blocked(), f = (o, run) => { act = run; return { tone: "wait", ai: "codex", ...o }; }, add = () => A().handlers["ai.add"]({ ai: "codex" });
    if (b === "codex" && x.job && !x.job.bad) return f({ id: b, tone: "grey", t: x.job.what === "in" || /sign/i.test(x.job.t) ? "Waiting for your browser." : x.job.t || "Adding ChatGPT", button: "Cancel" }, () => A().handlers["ai.cancel"]({ ai: "codex" }));
    if (b === "codex") return x.state === "missing" ? f({ id: b, t: "ChatGPT isn’t on this computer.", button: "Add" }, add) : x.state === "old" ? f({ id: b, t: "ChatGPT’s program is too old for this Kural.", button: "Update", raw: x.t }, add) : x.state === "out" ? f({ id: b, t: "ChatGPT needs you to sign in.", button: "Sign in", ...(x.job?.bad ? { raw: x.job.t } : {}) }, add) : f({ id: b, t: "ChatGPT’s program doesn’t start.", button: "Look again", raw: x.t }, () => A().look("codex"));
    if (b === "codex-offline") return f({ id: b, tone: "grey", t: "No internet. Kural continues when you are back." }, null);
    if (b === "codex-limit") return limit.ask ? f({ id: b, t: "ChatGPT’s limit is free again. Continue?", button: "Continue" }, () => { limit = null; draw(); }) : f({ id: b, t: `ChatGPT’s limit is used up.${!limit.until ? "" : hours() ? ` Kural continues at ${clock(limit.until)}.` : ` Free again ${day(limit.until)}.`}`, button: "Look again", ...(limit.until ? { until: limit.until } : {}), ...(hours() ? { self: true } : {}) }, () => { limit.mine = true; return A().heard.again("codex").finally(() => { if (limit) limit.mine = false; }); });
    return slowOne ? f({ id: "codex-slow", tone: "grey", chat: slowOne.chat, t: slowOne.net ? "No internet. Kural keeps trying." : "ChatGPT is slow right now. Kural keeps trying.", button: "Stop" }, () => stopChat(slowOne?.chat)) : null;
  }
  function draw() {
    if (off) return; const b = blocked(), f = uses() ? fault() : null, l = [...ctx.S.faults.filter((x) => x.ai !== "codex"), ...(f ? [f] : [])]; if (JSON.stringify(l) !== JSON.stringify(ctx.S.faults)) ctx.set("faults", l); clearInterval(timer); if (b === "codex-offline" || b === "codex-limit" || (f && gone())) { timer = setInterval(watch, opt.poll || (gone() ? 5000 : 15000)); timer.unref?.(); }
    const now = s().state === "look" ? "look" : b; if (was && !now) setTimeout(() => !off && release(), 0); was = now;
  }
  const reach = opt.reach || (() => new Promise((done) => { let h = "chatgpt.com", p = 443; try { const u = new URL(process.env.HTTPS_PROXY || process.env.https_proxy || ""); h = u.hostname; p = +u.port || 80; } catch { /* no proxy */ } const c = net.connect({ host: h, port: p, timeout: 5000 }), end = (v) => { c.destroy(); done(v); }; c.on("connect", () => end(true)); c.on("error", () => end(false)); c.on("timeout", () => end(false)); }));
  /** Every few seconds, not one long timer: the laptop may sleep over it. */
  async function watch() { if (looking || off) return; looking = true; try { if (away && (await reach())) away = false; else if (limit && !limit.ask && (limit.until || limit.at + 18e5) <= Date.now()) await A().look("codex"); else if (gone() && A().program("codex").bin) await A().look("codex"); } catch (e) { ctx.log(`chatgpt: ${e.message}`); } finally { looking = false; } draw(); }
  return {
    blocked, draw, usage: (m) => A().heard.limits("codex", require("../ai/codex").limitsOf(m.codex)), program: () => A()?.program("codex") || { bin: "" }, models: () => s().models || [], more: () => s().more || [], known: () => s().state !== "look", t: () => ctx.S.faults.find((f) => f.ai === "codex")?.t || fault()?.t || "ChatGPT can’t be used just now.",
    /** An answer failed. As in ../claude/account.js. text: "[codexErrorInfo] words" (process.js). */
    failed(text) {
      const raw = String(text || "").slice(0, 600), code = /^\[(\w+)[^\]]*\] /.exec(raw)?.[1] || "", said = raw.replace(/^\[[^\]]*\] /, ""), k = wrong({ message: said, codexErrorInfo: code || null }).kind; slowOne = null;
      if (k === "limit") { limit = null; A().heard.refused("codex"); draw(); return { why: "limit", t: this.t(), held: true, until: limit?.until || Date.now() + 18e5 }; } if (k === "login") { A().heard.out("codex"); draw(); return { why: "login", t: "ChatGPT needs you to sign in.", held: true }; }
      if (NET.test(raw)) { away = true; draw(); return { why: "error", t: "No internet. Kural continues when you are back.", held: true }; } draw(); if (BUSY.test(raw)) return { why: "error", t: "ChatGPT doesn’t answer. Your message is kept.", raw: said }; if (code === "modelNotFound" || NOT_HIS.test(said)) return { why: "model", t: "Your account doesn’t have this model.", raw: said };
      return { why: "error", t: said ? `ChatGPT stopped: ${said.split("\n")[0].slice(0, 200)}` : "ChatGPT stopped by itself.", raw: said };
    },
    asks: () => blocked() === "codex-limit" && !!limit.ask, yes() { limit = null; draw(); },
    ok() { slowOne = null; away = false; limit = null; A().heard.works("codex"); draw(); }, slow(chat, m) { slowOne = { chat, net: m.error_status == null }; draw(); }, quick(chat) { if (slowOne?.chat === chat) { slowOne = null; draw(); } }, check: async () => { await A()?.look("codex"); },
    act(id) { if (!ctx.S.faults.some((f) => f.id === id && f.ai === "codex") || !act) return false; Promise.resolve().then(act).catch((e) => ctx.log(`chatgpt ${id}: ${e.stack}`)); return true; }, stop() { off = true; clearInterval(timer); },
  };
};
