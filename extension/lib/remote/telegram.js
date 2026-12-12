// Telegram's Bot API for Kural Remote (no vscode): outbound HTTPS only, long-polling, nothing listens on this computer.
// Telegram's addresses contain the bot's token (https://api.telegram.org/bot<token>/<method>), so an address, a
// fetch error's own text or a response is never logged or put into an error message: errors name the method and the
// code only.

const HOST = "https://api.telegram.org";
const MAX_BODY = 1 << 20;
const MAX_FILE = 20 * 1024 * 1024;   // Telegram's own limit for files a bot downloads
const FATAL = new Set([401, 403, 404]);

class TelegramError extends Error {
  constructor(method, code, description = "", retryAfter = 0) {
    super(`Telegram ${method}: ${code || "network"}${description ? ` (${description})` : ""}`);
    Object.assign(this, { method, code, description, retryAfter });
  }
}

// digits, a colon, then 30 or more letters, digits, _ or -.
const validToken = (t) => /^\d{5,15}:[A-Za-z0-9_-]{30,80}$/.test(String(t || "").trim());

// The API's address: Telegram's, or a stand-in on this computer (KURAL_TELEGRAM_API, for trying Kural against
// test/fake-telegram.js). Anything that isn't 127.0.0.1 or localhost is ignored: an environment variable must not be
// able to send your token elsewhere.
function apiBase(env = process.env, log = () => {}) {
  const v = env.KURAL_TELEGRAM_API;
  if (!v) return HOST;
  try {
    const u = new URL(v);
    if (/^https?:$/.test(u.protocol) && ["127.0.0.1", "localhost", "[::1]"].includes(u.hostname)) return v.replace(/\/+$/, "");
  } catch { /* below */ }
  log("Kural Remote: KURAL_TELEGRAM_API ignored (only 127.0.0.1 or localhost)");
  return HOST;
}

const sleep = (ms, signal) => new Promise((resolve) => {
  if (signal && signal.aborted) return resolve();
  const t = setTimeout(done, ms);
  function done() { clearTimeout(t); if (signal) signal.removeEventListener("abort", done); resolve(); }
  if (signal) signal.addEventListener("abort", done, { once: true });
});

