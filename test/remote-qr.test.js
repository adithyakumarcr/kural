// The QR drawing code Kural Remote's setup uses (media/qr/qrcode.js: qrcode-generator 2.0.4 by Kazuhiko Arase, MIT,
// unchanged). Its SHA-256 is pinned: a changed file must be a deliberate update (new hash here, NOTICE updated). And it
// still draws what an authenticator app reads: the finder patterns in the corners and a stable first row.
const assert = require("assert"), crypto = require("crypto"), fs = require("fs"), path = require("path");

const file = path.join(__dirname, "../extension/media/qr/qrcode.js");
const PINNED = "79ec86f82856005b1c887905cfccfcfbec3821ca61c7fd5a952faa5f778f791c";
let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

check("the file is the pinned one, with its notice beside it", () => {
  assert.strictEqual(crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"), PINNED);
  assert.match(fs.readFileSync(path.join(path.dirname(file), "NOTICE"), "utf8"), /MIT License[\s\S]*Kazuhiko Arase/);
});

check("it touches nothing: no network, no page, no eval", () => {
  const src = fs.readFileSync(file, "utf8");
  for (const bad of [/\bfetch\s*\(/, /XMLHttpRequest/, /\beval\s*\(/, /new Function/, /\bdocument\./, /\bwindow\./, /importScripts/]) assert.ok(!bad.test(src), String(bad));
});

check("a known address gives a known code", () => {
  const qrcode = require(file);
  const q = qrcode(0, "M");
  q.addData("otpauth://totp/Kural%20Remote%3AHome?secret=GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ&issuer=Kural%20Remote");
  q.make();
  const n = q.getModuleCount();
  assert.strictEqual(n, 41);
  let row = "";
  for (let c = 0; c < n; c++) row += q.isDark(0, c) ? "1" : "0";
  assert.strictEqual(row, "11111110101111110010011001001101001111111");
  // (The three finder squares: dark 7x7 frames in three corners.)
  for (const [r0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) for (let i = 0; i < 7; i++) {
    assert.ok(q.isDark(r0, c0 + i) && q.isDark(r0 + 6, c0 + i) && q.isDark(r0 + i, c0) && q.isDark(r0 + i, c0 + 6));
  }
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
