// Plays what Kural says: pieces of sound, one exactly behind the other. One `say` at a time, a new one ends the old one.
// The host waits for played() of every piece before it goes on after a long pause.
// He speaks over it: quieter at the first sign (duck), silent when it is speech (pause), and on from the same place when it was only a cough (go).
// The context runs at the rate of the pieces, so the sound is converted once for the whole and not at every seam (that would click).
const FADE = 0.06, LEAD = 0.02, EDGE = 0.004, CUT = 0.025, LOW = 0.25, AGAIN = 0.25;      // CUT: how fast it is silent when he speaks. AGAIN: so much is said once more afterwards

export function samples(x) {
  if (x instanceof Int16Array) return x;
  if (x instanceof ArrayBuffer) return new Int16Array(x, 0, x.byteLength >> 1);
  if (ArrayBuffer.isView(x)) return new Int16Array(x.buffer.slice(x.byteOffset, x.byteOffset + (x.byteLength & ~1)));
  return new Int16Array(0);
}
/** played(say, n): this piece was heard to its end. onChange(say | ""): Kural speaks, or is quiet. onPart(say, n): this piece begins to sound. onBlocked(): the system plays nothing. */
export function createPlayer({ Ctx = globalThis.AudioContext, played = () => {}, onChange = () => {}, onPart = () => {}, onBlocked = () => {}, idle = 5000, dry = 20000 } = {}) {
  let ctx = null, rate = 0, cur = null, sleep = 0, joined = 0, out = null; const over = [];          // over: says that were stopped. Their late pieces are not played
  const forget = (say) => { over.push(say); if (over.length > 50) over.shift(); };
  function context(r) {
    clearTimeout(sleep);
    if (!ctx || (rate !== r && !cur && !joined)) { const old = ctx; ctx = new Ctx({ sampleRate: r }); rate = r; out = ctx.createGain(); out.connect(ctx.destination); if (old) setTimeout(() => old.close(), 300); }
    if (ctx.state !== "running") { const c = ctx; c.resume().catch(() => {}); setTimeout(() => { if (c === ctx && c.state !== "running" && cur) { end(0); onBlocked(); } }, 1500); }
    return ctx;
  }
  /** Quieter at once, then silent. */
  function end(fade = FADE) {
    const c = cur; if (!c) return; cur = null; clearTimeout(c.dry); forget(c.say);
    const t = ctx.currentTime, g = c.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(g.value * 0.3, t + fade / 3); g.linearRampToValueAtTime(0, t + fade);
    for (const { s } of c.open) { s.onended = null; try { s.stop(t + fade); } catch { /* never started */ } }
    setTimeout(() => c.gain.disconnect(), fade * 1000 + 100); rest(); onChange("");
  }
  const rest = () => { clearTimeout(sleep); sleep = setTimeout(() => { if (!cur && !joined) ctx?.suspend(); }, idle); };   // no open loudspeaker while nothing is said
  function done() { const c = cur; cur = null; clearTimeout(c.dry); forget(c.say); c.gain.disconnect(); rest(); onChange(""); }
  function piece({ say, n, pcm, rate: r, last }) {
    if (over.includes(say)) return false;
    if (cur && cur.say !== say) end();
    const x = samples(pcm), a = context(r);
    if (!cur) { const gain = a.createGain(); gain.connect(out); cur = { say, rate: r, gain, open: new Set(), held: null, at: 0, frames: 0, n: -1, last: false }; onChange(say); }
    const c = cur; if (n <= c.n) return false; c.n = n; c.last = !!last; clearTimeout(c.dry);
    c.dry = setTimeout(() => cur === c && !c.held && !c.open.size && done(), dry + (x.length / r) * 1000);   // the rest never came: the sign must not stay
    if (!x.length) { played(say, n); if (c.last && !c.open.size && !c.held) done(); return true; }
    const b = a.createBuffer(1, x.length, r), d = b.getChannelData(0); for (let i = 0; i < x.length; i++) d[i] = x[i] / 32768;
    if (c.last) { const k = Math.min(x.length, Math.round(EDGE * r)); for (let i = 0; i < k; i++) d[x.length - 1 - i] *= i / k; }
    const p = { n, b, from: 0 }; if (c.held) c.held.push(p); else put(c, p); return true;
  }
  /** Behind what sounds already. from: seconds of it that he has heard. */
  function put(c, p) {
    const len = p.b.duration - p.from; let at = c.at + c.frames;
    if (!c.frames || at < ctx.currentTime + 0.002) {                            // the first, or the voice ran dry: a soft start instead of a click
      at = ctx.currentTime + LEAD; c.at = at; c.frames = 0; if (!p.from) { const d = p.b.getChannelData(0), k = Math.min(d.length, Math.round(EDGE * c.rate)); for (let i = 0; i < k; i++) d[i] *= i / k; }
    }
    const s = ctx.createBufferSource(); s.buffer = p.b; s.connect(c.gain); p.s = s; p.at = at - p.from; c.open.add(p); c.frames += len;      /* the last one may be 20 ms of silence at another rate */
    s.onended = () => { c.open.delete(p); if (cur !== c) return; played(c.say, p.n); if (c.last && !c.open.size && !c.held) done(); };
    if (p.from) s.start(at, p.from); else s.start(at);
    clearTimeout(p.tell); if (!p.told) p.tell = setTimeout(() => { if (cur === c && c.open.has(p)) { p.told = true; onPart(c.say, p.n); } }, Math.max(0, (at - ctx.currentTime) * 1000));
  }
  const level = (c, v, s) => { const t = ctx.currentTime, g = c.gain.gain; g.cancelScheduledValues(t); g.setValueAtTime(g.value, t); g.linearRampToValueAtTime(v, t + s); };
  return {
    piece, get say() { return cur?.say || ""; },
    /** No say: whatever it is. One that hasn't begun yet will not begin. */
    quiet(say) { if (say && cur?.say !== say) return forget(say); end(); },
    /** The first sign that he speaks. */
    duck() { if (cur && !cur.held) level(cur, LOW, CUT); },
    /** He speaks: silent now, and it may go on. */
    pause() {
      const c = cur; if (!c || c.held) return; const t = ctx.currentTime; level(c, 0, CUT); c.held = [...c.open].map((p) => ({ n: p.n, b: p.b, told: p.told, from: Math.max(0, t - p.at - AGAIN) })).filter((p) => p.from < p.b.duration);
      for (const p of c.open) { p.s.onended = null; try { p.s.stop(t + CUT); } catch { /* never started */ } } c.open.clear(); c.at = c.frames = 0; clearTimeout(c.dry);
    },
    /** It was nothing: on it goes. */
    go() {
      const c = cur; if (!c) return; if (!c.held) return level(c, 1, 0.08); const l = c.held; c.held = null; c.gain.disconnect(); c.gain = ctx.createGain(); c.gain.gain.value = 0; c.gain.connect(out); level(c, 1, 0.08);
      for (const p of l) put(c, p); if (!l.length && c.last) done();
    },
    /** A conversation listens in this context for as long as it lasts, beside `out`; the loudspeaker stays open, or its delay would change each time. */
    join(r = 44100) { joined++; if (!ctx) context(r); else if (ctx.state !== "running") ctx.resume().catch(() => {}); clearTimeout(sleep); return ctx; },
    leave() { joined = Math.max(0, joined - 1); if (!cur && ctx) rest(); }, get out() { return out; },
    /** A click or a key: from now on the page may play sound, also where a browser wants that first. */
    unlock() { if (ctx?.state === "suspended" && cur) ctx.resume(); },
  };
}
