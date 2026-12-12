// Kural Remote's unlock code (lib/remote/totp.js): RFC 6238's own test values, one step of clock drift, a code works once.
const assert = require("assert");
const totp = require("../extension/lib/remote/totp");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const RFC = Buffer.from("12345678901234567890");   // RFC 6238 appendix B, SHA-1

check("RFC 6238's SHA-1 values (the last 6 digits of its 8)", () => {
  for (const [s, code] of [[59, "287082"], [1111111109, "081804"], [1111111111, "050471"], [1234567890, "005924"], [2000000000, "279037"], [20000000000, "353130"]])
    assert.strictEqual(totp.codeAt(RFC, s * 1000), code, `at ${s}`);
});

check("base32 there and back; a new secret is 32 characters an app accepts", () => {
  const s = totp.newSecret();
  assert.match(s, /^[A-Z2-7]{32}$/);
  assert.deepStrictEqual(totp.fromBase32(totp.toBase32(RFC)), RFC);
  assert.strictEqual(totp.toBase32(RFC), "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ");
  assert.strictEqual(totp.codeAt("GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", 59000), "287082");
});

check("one step early or late passes, two don't", () => {
  const s = totp.newSecret(), t = 1_800_000_000_000;
  const code = totp.codeAt(s, t);
  assert.ok(totp.verify(s, code, { ms: t }));
  assert.ok(totp.verify(s, code, { ms: t + 30000 }));
  assert.ok(totp.verify(s, code, { ms: t - 30000 }));
  assert.strictEqual(totp.verify(s, code, { ms: t + 61000 }), null);
  assert.strictEqual(totp.verify(s, code, { ms: t - 61000 }), null);
});

check("a code works once: its step must be after the last one used", () => {
  const s = totp.newSecret(), t = 1_800_000_000_000;
  const code = totp.codeAt(s, t);
  const step = totp.verify(s, code, { ms: t });
  assert.ok(step);
  assert.strictEqual(totp.verify(s, code, { ms: t, lastStep: step }), null);
  assert.ok(totp.verify(s, totp.codeAt(s, t + 30000), { ms: t + 30000, lastStep: step }));
});

check("spaces and dashes are read as digits; anything else isn't a code", () => {
  const s = totp.newSecret(), t = 1_800_000_000_000, code = totp.codeAt(s, t);
  assert.ok(totp.verify(s, `${code.slice(0, 2)} ${code.slice(2, 4)} ${code.slice(4)}`, { ms: t }));
  assert.ok(totp.verify(s, `${code.slice(0, 3)}-${code.slice(3)}`, { ms: t }));
  for (const bad of ["", "12345", "1234567", "abcdef", null, undefined, "12345a"]) assert.strictEqual(totp.verify(s, bad, { ms: t }), null, String(bad));
  assert.strictEqual(totp.verify("not base32!", "123456", { ms: t }), null);
});

check("the address for the QR picture", () => {
  const u = totp.uri({ secret: "GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ", account: "Adithya's Home Server" });
  assert.strictEqual(u, "otpauth://totp/Kural%20Remote%3AAdithya's%20Home%20Server?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Kural%20Remote&algorithm=SHA1&digits=6&period=30");
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
