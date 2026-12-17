// Voice mode's microphone on the chat page: a live stream of frames for the voice helper (Kural's side: lib/voice-mode).
// getUserMedia with the browser's echo cancellation, noise suppression and gain control on (so Kural's own voice, played
// on this same page, is taken out of what the microphone hears), an AudioContext at 16 kHz (Chromium resamples the
// microphone itself; where it can't, this file does, with a windowed-sinc low-pass), a ScriptProcessorNode (the page's
// CSP, script-src 'nonce-…' only, can't load an AudioWorklet module) through a muted gain to the speakers (a
// ScriptProcessor that isn't connected never runs), and frames of exactly 512 samples (32 ms, one Silero window):
//   send("audio_frame", {seq, pcm: Int16Array})   seq counts the frames sent since open(), from 0, without gaps
//   send("mic_ready", {sampleRate, device, processing})  sampleRate: what the microphone delivers (before any resampling);
//                                                 processing: the browser's echo cancellation etc. as applied (C1)
//   send("mic_error", {code, message})            NotAllowedError, NotFoundError, …, DeviceLost
// make(d), d = {getUserMedia(constraints), AudioContext, enumerateDevices?, onDeviceChange?(fn) → unsubscribe,
//   send(type, fields), now(), log?}. Returns {open, close, muted, level, active, settings}.
// Loaded by the chat page as a plain script (window.KURAL_VM_CAPTURE = make) and by the tests with require().
(function () {
  const RATE = 16000, FRAME = 512;

  // Streaming resampler to 16 kHz: each output sample is a windowed-sinc (Blackman) low-pass of the input around its
  // position, cutoff 0.45 × 16 kHz (7.2 kHz) so nothing above 8 kHz folds back as a false tone. The kernel is tabled at
  // 1/64 of an input sample and read with linear interpolation. Adds HALF_OUT output samples (1 ms) of delay.
  const HALF_OUT = 16, STEPS = 64;
  class Resampler {
    constructor(inRate, outRate = RATE) {
      this.ratio = inRate / outRate;
      const fc = (0.45 * Math.min(inRate, outRate)) / inRate;   // cycles per input sample
      this.half = Math.ceil(HALF_OUT * Math.max(1, this.ratio));
      const n = this.half * STEPS;
      this.table = new Float32Array(n + 2);
      for (let i = 0; i <= n + 1; i++) {
        const dist = i / STEPS, t = Math.min(1, dist / this.half);
        const x = 2 * fc * dist;
        const sinc = x === 0 ? 1 : Math.sin(Math.PI * x) / (Math.PI * x);
        const w = 0.42 + 0.5 * Math.cos(Math.PI * t) + 0.08 * Math.cos(2 * Math.PI * t);
        this.table[i] = dist >= this.half ? 0 : 2 * fc * sinc * w;
      }
      this.buf = new Float32Array(this.half);   // zeros before the first sample
      this.pos = this.half;                    // the next output's position in buf
    }
    kernel(dist) {
      const f = Math.abs(dist) * STEPS, i = Math.floor(f);
      if (i >= this.table.length - 1) return 0;
      return this.table[i] + (this.table[i + 1] - this.table[i]) * (f - i);
    }
    push(x) {
      const joined = new Float32Array(this.buf.length + x.length);
      joined.set(this.buf); joined.set(x, this.buf.length);
      const buf = joined, half = this.half, out = [];
      let pos = this.pos;
      while (pos + half < buf.length) {
        const lo = Math.max(0, Math.ceil(pos - half)), hi = Math.floor(pos + half);
        let s = 0;
        for (let i = lo; i <= hi; i++) s += buf[i] * this.kernel(i - pos);
        out.push(s);
        pos += this.ratio;
      }
      const drop = Math.max(0, Math.floor(pos) - half);
      this.buf = buf.slice(drop);
      this.pos = pos - drop;
      return Float32Array.from(out);
    }
  }

  // -1..1 floats → PCM16 (clipped; NaN → 0).
  function toInt16(f) {
    const out = new Int16Array(f.length);
    for (let i = 0; i < f.length; i++) {
      let s = f[i];
      if (!(s === s)) s = 0;
      s = s < -1 ? -1 : s > 1 ? 1 : s;
      out[i] = Math.round(s < 0 ? s * 0x8000 : s * 0x7fff);
    }
    return out;
  }

  // A ScriptProcessor buffer of about 40 ms or more (a power of two): short enough for the barge-in reflex, long enough
  // that a busy page doesn't drop audio. 1024 at 16 kHz (64 ms), 2048 at 44.1/48 kHz (~43 ms).
  const bufferSizeFor = (rate) => { let n = 256; while (n < rate * 0.04 && n < 16384) n *= 2; return n; };

  function make(d) {
    const log = (msg) => { try { d.log && d.log(msg); } catch (_) { /* logging never breaks capture */ } };
    let S = null;          // the open microphone: {stream, track, ctx, nodes, rs, deviceId, offDevice}
    let gen = 0;           // bumps on every open/close, so a late getUserMedia answer knows it's stale
    let seq = 0, fill = 0, isMuted = false, lvl = 0, lost = false;
    const frame = new Float32Array(FRAME);

    const constraints = (deviceId) => ({ audio: Object.assign(deviceId ? { deviceId: { exact: deviceId } } : {},
      { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true }) });

    async function getStream(deviceId) {
      try { return await d.getUserMedia(constraints(deviceId)); } catch (e) {
        // The chosen microphone isn't there any more: the default one, said in the log (mic_ready names the one used).
        if (!deviceId || !e || !/^(OverconstrainedError|NotFoundError)$/.test(e.name)) throw e;
        log(`voice mode: microphone ${deviceId} not found (${e.name}); using the default one`);
        return d.getUserMedia(constraints(null));
      }
    }

    function makeContext() {
      try { return new d.AudioContext({ sampleRate: RATE }); } catch (e) {
        log(`voice mode: no AudioContext at 16 kHz (${(e && e.message) || e}); resampling on the page`);
        return new d.AudioContext();
      }
    }

    function open(opts) {
      const o = opts || {};
      release();
      const my = ++gen;
      seq = 0; fill = 0; lvl = 0; lost = false; isMuted = !!o.ptt;
      return (async () => {
        let stream = null, ctx = null;
        try {
          stream = await getStream(o.deviceId || null);
          if (my !== gen) { stopTracks(stream); return { cancelled: true }; }
          ctx = makeContext();
          if (ctx.state === "suspended" && ctx.resume) { try { await ctx.resume(); } catch (_) { /* runs once allowed */ } }
          if (my !== gen) { stopTracks(stream); closeCtx(ctx); return { cancelled: true }; }
          const rate = ctx.sampleRate;
          const track = (stream.getAudioTracks ? stream.getAudioTracks() : stream.getTracks())[0] || null;
          const source = ctx.createMediaStreamSource(stream);
          const proc = ctx.createScriptProcessor(bufferSizeFor(rate), 1, 1);
          const mute = ctx.createGain();
          mute.gain.value = 0;
          S = { stream, track, ctx, nodes: [source, proc, mute], rs: rate === RATE ? null : new Resampler(rate), deviceId: o.deviceId || null, offDevice: null, myGen: my };
          proc.onaudioprocess = (e) => { if (S && S.myGen === my) take(e.inputBuffer.getChannelData(0)); };
          source.connect(proc); proc.connect(mute); mute.connect(ctx.destination);
          if (track) {
            const ended = () => { if (S && S.myGen === my) deviceLost("The microphone stopped (it was unplugged or switched off)."); };
            if (track.addEventListener) track.addEventListener("ended", ended); else track.onended = ended;
          }
          if (S.deviceId && d.onDeviceChange && d.enumerateDevices) S.offDevice = d.onDeviceChange(() => checkDevice(my));
          const settings = (track && track.getSettings && track.getSettings()) || {};
          const device = (track && track.label) || S.deviceId || "default";
          const processing = {};
          for (const k of ["echoCancellation", "noiseSuppression", "autoGainControl", "sampleRate"]) if (settings[k] !== undefined) processing[k] = settings[k];
          d.send("mic_ready", { sampleRate: settings.sampleRate || rate, device, processing });
          return { sampleRate: rate, device, resampling: !!S.rs };
        } catch (e) {
          if (stream) stopTracks(stream);
          if (ctx) closeCtx(ctx);
          if (my === gen) S = null;
          const code = (e && e.name) || "Error", message = String((e && e.message) || e || "The microphone didn't open.");
          d.send("mic_error", { code, message });
          throw e;
        }
      })();
    }

    // Samples from the microphone (at the context's rate) → 16 kHz → frames of 512.
    function take(input) {
      const x = S.rs ? S.rs.push(input) : input;
      let i = 0;
      while (i < x.length) {
        const n = Math.min(FRAME - fill, x.length - i);
        frame.set(x.subarray(i, i + n), fill);
        fill += n; i += n;
        if (fill === FRAME) { fill = 0; emit(frame); }
      }
    }

    function emit(f) {
      let sum = 0;
      for (let i = 0; i < FRAME; i++) sum += f[i] * f[i];
      const rms = Math.min(1, Math.sqrt(sum / FRAME) * 4);
      // Quick to rise, slow to fall: what a level meter looks like. Muted: 0 (nothing is being listened to).
      if (isMuted) { lvl = 0; return; }
      lvl = rms > lvl ? lvl + (rms - lvl) * 0.6 : lvl + (rms - lvl) * 0.15;
      d.send("audio_frame", { seq: seq++, pcm: toInt16(f) });
    }

    async function checkDevice(my) {
      if (!S || S.myGen !== my || !S.deviceId) return;
      let list = [];
      try { list = await d.enumerateDevices(); } catch (_) { return; }
      if (!S || S.myGen !== my) return;
      if (!list.some((x) => x && x.kind === "audioinput" && x.deviceId === S.deviceId)) deviceLost("The microphone was disconnected.");
    }

    function deviceLost(message) {
      if (lost) return;
      lost = true;
      d.send("mic_error", { code: "DeviceLost", message });
      release();
    }

    function stopTracks(stream) { try { for (const t of stream.getTracks()) t.stop(); } catch (_) { /* gone already */ } }
    function closeCtx(ctx) { try { const p = ctx.close(); if (p && p.catch) p.catch(() => {}); } catch (_) { /* closed */ } }

    function release() {
      const s = S;
      S = null;
      if (!s) return;
      for (const n of s.nodes) { try { n.disconnect(); } catch (_) { /* not connected */ } }
      s.nodes[1].onaudioprocess = null;
      if (s.offDevice) { try { s.offDevice(); } catch (_) { /* gone */ } }
      stopTracks(s.stream);
      closeCtx(s.ctx);
      fill = 0; lvl = 0;
    }

    // Every track stopped (the system's microphone light goes off); a pending open() is cancelled.
    function close() { gen++; release(); }

    return {
      open,
      close,
      muted(on) { isMuted = !!on; if (isMuted) { fill = 0; lvl = 0; } },   // push-to-talk up: no frames (a half frame is dropped)
      level: () => lvl,
      active: () => !!S,
      // What the browser actually applied (echoCancellation, sampleRate, deviceId, …), for the log and the tests.
      settings: () => (S && S.track && S.track.getSettings ? S.track.getSettings() : null),
    };
  }

  make.Resampler = Resampler;
  make.toInt16 = toInt16;
  make.FRAME = FRAME;
  make.RATE = RATE;
  make.bufferSizeFor = bufferSizeFor;
  if (typeof module !== "undefined" && module.exports) module.exports = make; else window.KURAL_VM_CAPTURE = make;
})();