class Telegram {
  constructor({ token, base = apiBase(), log = () => {}, fetchImpl = fetch } = {}) {
    if (!validToken(token)) throw new TelegramError("setup", 0, "that isn't a bot token");
    // (Private fields: the token isn't printed when the object is logged or inspected.)
    this.#token = String(token).trim();
    this.base = base; this.log = log; this.fetch = fetchImpl;
  }
  #token;
  scrub(s) { return String(s || "").split(this.#token).join("[token]").split(this.#token.split(":")[1]).join("[token]").slice(0, 200); }

  // → { result, date } (date: Telegram's clock, from the response's Date header). Throws TelegramError.
  async request(method, params = {}, { timeoutMs = 15000, signal } = {}) {
    const timeout = AbortSignal.timeout(timeoutMs);
    const sig = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let res;
    try {
      res = await this.fetch(`${this.base}/bot${this.#token}/${method}`, {
        method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(params), signal: sig, redirect: "error" });
    } catch (e) {
      throw new TelegramError(method, 0, signal && signal.aborted ? "stopped" : timeout.aborted ? "timed out" : "network");
    }
    let text;
    try { text = (await readCapped(res, MAX_BODY, sig)).toString("utf8"); } catch (e) { throw new TelegramError(method, res.status, e.message === "too big" ? "answer too big" : "network"); }
    let body = null;
    try { body = JSON.parse(text); } catch { /* below */ }
    if (!body || typeof body !== "object") throw new TelegramError(method, res.status, "not JSON");
    if (!body.ok) {
      const retry = body.parameters && Number(body.parameters.retry_after);
      throw new TelegramError(method, body.error_code || res.status, this.scrub(body.description), Number.isFinite(retry) ? retry : 0);
    }
    const date = Date.parse(res.headers.get("date") || "");
    return { result: body.result, date: Number.isFinite(date) ? date : Date.now() };
  }
  async call(method, params, opts) { return (await this.request(method, params, opts)).result; }

  // A file someone sent the bot (a photo, a document): getFile, then its bytes from Telegram's file address (which has
  // the token in it, like every address here). → Buffer. At most max bytes (Telegram's limit for bots is 20 MB).
  async download(fileId, { max = MAX_FILE, timeoutMs = 60000, signal } = {}) {
    const info = await this.call("getFile", { file_id: String(fileId) }, { signal });
    const filePath = info && info.file_path;
    if (typeof filePath !== "string" || !/^[\w./-]{1,256}$/.test(filePath) || filePath.split("/").includes("..")) throw new TelegramError("getFile", 0, "no usable file path");
    if (info.file_size && info.file_size > max) throw new TelegramError("getFile", 0, "file too big");
    const timeout = AbortSignal.timeout(timeoutMs);
    const sig = signal ? AbortSignal.any([signal, timeout]) : timeout;
    let res;
    try { res = await this.fetch(`${this.base}/file/bot${this.#token}/${filePath}`, { signal: sig, redirect: "error" }); }
    catch { throw new TelegramError("download", 0, timeout.aborted ? "timed out" : "network"); }
    if (!res.ok) throw new TelegramError("download", res.status);
    try { return await readCapped(res, max, sig); }
    catch (e) { throw new TelegramError("download", res.status, e.message === "too big" ? "file too big" : "network"); }
  }

  // getUpdates in a loop until signal: onBatch(updates, serverNow) for each answer (also an empty one). Network trouble
  // backs off 1 s to 60 s; 429 waits what Telegram says. onError(e) → false stops the loop (its default: 401, 403, 404).
  async poll({ offset = 0, signal, onBatch, onError = (e) => !FATAL.has(e.code), timeout = 50 } = {}) {
    let backoff = 1000;
    while (!(signal && signal.aborted)) {
      try {
        const { result, date } = await this.request("getUpdates", { offset, timeout, allowed_updates: ["message", "callback_query"] },
          { timeoutMs: (timeout + 15) * 1000, signal });
        backoff = 1000;
        const list = Array.isArray(result) ? result : [];
        for (const u of list) if (Number.isSafeInteger(u.update_id) && u.update_id >= offset) offset = u.update_id + 1;
        await onBatch(list, date, offset);
      } catch (e) {
        if (signal && signal.aborted) break;
        const err = e instanceof TelegramError ? e : new TelegramError("getUpdates", 0, "failed");
        if ((await onError(err)) === false) return err;
        const wait = err.code === 429 ? Math.max(1, err.retryAfter || 1) * 1000 : err.code === 409 ? 3000 : backoff;
        if (err.code !== 429 && err.code !== 409) backoff = Math.min(backoff * 2, 60000);
        this.log(`Kural Remote: ${err.message}; trying again in ${Math.round(wait / 1000)} s`);
        await sleep(wait, signal);
      }
    }
    return null;
  }
}

// A response's bytes, refusing more than max (a stand-in or a proxy that answers endlessly). → Buffer.
async function readCapped(res, max, signal) {
  if (!res.body || !res.body.getReader) { const b = Buffer.from(await res.arrayBuffer()); if (b.length > max) throw new Error("too big"); return b; }
  const reader = res.body.getReader(), parts = [];
  let size = 0;
  for (;;) {
    if (signal && signal.aborted) { reader.cancel().catch(() => {}); throw new Error("stopped"); }
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) { reader.cancel().catch(() => {}); throw new Error("too big"); }
    parts.push(Buffer.from(value));
  }
  return Buffer.concat(parts);
}

module.exports = { Telegram, TelegramError, validToken, apiBase, sleep, HOST, MAX_FILE };
