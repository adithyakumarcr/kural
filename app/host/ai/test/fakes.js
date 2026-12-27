// Shared by the two stand-ins: their state is one folder, $FAKE_AI/<name>, with a file per thing that is so:
//   in: signed in · full: the limit is used up · nologin: the sign-in fails · stays: signing out does nothing · old: an old version · slow: a picture takes 30 s
//   strange: it wants to run a command · log.jsonl: what it was started with and told
const fs = require("fs"), path = require("path"), zlib = require("zlib");
module.exports = (name) => {
  const dir = path.join(process.env.FAKE_AI, name); fs.mkdirSync(dir, { recursive: true }); const f = (n) => path.join(dir, n);
  return { dir, has: (n) => fs.existsSync(f(n)), flag: (n, on = true) => (on ? fs.writeFileSync(f(n), "") : fs.rmSync(f(n), { force: true })), log: (o) => fs.appendFileSync(f("log.jsonl"), `${JSON.stringify(o)}\n`) };
};
/** A real PNG: a torch over a seam, drawn with numbers. warm: 0-1, the colour. */
module.exports.png = (w = 768, h = 512, warm = 0) => {
  const raw = Buffer.alloc((w * 3 + 1) * h), T = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t.push(c >>> 0); } return t; })(), crc = (b) => { let c = ~0; for (const x of b) c = T[(c ^ x) & 255] ^ (c >>> 8); return ~c >>> 0; };
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3, d = Math.hypot(x - w * 0.5, (y - h * 0.62) * 1.2), glow = Math.exp(-d / (w * 0.1)), plate = y > h * 0.62 ? 26 : 0, torch = Math.abs((x - w * 0.5) - (h * 0.6 - y) * 0.45) < w * 0.022 && y < h * 0.57 ? 90 : 0, ray = Math.max(0, Math.cos(Math.atan2(y - h * 0.62, x - w * 0.5) * 9)) ** 24 * Math.exp(-d / (w * 0.2)) * 160; raw[o] = Math.min(255, 14 + plate + torch + 255 * glow + ray); raw[o + 1] = Math.min(255, 24 + plate + torch + (200 - 60 * warm) * glow + ray * 0.8); raw[o + 2] = Math.min(255, 38 + plate + torch * 1.1 + (255 - 190 * warm) * glow + ray * (0.9 - warm * 0.6)); }
  const part = (t, d) => { const b = Buffer.alloc(12 + d.length); b.writeUInt32BE(d.length, 0); b.write(t, 4, "latin1"); d.copy(b, 8); b.writeUInt32BE(crc(b.subarray(4, 8 + d.length)), 8 + d.length); return b; }, head = Buffer.alloc(13); head.writeUInt32BE(w, 0); head.writeUInt32BE(h, 4); head[8] = 8; head[9] = 2;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), part("IHDR", head), part("IDAT", zlib.deflateSync(raw)), part("IEND", Buffer.alloc(0))]);
};
