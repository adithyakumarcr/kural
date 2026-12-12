// Kural Remote's unlock code (no vscode): the standard 6-digit code that changes every 30 seconds (RFC 6238, HMAC-SHA1),
// the one combination every authenticator app handles (Microsoft Authenticator as an "Other account", Google
// Authenticator, Authy, 1Password). Don't change it to SHA-256 or 8 digits: some apps would show wrong codes.

const crypto = require("crypto");

const STEP_S = 30, DIGITS = 6;
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

function toBase32(buf) {
  let bits = 0, value = 0, out = "";
  for (const byte of buf) {
    value = (value << 8) | byte; bits += 8;
    while (bits >= 5) { out += B32[(value >>> (bits - 5)) & 31]; bits -= 5; }
  }
  if (bits > 0) out += B32[(value << (5 - bits)) & 31];
  return out;
}
function fromBase32(text) {
  const s = String(text || "").toUpperCase().replace(/[\s=-]/g, "");
  let bits = 0, value = 0;
  const out = [];
  for (const ch of s) {
    const i = B32.indexOf(ch);
    if (i < 0) throw new Error("not base32");
    value = (value << 5) | i; bits += 5;
    if (bits >= 8) { out.push((value >>> (bits - 8)) & 255); bits -= 8; }
  }
  return Buffer.from(out);
}

// 20 random bytes, as the 32 characters you type into an authenticator app.
function newSecret() { return toBase32(crypto.randomBytes(20)); }

function codeForStep(key, step) {
  const msg = Buffer.alloc(8);
  msg.writeBigUInt64BE(BigInt(step));
  const h = crypto.createHmac("sha1", key).update(msg).digest();
  const o = h[h.length - 1] & 15;
  const n = ((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3];
  return String(n % 10 ** DIGITS).padStart(DIGITS, "0");
}
const stepAt = (ms) => Math.floor(ms / 1000 / STEP_S);

// The code at a time (for tests and the setup's own check). secret: base32, or a Buffer.
function codeAt(secret, ms = Date.now()) {
  return codeForStep(Buffer.isBuffer(secret) ? secret : fromBase32(secret), stepAt(ms));
}

// The time step the code belongs to (one step early or late is fine: phones' clocks drift), or null. A step at or
// before lastStep is null: a code works once. "12 34 56" and "123-456" are read as digits.
function verify(secret, code, { ms = Date.now(), lastStep = 0, window = 1 } = {}) {
  const digits = String(code == null ? "" : code).replace(/[\s-]/g, "");
  if (!/^\d{6}$/.test(digits)) return null;
  let key;
  try { key = Buffer.isBuffer(secret) ? secret : fromBase32(secret); } catch { return null; }
  if (!key.length) return null;
  const now = stepAt(ms), given = Buffer.from(digits);
  let found = null;
  for (let s = now - window; s <= now + window; s++) {
    // (Every step is compared, in fixed time: when a code matches says nothing about the others.)
    if (crypto.timingSafeEqual(Buffer.from(codeForStep(key, s)), given) && s > lastStep && found === null) found = s;
  }
  return found;
}

// The address an authenticator app reads from the QR picture.
function uri({ secret, account = "Remote", issuer = "Kural Remote" }) {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_S}`;
}

module.exports = { newSecret, codeAt, verify, uri, toBase32, fromBase32, STEP_S };
