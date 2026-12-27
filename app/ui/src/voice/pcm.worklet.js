// Runs in the sound thread: collects the microphone (the context is 16 kHz already) into pieces of 100 ms, and says how loud it is.
// In a conversation (processorOptions.two) it runs in the player's own context, at the player's rate, and the second input is what Kural plays:
// both are brought to 16 kHz here and the pieces are 32 ms, microphone and loudspeaker in turn. (Through a stream between two contexts Chromium
// loses a few milliseconds whenever the computer is busy, and Kural's voice could not be taken out of the microphone any more.)
const RATE = 16000, TAPS = 64, PHASES = 160;
/** One signal from `rate` to 16 kHz: a windowed sinc, 160 places between two samples (exact for 44.1 and 48 kHz). */
export class Down {
  constructor(rate) {
    this.step = rate / RATE; this.buf = new Float32Array(TAPS + 1024); this.n = TAPS; this.at = 0; const c = 0.92 / Math.max(1, this.step);
    this.table = Array.from({ length: PHASES }, (_, p) => { const h = new Float32Array(TAPS); let sum = 0; for (let i = 0; i < TAPS; i++) { const x = i - TAPS / 2 + 1 - p / PHASES, w = 0.42 + 0.5 * Math.cos((2 * Math.PI * x) / TAPS) + 0.08 * Math.cos((4 * Math.PI * x) / TAPS); h[i] = (x ? Math.sin(Math.PI * c * x) / (Math.PI * x) : c) * Math.max(0, w); sum += h[i]; } return h.map((v) => v / sum); });
  }
  /** x: the next samples, or null for silence of this length -> how many came out, in `out`. */
  push(x, length, out) {
    if (x) this.buf.set(x, this.n); else this.buf.fill(0, this.n, this.n + length); this.n += length; let k = 0;
    for (; ;) { let i = Math.floor(this.at + 1e-9), p = Math.round((this.at - i) * PHASES); if (p === PHASES) { i++; p = 0; } if (i + TAPS > this.n) break; const h = this.table[p]; let s = 0; for (let j = 0; j < TAPS; j++) s += h[j] * this.buf[i + j]; out[k++] = s; this.at += this.step; }
    const gone = Math.min(Math.floor(this.at), this.n); this.buf.copyWithin(0, gone, this.n); this.n -= gone; this.at -= gone; return k;
  }
}
const short = (s) => Math.round(Math.max(-1, Math.min(1, s)) * 32767);
class Pcm extends (globalThis.AudioWorkletProcessor || Object) {
  constructor(o) {
    super();
    this.two = !!o?.processorOptions?.two; this.size = this.two ? 1024 : 1600; this.buf = new Int16Array(this.size); this.n = 0; this.sum = 0; this.k = 0; this.peak = 0; this.on = true;
    if (this.two) { this.downs = [new Down(sampleRate), new Down(sampleRate)]; this.out = [new Float32Array(256), new Float32Array(256)]; }
    this.port.onmessage = () => { this.piece(); this.on = false; this.port.postMessage({ end: true }); };   // the rest goes out, then it is over
  }
  piece() { if (!this.n) return; const pcm = this.buf.slice(0, this.n); this.n = 0; this.port.postMessage({ pcm }, [pcm.buffer]); }
  process([input, played]) {
    if (!this.on) return false;
    let x = input[0], y = null, n = x?.length || 0;
    if (this.two) { const [a, b] = this.downs, len = x?.length || played?.[0]?.length || 128; n = a.push(x, len, this.out[0]); b.push(played?.[0], len, this.out[1]); [x, y] = this.out; }      // the two stay side by side, also before the microphone sends anything
    if (!n) return true;                                                      // no sound arrives yet
    for (let i = 0; i < n; i++) {
      const s = Math.max(-1, Math.min(1, x[i]));
      this.buf[this.n++] = short(s); this.sum += s * s; this.k++; if (s > this.peak || -s > this.peak) this.peak = Math.abs(s);
      if (y) this.buf[this.n++] = short(y[i]);
      if (this.n === this.size) this.piece();
    }
    if (this.k >= 640) { this.port.postMessage({ level: Math.sqrt(this.sum / this.k), peak: this.peak }); this.sum = this.k = this.peak = 0; }
    return true;
  }
}
globalThis.registerProcessor?.("pcm", Pcm);
