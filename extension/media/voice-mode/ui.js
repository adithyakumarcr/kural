// Voice mode on the chat page (the host half is lib/voice-mode): the button beside the mic, and while it's on, a bar
// above the box that always shows whether Kural is listening (with the microphone's level), what it heard, what it's
// saying, the Claude Code job and an approval it waits for. It wires the microphone (voice-mode/capture.js) and the
// player (voice-mode/player.js) to Kural. Everything Kural says to the page comes as {type: "voiceMode", tabId, m}.
// Loaded by chat.js as a plain script (window.KURAL_VOICE_MODE = make) and by tests with require().
(function () {
  const V = 1;
  const LABEL = { IDLE: "Voice mode", LISTENING: "Listening", THINKING: "Thinking", SPEAKING: "Speaking", INTERRUPTED: "Listening" };
  const ICON = { IDLE: "voice-mode", LISTENING: "mic", THINKING: "loading", SPEAKING: "unmute", INTERRUPTED: "mic" };

  function make(d) {
    // d: el, icon, post(msg), tab() → the shown chat, now(), every(fn, ms) → id, stopEvery(id), media {getUserMedia,
    //   AudioContext, enumerateDevices?}, capture(deps) / player(deps) (window.KURAL_VM_CAPTURE / KURAL_VM_PLAYER), isMac
    const S = { on: false, starting: false, tabId: null, state: "IDLE", working: false, approval: false, heard: "", heardFinal: false,
      saying: "", job: "", setup: null, error: "", mode: "conversation", level: 0, cap: null, play: null, levelTimer: null, ptt: false, tap: false };
    const send = (type, fields = {}) => d.post({ type: "voiceMode", tabId: S.tabId, m: { type, v: V, ts: d.now(), ...fields } });
    const button = d.el("button", { class: "vm-btn", "aria-label": "Voice mode", "aria-pressed": "false",
      title: `Voice mode (${d.isMac ? "Cmd+Alt+Shift+V" : "Ctrl+Alt+Shift+V"})\nTalk with Claude out loud: just speak, pause, and it answers. Talk over it to interrupt. Real work goes to this chat's Claude and shows here. Listening and the voice run on this computer; only the words go to Claude.`,
      onclick: () => toggle() }, d.icon("voice-mode"));
    const bar = d.el("div", { class: "vm-bar hidden", role: "status", "aria-live": "polite" });

    function toggle() {
      const t = d.tab();
      if (S.on || S.starting) return stop();
      if (!t || t.visiting) return;
      S.starting = true; S.tabId = t.id; S.error = ""; S.setup = null; S.heard = ""; S.saying = ""; S.job = "";
      const p = player(); if (p && p.unlock) p.unlock();   // (in the click: the page may play sound from now on)
      send("control", { action: "enable" });
      render();
    }

    function stop() {
      if (S.tabId) send("control", { action: "disable" });
      closeMic();
      if (S.play) S.play.reset();
      Object.assign(S, { on: false, starting: false, state: "IDLE", working: false, approval: false, setup: null });
      render();
    }

    // ── the microphone and the player ────────────────────────────────────────────────────────────
    async function openMic(m) {
      if (!d.capture) return fail("Voice mode's microphone code is missing from this build.");
      S.mode = m.mode; S.tap = !!m.tap;
      if (!S.cap) S.cap = d.capture({ getUserMedia: d.media.getUserMedia, AudioContext: d.media.AudioContext, enumerateDevices: d.media.enumerateDevices,
        onDeviceChange: d.media.onDeviceChange, send, now: d.now });
      try {
        await S.cap.open({ deviceId: m.device || undefined, ptt: m.mode === "pushToTalk" });
        if (m.mode === "pushToTalk") S.cap.muted(true);
      } catch (e) { /* capture already sent mic_error; Kural turns voice mode off */ }
      if (!S.levelTimer) S.levelTimer = d.every(() => { const l = S.cap && S.cap.active() ? S.cap.level() : 0; if (Math.abs(l - S.level) > 0.02) { S.level = l; renderLevel(); } }, 100);
      render();
    }

    function closeMic() {
      if (S.cap) S.cap.close();
      if (S.levelTimer) { d.stopEvery(S.levelTimer); S.levelTimer = null; }
      S.level = 0;
    }

    function player() {
      // (tap is read when used: the player is made in the click, before open_mic says whether the tests want it)
      if (!S.play && d.player) S.play = d.player({ AudioContext: d.media.AudioContext, send, now: d.now, every: d.every, stopEvery: d.stopEvery, get tap() { return S.tap; } });
      return S.play;
    }

    function pttDown() { if (!S.on || S.mode !== "pushToTalk" || S.ptt) return; S.ptt = true; if (S.cap) S.cap.muted(false); send("control", { action: "ptt_down" }); render(); }
    function pttUp() { if (!S.ptt) return; S.ptt = false; if (S.cap) S.cap.muted(true); send("control", { action: "ptt_up" }); render(); }

    // ── what Kural says ──────────────────────────────────────────────────────────────────────────
    function onHost(msg) {
      const m = msg.m || {};
      if (msg.tabId && S.tabId && msg.tabId !== S.tabId && m.type !== "state") return;
      switch (m.type) {
        case "state":
          S.state = m.state; S.working = m.working; S.approval = !!m.approval;
          if (m.state === "IDLE") { if (S.on || S.starting) { closeMic(); if (S.play) S.play.reset(); } S.on = false; S.starting = false; }
          else { S.on = true; S.starting = false; }
          if (m.state === "LISTENING" && S.heardFinal) { S.heard = ""; S.heardFinal = false; }
          break;
        case "open_mic": openMic(m); break;
        case "close_mic": closeMic(); break;
        case "transcript_partial": S.heard = m.text; S.heardFinal = false; if (S.state !== "SPEAKING") S.saying = ""; break;
        case "transcript_final": S.heard = m.text; S.heardFinal = true; break;
        case "assistant_text": S.saying = m.chunkId === 0 ? m.text : `${S.saying} ${m.text}`.slice(-400); break;
        case "audio_chunk": { const p = player(); if (p) { p.enqueue(m); S.muted = !!(p.suspended && p.suspended()); } break; }
        case "end_of_turn": { const p = player(); if (p) p.endOfTurn(m.turnId, m.lastChunkId); else send("playback_finished", { turnId: m.turnId }); break; }
        case "duck": if (S.play) S.play.duck(m.turnId, m.level, m.rampMs); break;
        case "unduck": if (S.play) S.play.unduck(m.turnId, m.rampMs); break;
        case "stop_playback":
          if (S.play) S.play.stop(m.turnId, m.fadeMs, m.reason);
          else send("playback_stopped", { turnId: m.turnId, heardUpToChunk: 0, heardUpToMs: 0, reason: m.reason });
          break;
        case "job_status": S.job = m.phase === "done" || m.phase === "failed" || m.phase === "stopped" ? "" : m.text; break;
        case "setup": S.setup = m; S.starting = m.phase !== "failed"; if (m.phase === "failed") { S.error = m.message || "Voice mode couldn't be set up."; S.setup = null; } break;
        case "error": if (m.code === "notice") S.notice = m.message; else { S.error = m.message; } break;
      }
      render();
    }

    function fail(message) { S.error = message; stop(); }

    // ── drawing ──────────────────────────────────────────────────────────────────────────────────
    const btn = (label, onclick, cls = "") => d.el("button", { class: `cb ${cls}`.trim(), onclick }, label);
    let levelEl = null;
    function renderLevel() { if (levelEl) levelEl.style.width = `${Math.round(Math.min(1, S.level * 4) * 100)}%`; }

    function render() {
      const t = d.tab(), here = !t || !S.tabId || t.id === S.tabId;
      button.classList.toggle("on", S.on || S.starting);
      button.setAttribute("aria-pressed", String(S.on || S.starting));
      button.disabled = !!(t && t.visiting) && !S.on;
      const kids = [];
      levelEl = null;
      if (S.setup && S.setup.phase === "consent") {
        kids.push(d.icon("voice-mode-download"), d.el("span", { class: "enh-text" }, S.setup.message || "Voice mode needs a download."),
          btn("Download and start", () => { send("control", { action: "consent" }); S.setup = { phase: "downloading", pct: 0 }; render(); }, "primary"),
          btn("Not now", () => { send("control", { action: "decline" }); S.setup = null; S.starting = false; render(); }));
      } else if (S.setup && S.setup.phase !== "ready") {
        kids.push(d.icon("loading", "codicon-modifier-spin"), d.el("span", { class: "enh-text" }, `${S.setup.message || "Setting up voice mode…"}${typeof S.setup.pct === "number" ? ` ${S.setup.pct}%` : ""}`),
          btn("Cancel", () => stop()));
      } else if (S.on || S.starting) {
        const st = S.starting && !S.on ? "starting" : S.state;
        const live = d.el("span", { class: "vm-level" });
        levelEl = d.el("span", { class: "vm-level-fill" });
        live.append(levelEl);
        const head = d.el("span", { class: `vm-state vm-${String(st).toLowerCase()}` },
          d.icon(st === "starting" ? "loading" : ICON[st] || "mic", st === "THINKING" || st === "starting" ? "codicon-modifier-spin" : ""),
          d.el("span", {}, st === "starting" ? "Starting" : S.mode === "pushToTalk" && st === "LISTENING" && !S.ptt ? "Hold to talk" : LABEL[st] || st));
        const words = S.state === "SPEAKING" || (S.saying && !S.heard) ? S.saying : S.heard;
        kids.push(head, live, d.el("span", { class: `enh-text vm-words${S.state === "SPEAKING" ? " kural" : ""}` }, words || (S.state === "LISTENING" ? "Go ahead, I'm listening." : "")));
        if (S.mode === "pushToTalk" && S.on) {
          const hold = d.el("button", { class: `cb vm-hold${S.ptt ? " down" : ""}`, title: "Hold while you talk (or hold Space)" }, d.icon("mic"), "Hold");
          hold.addEventListener("pointerdown", (e) => { e.preventDefault(); pttDown(); });
          for (const ev of ["pointerup", "pointerleave", "pointercancel"]) hold.addEventListener(ev, () => pttUp());
          kids.push(hold);
        }
        kids.push(btn(d.icon("close"), () => stop(), "x vm-end"));
      } else if (S.error) {
        kids.push(d.icon("warning"), d.el("span", { class: "enh-text" }, S.error), btn(d.icon("close"), () => { S.error = ""; render(); }, "x"));
      }
      const extra = [];
      if ((S.on || S.starting) && S.working) {
        extra.push(d.el("div", { class: "vm-job" }, d.icon("gear", "codicon-modifier-spin"),
          d.el("span", { class: "enh-text" }, S.job ? `Claude Code: ${S.job}` : "Claude Code is working"),
          btn("Stop job", () => send("control", { action: "stop_job" }))));
      }
      if ((S.on || S.starting) && S.approval) {
        extra.push(d.el("div", { class: "vm-approval" }, d.icon("shield"), d.el("span", { class: "enh-text" }, "Say yes or no, or:"),
          btn("Allow", () => send("control", { action: "approve" }), "primary"), btn("Don't allow", () => send("control", { action: "deny" }))));
      }
      if (S.muted && (S.on || S.starting)) {
        extra.push(d.el("div", { class: "vm-notice" }, d.icon("mute"), d.el("span", { class: "enh-text" }, "The browser is holding back the sound."),
          btn("Turn on sound", () => { const p = player(); S.muted = !(p && p.unlock && p.unlock()); setTimeout(() => { S.muted = !!(S.play && S.play.suspended()); render(); }, 150); render(); }, "primary")));
      }
      if (S.notice && (S.on || S.starting)) { extra.push(d.el("div", { class: "vm-notice" }, d.icon("info"), d.el("span", { class: "enh-text" }, S.notice))); }
      const row = d.el("div", { class: "vm-row" }, ...kids);
      bar.replaceChildren(row, ...extra);
      bar.classList.toggle("hidden", !here || !kids.length);
      bar.classList.toggle("err", !S.on && !S.starting && !!S.error);
      renderLevel();
    }

    // Space held while the bar has focus = push-to-talk (Escape ends voice mode, see escape()).
    bar.addEventListener("keydown", (e) => { if (e.code === "Space" && !e.repeat) { e.preventDefault(); pttDown(); } });
    bar.addEventListener("keyup", (e) => { if (e.code === "Space") { e.preventDefault(); pttUp(); } });

    // The chat shown changed: the bar belongs to the chat voice mode runs in.
    function tabChanged() { render(); }
    function escape() { if (S.on || S.starting) { stop(); return true; } return false; }

    render();
    const api = { button, bar, toggle, onHost, tabChanged, escape, state: () => ({ ...S, cap: !!S.cap, play: !!S.play }) };
    if (typeof window !== "undefined") window.__kuralVoiceMode = api;   // (for the developer tools: what the bar knows)
    return api;
  }

  if (typeof window !== "undefined") window.KURAL_VOICE_MODE = make;
  if (typeof module !== "undefined") module.exports = make;
})();
