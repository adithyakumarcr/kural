// The microphone. Each open() is a stream of its own that is really closed again (the light of the system goes off): nothing listens
// between two sentences. What stays is only a sound context without a device, so that the next start costs no time.
const RATE = 16000, WHY = { NotAllowedError: "no", SecurityError: "no", NotFoundError: "none", OverconstrainedError: "none", NotReadableError: "busy", AbortError: "busy" };
const fail = (why) => Object.assign(new Error(why), { why });

/** asking(): macOS has its question about the microphone open, so nobody answers yet and nothing is wrong. module(): the address of pcm.worklet.js. Everything is given in the tests. */
export function createMic({ media = () => navigator.mediaDevices, Ctx = globalThis.AudioContext, Node = globalThis.AudioWorkletNode, module = async () => (await import("./pcm.worklet.js?url&no-inline")).default, wait = 8000, asking = () => false } = {}) {
  let ctx = null, ready = null, users = 0; const knows = new WeakSet();
  function warm() {
    if (ready) return ready;
    // sinkId none: it opens no loudspeaker, it only needs the clock
    try { ctx = new Ctx({ sampleRate: RATE, latencyHint: "interactive", sinkId: { type: "none" } }); } catch { ctx = new Ctx({ sampleRate: RATE }); }
    ready = module().then((url) => ctx.audioWorklet.addModule(url)).then(() => { if (!users) ctx.suspend(); });
    ready.catch(() => { ready = null; });
    return ready;
  }
  // raw: in a conversation. The browser's echo cancellation takes his words out together with Kural's when both speak; helper/kural_voice/echo.py doesn't
  const want = (id, raw) => ({ audio: { ...(id ? { deviceId: { exact: id } } : {}), channelCount: 1, echoCancellation: !raw, noiseSuppression: !raw, autoGainControl: !raw }, video: false });
  const stop = (s) => s.getTracks().forEach((t) => t.stop());
  /** The chosen one isn't plugged in: the system's own is better than nothing. A device that doesn't answer must not hang. */
  async function stream(id, raw) {
    const m = media(); if (!m?.getUserMedia) throw fail("none");
    let late = false, t; const get = m.getUserMedia(want(id, raw)).catch((e) => { if (id && WHY[e.name] === "none") return m.getUserMedia(want("", raw)); throw e; }).then((s) => { if (late) stop(s); return s; });
    try { return await Promise.race([get, new Promise((_, no) => { const over = () => { if (asking()) t = setTimeout(over, wait); else { late = true; no(fail("busy")); } }; t = setTimeout(over, wait); })]); } catch (e) { throw e.why ? e : fail(WHY[e.name] || "busy"); } finally { clearTimeout(t); }
  }
  /** onPiece(Int16Array), onLevel(0..1), onGone(): it was unplugged. player: a conversation. It listens in the player's own context and the pieces hold what is played too. -> {close(), peak()} */
  async function open({ id = "", player = null, onPiece = () => {}, onLevel = () => {}, onGone = () => {} } = {}) {
    users++; let s = null, over = null, peak = 0, soft = 0;
    const leave = () => { if (--users === 0) ctx?.suspend(); };      // (the player's own context looks after itself)
    let ctx_ = null; try { const w = player ? null : warm(); s = await stream(id, !!player); if (player) { ctx_ = player.join(); if (!knows.has(ctx_)) { await ctx_.audioWorklet.addModule(await module()); knows.add(ctx_); } } else { await w; await ctx.resume(); ctx_ = ctx; } } catch (e) { if (s) stop(s); if (ctx_ && player) player.leave(); leave(); throw e.why ? e : fail("busy"); }
    const track = s.getAudioTracks()[0], from = ctx_.createMediaStreamSource(s), node = new Node(ctx_, "pcm", { numberOfInputs: player ? 2 : 1, numberOfOutputs: 0, channelCount: 1, channelCountMode: "explicit", ...(player ? { processorOptions: { two: true } } : {}) });
    let ended = () => {};
    node.port.onmessage = ({ data: d }) => {
      if (d.pcm) onPiece(d.pcm);
      if (d.level !== undefined && !over) { peak = Math.max(peak, d.peak); const v = Math.min(1, Math.sqrt(d.level) * 2); soft = v > soft ? soft + (v - soft) * 0.7 : soft + (v - soft) * 0.25; onLevel(soft); }   // quick up, slow down: how a level looks alive
      if (d.end) ended();
    };
    from.connect(node);
    player?.out.connect(node, 0, 1);
    const close = () => (over ||= (async () => {
      await new Promise((r) => { ended = r; node.port.postMessage("end"); setTimeout(r, 200); });   // the last piece, then really closed
      from.disconnect(); if (player) { player.out.disconnect(node); player.leave(); } node.port.onmessage = null; stop(s); leave(); onLevel(0);
    })());
    track.addEventListener("ended", () => { if (!over) { close(); onGone(); } });
    return { close, peak: () => peak, label: track.label };
  }
  /** What there is to choose from: [{id, t}], and the name of the one the system takes. */
  async function list() {
    const all = (await media()?.enumerateDevices?.().catch(() => [])) || [], ins = all.filter((d) => d.kind === "audioinput" && d.deviceId);
    const name = (d) => d.label.replace(/^(Default|Communications) - /, "").replace(/ \([\da-f]{4}:[\da-f]{4}\)$/i, "");
    return { system: name(ins.find((d) => d.deviceId === "default") || { label: "" }), list: ins.filter((d) => !["default", "communications"].includes(d.deviceId)).map((d, i) => ({ id: d.deviceId, t: name(d) || `Microphone ${i + 1}` })) };
  }
  return { open, list, warm };
}
