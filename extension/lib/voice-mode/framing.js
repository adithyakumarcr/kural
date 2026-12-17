// Voice mode's frames between Kural and the voice helper (no vscode inside): on stdio, so nothing listens on a port and
// the audio never touches the disk. One frame = [u32 LE header length][u32 LE binary length][header: UTF-8 JSON][binary].
// The binary part is PCM16 audio (or empty). The helper's side is helper/kural_voice/framing.py (same layout).
const MAX_HEADER = 1 << 20, MAX_BINARY = 64 << 20;

function encode(header, binary) {
  const h = Buffer.from(JSON.stringify(header), "utf8");
  const b = binary ? Buffer.from(binary.buffer, binary.byteOffset, binary.byteLength) : Buffer.alloc(0);
  const head = Buffer.alloc(8);
  head.writeUInt32LE(h.length, 0); head.writeUInt32LE(b.length, 4);
  return Buffer.concat([head, h, b]);
}

// Feed it chunks of a stream; onFrame(header, binary Buffer) for each whole frame. A header that isn't JSON, or lengths
// past the limits, call onError and drop the rest of the stream (the other side is broken: Kural restarts it).
class Decoder {
  constructor(onFrame, onError = () => {}) { this.onFrame = onFrame; this.onError = onError; this.buf = Buffer.alloc(0); this.broken = false; }

  push(chunk) {
    if (this.broken) return;
    this.buf = this.buf.length ? Buffer.concat([this.buf, chunk]) : chunk;
    while (this.buf.length >= 8) {
      const hl = this.buf.readUInt32LE(0), bl = this.buf.readUInt32LE(4);
      if (hl > MAX_HEADER || bl > MAX_BINARY) { this.broken = true; this.onError(new Error(`frame too big (${hl} + ${bl} bytes)`)); return; }
      if (this.buf.length < 8 + hl + bl) return;
      let header;
      try { header = JSON.parse(this.buf.toString("utf8", 8, 8 + hl)); } catch (e) {
        this.broken = true; this.onError(new Error(`frame header isn't JSON: ${e.message}`)); return;
      }
      const binary = Buffer.from(this.buf.subarray(8 + hl, 8 + hl + bl));   // (a copy: aligned, and the rest can go)
      this.buf = this.buf.subarray(8 + hl + bl);
      this.onFrame(header, binary);
    }
  }
}

// A Buffer of PCM16 → Int16Array (copied when not 2-byte aligned).
function pcmOf(buf) {
  if (!buf || !buf.length) return new Int16Array(0);
  const b = buf.byteOffset % 2 ? Buffer.from(buf) : buf;
  return new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2));
}

module.exports = { encode, Decoder, pcmOf, MAX_HEADER, MAX_BINARY };
