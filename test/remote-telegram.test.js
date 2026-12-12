// Kural Remote's Telegram client (lib/remote/telegram.js) against the stand-in (test/fake-telegram.js): results, errors
// that never carry the token, size and time limits, the polling loop's waits, and the address override.
const assert = require("assert");
const util = require("util");
const { Telegram, TelegramError, validToken, apiBase } = require("../extension/lib/remote/telegram");
const { FakeTelegram, TOKEN } = require("./fake-telegram");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const SECRET_PART = TOKEN.split(":")[1];
const noToken = (s, where) => { assert.ok(!String(s).includes(SECRET_PART), `the token is in ${where}: ${s}`); };

(async () => {
  const fake = new FakeTelegram();
  const base = await fake.start();
  const logs = [];
  const tg = new Telegram({ token: TOKEN, base, log: (l) => logs.push(l) });

  await check("tokens: what one looks like", () => {
    assert.ok(validToken(TOKEN));
    for (const bad of ["", "123", "abc:def", "123456:short", `${TOKEN} extra`, "12345678:" + "a".repeat(29)]) assert.ok(!validToken(bad), bad);
    assert.throws(() => new Telegram({ token: "nope" }), TelegramError);
  });

  await check("a call gives Telegram's result and its clock", async () => {
    fake.setDate(Date.UTC(2026, 11, 12, 10, 0, 0));
    const { result, date } = await tg.request("getMe");
    assert.strictEqual(result.username, "test_home_bot");
    assert.strictEqual(date, Date.UTC(2026, 11, 12, 10, 0, 0));
    fake.setDate(null);
  });

  await check("errors: 401, 409, 429 with retry_after; none carries the token", async () => {
    fake.fail("getMe", 401, `Unauthorized for ${TOKEN}`);
    const e1 = await tg.call("getMe").catch((e) => e);
    assert.ok(e1 instanceof TelegramError); assert.strictEqual(e1.code, 401);
    noToken(e1.message, "the message"); noToken(e1.description, "the description"); noToken(util.inspect(e1), "the inspected error");
    fake.fail("getUpdates", 409, "Conflict: terminated by other getUpdates request");
    assert.strictEqual((await tg.call("getUpdates", {}).catch((e) => e)).code, 409);
    fake.fail("sendMessage", 429, "Too Many Requests", { retryAfter: 7 });
    const e3 = await tg.call("sendMessage", { chat_id: 1, text: "x" }).catch((e) => e);
    assert.strictEqual(e3.code, 429); assert.strictEqual(e3.retryAfter, 7);
  });

  await check("a wrong token: 401, and the address isn't in the error", async () => {
    const other = new Telegram({ token: "123456789:" + "b".repeat(35), base });
    const e = await other.call("getMe").catch((x) => x);
    assert.strictEqual(e.code, 401);
    assert.ok(!e.message.includes("b".repeat(35)));
  });

  await check("the client object doesn't show the token when it's logged", () => {
    noToken(util.inspect(tg, { depth: 5 }), "util.inspect"); noToken(JSON.stringify(tg), "JSON");
  });

  await check("network trouble: no address and no token in the error", async () => {
    const dead = new Telegram({ token: TOKEN, base: "http://127.0.0.1:9" });
    const e = await dead.call("getMe").catch((x) => x);
    assert.strictEqual(e.code, 0);
    noToken(e.message, "the network error"); assert.ok(!/127\.0\.0\.1/.test(e.message));
  });

  await check("an answer over 1 MB is refused; a hung request ends at its timeout", async () => {
    const big = new Telegram({ token: TOKEN, base, fetchImpl: async () => new Response("x".repeat((1 << 20) + 5), { status: 200 }) });
    assert.match((await big.call("getMe").catch((e) => e)).message, /too big/);
    const hung = new Telegram({ token: TOKEN, base, fetchImpl: (url, o) => new Promise((_, rej) => o.signal.addEventListener("abort", () => rej(new Error(`aborted ${url}`)))) });
    const t0 = Date.now();
    const e = await hung.call("getMe", {}, { timeoutMs: 200 }).catch((x) => x);
    assert.ok(Date.now() - t0 < 2000);
    assert.match(e.message, /timed out/); noToken(e.message, "the timeout error");
  });

  await check("poll: delivers updates in order, confirms them, and stops at once on abort", async () => {
    const got = [];
    const ctl = new AbortController();
    const loop = tg.poll({ offset: 0, signal: ctl.signal, timeout: 1, onBatch: async (list) => { got.push(...list.map((u) => u.message.text)); } });
    fake.message({ id: 1 }, "one"); fake.message({ id: 1 }, "two");
    await waitFor(() => got.length === 2);
    fake.message({ id: 1 }, "three");
    await waitFor(() => got.length === 3);
    assert.deepStrictEqual(got, ["one", "two", "three"]);
    const t0 = Date.now(); ctl.abort(); await loop;
    assert.ok(Date.now() - t0 < 1000);
    // (The next getUpdates confirmed what was delivered.)
    assert.ok(fake.methods("getUpdates").some((c) => c.params.offset > 1));
    const polls = fake.methods("getUpdates").filter((c) => "offset" in c.params);
    assert.ok(polls.length);
    for (const c of polls) assert.deepStrictEqual(c.params.allowed_updates, ["message", "callback_query"]);
  });

  await check("poll: waits retry_after on 429, stops on 401 unless told otherwise", async () => {
    fake.fail("getUpdates", 429, "Too Many Requests", { retryAfter: 1 });
    const ctl = new AbortController(), seen = [];
    const t0 = Date.now();
    let first = 0;
    const loop = tg.poll({ signal: ctl.signal, timeout: 0, onError: (e) => { seen.push(e.code); return true; }, onBatch: async () => { if (!first) first = Date.now(); ctl.abort(); } });
    await loop;
    assert.deepStrictEqual(seen, [429]);
    assert.ok(first - t0 >= 900, `waited ${first - t0} ms`);
    fake.fail("getUpdates", 401, "Unauthorized");
    const err = await tg.poll({ timeout: 0, onBatch: async () => {} });
    assert.strictEqual(err.code, 401);
  });

  await check("poll: network trouble backs off, and abort ends the wait", async () => {
    const dead = new Telegram({ token: TOKEN, base: "http://127.0.0.1:9", log: () => {} });
    const ctl = new AbortController(), codes = [];
    const loop = dead.poll({ signal: ctl.signal, timeout: 0, onBatch: async () => {}, onError: (e) => { codes.push(e.code); return true; } });
    await waitFor(() => codes.length >= 1);
    const t0 = Date.now(); ctl.abort(); await loop;
    assert.ok(Date.now() - t0 < 500);
  });

  await check("the address: Telegram's, or a stand-in on this computer only", () => {
    assert.strictEqual(apiBase({}), "https://api.telegram.org");
    assert.strictEqual(apiBase({ KURAL_TELEGRAM_API: "http://127.0.0.1:8099/" }), "http://127.0.0.1:8099");
    assert.strictEqual(apiBase({ KURAL_TELEGRAM_API: "http://localhost:1" }), "http://localhost:1");
    for (const bad of ["https://evil.example", "http://127.0.0.1.evil.example", "file:///tmp/x", "http://10.0.0.1"]) {
      const said = [];
      assert.strictEqual(apiBase({ KURAL_TELEGRAM_API: bad }, (l) => said.push(l)), "https://api.telegram.org", bad);
      assert.strictEqual(said.length, 1);
    }
  });

  await check("the log never got the token", () => { for (const l of logs) noToken(l, "Kural's log"); });

  await fake.stop();
  if (failed) { console.error(`${failed} failed`); process.exit(1); }
})();

async function waitFor(cond, ms = 3000) {
  const t0 = Date.now();
  while (!cond()) { if (Date.now() - t0 > ms) throw new Error("timed out waiting"); await new Promise((r) => setTimeout(r, 10)); }
}
