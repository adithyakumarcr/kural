// Voice mode's player on the chat page (Track B): plays the voice's chunks back to back without gaps, lowers it when you
// start talking, fades it out when you interrupt, and says exactly how far you had heard (the bookmark Kural uses to
// keep only what you heard in the conversation). One AudioContext; every chunk is an AudioBufferSourceNode started at
// an exact time on the context's clock (the previous chunk's end), all through one GainNode (duck/unduck/fade).
// "Audible" time is the context's clock minus the output latency (getOutputTimestamp() when the browser has it, else
// outputLatency): on Bluetooth the sound leaves the speaker ~0.1-0.3 s after the context plays it, and the bookmark must
// be what you heard, not what was sent. The chunks arrive already trimmed by the helper (tts.py: a short lead-in and a
// pause that fits the chunk's ending), so back to back is the right pace.
// Loaded by the page as a plain script (window.KURAL_VM_PLAYER = make) and by test/voice-mode-player.test.js with require().
(function () {
  const LEAD = 0.05;          // seconds between scheduling the first chunk and its sound (a start in the past is cut)
  const MISSING_WAIT = 1500;  // ms to wait for a missing chunk id when a later one is already here (then it's skipped)
  const MARK_MS = 100;        // playback_mark / tick interval
  const GAP_EPS = 0.0005;     // seconds: a later start than this counts as a gap

  function make(d) {
    // d: AudioContext (constructor), send(type, fields), now() → page ms, every(fn, ms) → id, stopEvery(id), tap: bool
    let ctx = null, gain = null, sink = null, ticker = null;
    let newest = -1;              // the newest turnId seen
    let timelineEnd = 0;          // context time when the last scheduled chunk ends
    let lastItem = null;          // the last scheduled chunk (any turn)
    const turns = new Map();      // turnId → { turnId, next, pending: Map, items: [], lastChunkId, finished, stopped, missingSince }
    const stopped = new Set();    // turns stopped (late chunks are dropped)
    let tapped = [];

    function context() {
      if (!ctx) {
        ctx = sink ? new d.AudioContext({ sinkId: sink }) : new d.AudioContext();
        gain = ctx.createGain();
        gain.connect(ctx.destination);
      }
      if (ctx.state === "suspended" && ctx.resume) { try { const p = ctx.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* resumes on the next gesture */ } }
      return ctx;
    }

    // The context time being heard right now.
    function audible() {
      if (!ctx) return 0;
      if (typeof ctx.getOutputTimestamp === "function") {
        try {
          const ts = ctx.getOutputTimestamp();
          if (ts && ts.contextTime > 0 && Number.isFinite(ts.performanceTime) && ts.performanceTime > 0) {
            return Math.min(ctx.currentTime, ts.contextTime + Math.max(0, d.now() - ts.performanceTime) / 1000);
          }
        } catch { /* not supported here */ }
      }
      return ctx.currentTime - latency();
    }
    function latency() { return ctx ? Math.max(0, Number(ctx.outputLatency) || Number(ctx.baseLatency) || 0) : 0; }
    // A context time as page ms (when it is/was heard).
    const pageMs = (t) => d.now() - (audible() - t) * 1000;

    function tap(kind, fields) { if (d.tap) tapped.push({ kind, at: Math.round(d.now() * 10) / 10, gain: gain ? round(gainNow()) : 1, ...fields }); }
    function flushTap() { if (d.tap && tapped.length) { const events = tapped; tapped = []; d.send("tap", { events }); } }
    const round = (x) => Math.round(x * 1000) / 1000;
    function gainNow() { return gain ? Number(gain.gain.value) : 1; }

    function stateOf(turnId) {
      let T = turns.get(turnId);
      if (!T) { T = { turnId, next: 0, pending: new Map(), items: [], lastChunkId: null, finished: false, stopped: false, missingSince: null }; turns.set(turnId, T); }
      return T;
    }

    function samples(x) {
      if (x instanceof Int16Array) return x;
      if (x instanceof ArrayBuffer) return new Int16Array(x.slice(0, x.byteLength - (x.byteLength % 2)));
      if (ArrayBuffer.isView(x)) return new Int16Array(x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength - (x.byteLength % 2)));
      if (Array.isArray(x)) return Int16Array.from(x);
      if (x && typeof x === "object") { const n = Object.keys(x).length, out = new Int16Array(n); for (let k = 0; k < n; k++) out[k] = x[k] | 0; return out; }
      return new Int16Array(0);
    }

    function enqueue(c) {
      const turnId = c.turnId, chunkId = c.chunkId;
      if (!Number.isInteger(turnId) || !Number.isInteger(chunkId) || turnId < newest || stopped.has(turnId)) return false;
      newest = turnId;
      const T = stateOf(turnId);
      if (chunkId < T.next || T.pending.has(chunkId)) return false;   // (a repeat)
      const pcm = samples(c.pcm);
      T.pending.set(chunkId, { chunkId, pcm, rate: Number(c.sampleRate) || 16000, text: c.text || "", wordTimings: c.wordTimings || null });
      pump(T);
      watch();
      return true;
    }

    function pump(T) {
      while (T.pending.has(T.next)) { schedule(T, T.pending.get(T.next)); T.pending.delete(T.next); T.next++; T.missingSince = null; }
      if (T.pending.size && T.missingSince === null) T.missingSince = d.now();
    }

    function schedule(T, it) {
      context();
      const n = it.pcm.length;
      if (!n) { it.start = it.end = Math.max(timelineEnd, ctx.currentTime); it.dur = 0; T.items.push(it); return; }
      const buffer = ctx.createBuffer(1, n, it.rate), data = buffer.getChannelData(0);
      for (let k = 0; k < n; k++) data[k] = it.pcm[k] / 32768;
      const src = ctx.createBufferSource();
      src.buffer = buffer;
      src.connect(gain);
      const idle = timelineEnd <= ctx.currentTime + 0.001;
      const when = idle ? ctx.currentTime + (lastItem && lastItem.turnId === T.turnId && !T.stopped ? 0.005 : LEAD) : timelineEnd;
      // Within a turn the next chunk starts exactly where the last one ends; if the voice ran dry waiting for it, that's
      // a gap (tap "gap", for the end-to-end tests).
      const prev = T.items.length ? T.items[T.items.length - 1] : null;
      if (prev && prev.dur && when - prev.end > GAP_EPS) tap("gap", { turnId: T.turnId, chunkId: it.chunkId, ms: Math.round((when - prev.end) * 1000) });
      src.start(when);
      Object.assign(it, { turnId: T.turnId, src, start: when, dur: buffer.duration, end: when + buffer.duration, startedSent: false, endedSent: false });
      T.items.push(it);
      timelineEnd = it.end;
      lastItem = it;
    }

    function watch() { if (ticker === null) ticker = d.every(tick, MARK_MS); }

    function tick() {
      if (!ctx) return;
      const now = audible();
      let busy = false;
      for (const T of turns.values()) {
        if (T.stopped) continue;
        for (const it of T.items) {
          if (!it.startedSent && now >= it.start) {
            it.startedSent = true;
            d.send("playback_started", { turnId: T.turnId, chunkId: it.chunkId, outputLatencyMs: Math.round((ctx.currentTime - now) * 1000 * 10) / 10 });
            tap("chunk_start", { turnId: T.turnId, chunkId: it.chunkId, at: Math.round(pageMs(it.start) * 10) / 10 });
          }
          if (it.startedSent && !it.endedSent && now >= it.end) {
            it.endedSent = true;
            tap("chunk_end", { turnId: T.turnId, chunkId: it.chunkId, at: Math.round(pageMs(it.end) * 10) / 10 });
          }
          if (it.startedSent && !it.endedSent) d.send("playback_mark", { turnId: T.turnId, chunkId: it.chunkId, playedMs: Math.round((now - it.start) * 1000) });
        }
        // A later chunk is here but an earlier one isn't: wait a little, then go on without it.
        if (T.pending.size && T.missingSince !== null && d.now() - T.missingSince >= MISSING_WAIT) {
          T.next = Math.min(...T.pending.keys());
          T.missingSince = null;
          pump(T);
        }
        const allPlayed = T.items.every((it) => it.endedSent || !it.dur);
        if (!T.finished && T.lastChunkId !== null && T.next > T.lastChunkId && !T.pending.size && allPlayed) finish(T);
        if (!T.finished) busy = true;
      }
      flushTap();
      if (!busy && ticker !== null) { d.stopEvery(ticker); ticker = null; }
    }

    function finish(T) {
      T.finished = true;
      d.send("playback_finished", { turnId: T.turnId });
      // (Its sources have ended; keep nothing but the record that it finished.)
      for (const it of T.items) { it.src = null; it.pcm = null; }
    }

    function endOfTurn(turnId, lastChunkId) {
      if (!Number.isInteger(turnId) || turnId < newest || stopped.has(turnId)) return;
      newest = turnId;
      const T = stateOf(turnId);
      T.lastChunkId = lastChunkId;
      if (lastChunkId < 0 && !T.items.length && !T.pending.size) { finish(T); return; }
      watch();
      tick();
    }

    function ramp(to, ms) {
      context();
      const t = ctx.currentTime, g = gain.gain;
      const from = gainNow();
      if (g.cancelScheduledValues) g.cancelScheduledValues(t);
      g.setValueAtTime(from, t);
      g.linearRampToValueAtTime(to, t + Math.max(0.001, (Number(ms) || 0) / 1000));
      return t;
    }

    function duck(turnId, level = 0.2, rampMs = 60) {
      if (turnId < newest && newest >= 0 && !turns.has(turnId)) return;
      ramp(level, rampMs);
      tap("duck", { turnId, gain: level, rampMs });
      d.send("ducked", { turnId, level, rampMs });
    }

    function unduck(turnId, rampMs = 150) {
      if (turnId < newest && newest >= 0 && !turns.has(turnId)) return;
      ramp(1, rampMs);
      tap("unduck", { turnId, gain: 1, rampMs });
    }

    // Where the listener is: the chunk being heard and how far into it (ms), for one turn (or the newest one).
    function bookmark(turnId = newest) {
      const T = turns.get(turnId);
      if (!T || !T.items.length || !ctx) return { turnId, chunkId: T && T.items.length ? T.items[0].chunkId : 0, ms: 0, heard: false };
      const now = audible();
      let cur = null;
      for (const it of T.items) if (it.start <= now + 1e-9) cur = it;
      if (!cur) return { turnId, chunkId: T.items[0].chunkId, ms: 0, heard: false };
      return { turnId, chunkId: cur.chunkId, ms: Math.round(Math.min(cur.dur, Math.max(0, now - cur.start)) * 1000), heard: true };
    }

    function stop(turnId, fadeMs = 80, reason = "interrupt") {
      if (!Number.isInteger(turnId)) return;
      const T = turns.get(turnId);
      const mark = bookmark(turnId);
      stopped.add(turnId);
      if (turnId > newest) newest = turnId;
      const answer = () => d.send("playback_stopped", { turnId, heardUpToChunk: Math.max(0, mark.chunkId | 0), heardUpToMs: Math.max(0, mark.ms), reason });
      if (!T || !ctx) { if (T) T.stopped = true; answer(); return; }
      T.stopped = true;
      T.pending.clear();
      const fade = Math.max(0, Number(fadeMs) || 0) / 1000;
      const t0 = ramp(0, fadeMs);
      tap("fade_start", { turnId, chunkId: mark.chunkId, fadeMs });
      const end = t0 + fade;
      for (const it of T.items) if (it.src) { try { it.src.stop(Math.max(end, it.start)); } catch { /* not started */ } }
      // The gain comes back for whatever plays next, after the fade; nothing new starts before then.
      gain.gain.setValueAtTime(1, end + 0.01);
      timelineEnd = Math.max(ctx.currentTime, end + 0.02);
      lastItem = null;
      const done = () => {
        tap("fade_end", { turnId });
        for (const it of T.items) it.src = null;
        tap("stop", { turnId, chunkId: mark.chunkId });
        answer();
        flushTap();
      };
      if (fade <= 0) { done(); return; }
      const id = d.every(() => { d.stopEvery(id); done(); }, Math.max(1, Math.round(fadeMs)));
    }

    function reset() {
      for (const T of turns.values()) for (const it of T.items) if (it.src) { try { it.src.stop(); } catch { /* not started */ } }
      turns.clear(); stopped.clear();
      newest = -1; lastItem = null; timelineEnd = 0; tapped = [];
      if (gain) { const g = gain.gain; if (g.cancelScheduledValues) g.cancelScheduledValues(ctx.currentTime); g.setValueAtTime(1, ctx.currentTime); }
      if (ticker !== null) { d.stopEvery(ticker); ticker = null; }
    }

    // The output device (Chromium's AudioContext.setSinkId; "" or "default" = the system's).
    function setSink(deviceId) {
      sink = deviceId && deviceId !== "default" ? deviceId : "";
      if (ctx && typeof ctx.setSinkId === "function") { try { return ctx.setSinkId(sink); } catch (e) { return Promise.reject(e); } }
      return Promise.resolve(false);
    }

    function playing() {
      if (!ctx) return false;
      const t = ctx.currentTime;
      for (const T of turns.values()) if (!T.stopped && !T.finished && T.items.some((it) => it.dur && it.end > t)) return true;
      return false;
    }

    // Chromium lets a page play sound only after a click in it: unlock() makes and resumes the context during one (the
    // voice mode button), suspended() says when it's still blocked (the bar then offers "Turn on sound").
    const unlock = () => { context(); return !suspended(); };
    const suspended = () => !!ctx && ctx.state === "suspended";
    return { enqueue, endOfTurn, duck, unduck, stop, reset, setSink, playing, bookmark, tick, unlock, suspended, _debug: () => ({ ctx, gain, turns, timelineEnd }) };
  }

  if (typeof module !== "undefined" && module.exports) module.exports = make; else window.KURAL_VM_PLAYER = make;
})();
