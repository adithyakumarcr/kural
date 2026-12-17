// Voice mode's conductor, the pure half (no vscode, no I/O): step(ctx, event) → {ctx, effects}. The effect runner
// (conductor.js) does what the effects say and turns what happens into events; this file only decides. States:
//   IDLE · LISTENING · THINKING (the talker is writing, nothing audible yet) · SPEAKING · INTERRUPTED (the user talked over
//   Kural: playback is fading, waiting for the page's bookmark)
// plus `working` (a Claude Code job runs in the chat) beside any of them. Every assistant turn has a turnId; events that
// carry an older turnId are stale and change nothing (a cancelled talker's last tokens, a chunk that was still playing).
// Interrupting while working stops the talker, never the job: only "stop the job" does (stop_job_requested).

const STATES = ["IDLE", "LISTENING", "THINKING", "SPEAKING", "INTERRUPTED"];
const PROGRESS_EVERY_MS = 25000;   // at most one spoken progress update this often (more on screen)

function initial() {
  return { state: "IDLE", working: false, turnId: 0, pendingUser: "", pendingTurn: null, approval: null, queue: [],
    userSpeaking: false, lastProgressAt: -Infinity, kind: null, lastUserText: "" };
}

// What counts as a clear yes to "Go ahead?": a yes word near the start and no no-word anywhere. Anything else is no.
const YES = /^\s*(yes|yeah|yep|yup|sure|ok|okay|go ahead|do it|please do|approved?|affirmative|correct|right|absolutely|definitely)\b/i;
const NO = /\b(no|nope|not|don'?t|do not|stop|wait|cancel|never|hold on|hang on|negative)\b/i;
const isClearYes = (text) => YES.test(String(text || "")) && !NO.test(String(text || ""));

const STALE_CHECKED = new Set(["first_audio_ready", "playback_finished", "playback_stopped", "talker_done", "talker_failed",
  "nothing_to_say", "delegate", "stop_job_requested", "interrupt"]);

// The next thing Kural says by itself (a job finished, an approval, a progress update), when nobody is talking.
function flush(c, fx) {
  if (c.state !== "LISTENING" || c.userSpeaking) return c;
  if (c.approval && !c.approval.asked) {
    c = { ...c, turnId: c.turnId + 1, state: "THINKING", kind: "approval", approval: { ...c.approval, asked: true } };
    fx.push({ type: "speak_fixed", turnId: c.turnId, text: c.approval.question, kind: "approval" });
    return c;
  }
  if (!c.queue.length) return c;
  const [next, ...rest] = c.queue;
  c = { ...c, queue: rest, turnId: c.turnId + 1, state: "THINKING", kind: next.kind };
  fx.push({ type: "talker_start", turnId: c.turnId, kind: next.kind, text: next.text });
  return c;
}

// A user turn: the talker starts on it (or it answers a waiting approval).
function userTurn(c, text, fx) {
  const said = [c.pendingUser, text].filter((s) => s && s.trim()).join(" ").trim();
  c = { ...c, pendingUser: "", pendingTurn: null };
  if (!said) return flush(c, fx);
  if (c.approval && c.approval.asked) {
    const allow = isClearYes(said);
    fx.push({ type: "history_user", text: said });
    fx.push({ type: "approval_answer", id: c.approval.id, allow, heard: said });
    c = { ...c, approval: null, turnId: c.turnId + 1, state: "THINKING", kind: "approval_ack" };
    fx.push({ type: "speak_fixed", turnId: c.turnId, text: allow ? "Okay, going ahead." : "Okay, I won't do that.", kind: "approval_ack" });
    return c;
  }
  c = { ...c, turnId: c.turnId + 1, state: "THINKING", kind: "user", lastUserText: said };
  fx.push({ type: "history_user", text: said });
  fx.push({ type: "talker_start", turnId: c.turnId, kind: "user", text: said });
  return c;
}

const stopTalking = (c, fx, reason) => {
  fx.push({ type: "talker_cancel", turnId: c.turnId }, { type: "tts_cancel", turnId: c.turnId });
  if (c.state === "SPEAKING" || c.state === "INTERRUPTED") fx.push({ type: "playback_stop", turnId: c.turnId, reason });
};

function step(ctx, ev) {
  const fx = [];
  let c = { ...ctx };
  const t = ev && ev.type;
  if (STALE_CHECKED.has(t) && Number.isInteger(ev.turnId) && ev.turnId !== c.turnId) return { ctx, effects: [{ type: "stale", event: t, turnId: ev.turnId, current: c.turnId }] };

  switch (t) {
    case "voice_enabled":
      if (c.state !== "IDLE") break;
      c = { ...initial(), turnId: c.turnId, working: c.working, state: "LISTENING" };
      fx.push({ type: "helper_start" }, { type: "open_mic" });
      break;

    case "voice_disabled":
    case "fatal_error":
      if (c.state === "IDLE") break;
      stopTalking(c, fx, "disable");
      if (c.state === "THINKING" || c.state === "SPEAKING") fx.push({ type: "history_assistant", turnId: c.turnId, heard: "partial" });
      fx.push({ type: "close_mic" }, { type: "helper_stop" });
      if (t === "fatal_error") fx.push({ type: "show_error", message: String(ev.message || "Voice mode stopped.") });
      c = { ...initial(), turnId: c.turnId, working: c.working };
      break;

    case "helper_lost":   // the voice helper died: Kural restarts it; what was being said is lost, the conversation isn't
      if (c.state === "IDLE") break;
      if (c.state === "THINKING" || c.state === "SPEAKING" || c.state === "INTERRUPTED") {
        stopTalking(c, fx, "stop");
        fx.push({ type: "history_assistant", turnId: c.turnId, heard: "partial" });
      }
      fx.push({ type: "show_notice", text: "Voice restarted." });
      c = { ...c, state: "LISTENING", pendingTurn: null, userSpeaking: false };
      c = flush(c, fx);
      break;

    case "user_speech":
      c = { ...c, userSpeaking: !!ev.speaking };
      if (ev.speaking && c.state === "THINKING" && c.kind === "user") {
        // You went on talking before Kural said anything: the reply is dropped, what you say next joins this turn.
        stopTalking(c, fx, "stop");
        fx.push({ type: "history_retract_user" });
        c = { ...c, state: "LISTENING", pendingUser: c.lastUserText || "", kind: null };
      } else if (!ev.speaking) c = flush(c, fx);
      break;

    case "turn_end":
      if (c.state === "IDLE") break;
      if (c.state === "LISTENING") { c = userTurn(c, String(ev.text || ""), fx); break; }
      if (c.state === "INTERRUPTED") { c = { ...c, pendingTurn: String(ev.text || "") }; break; }
      if (c.state === "THINKING" && c.kind === "user") {   // (only without a user_speech event first: start over with both)
        stopTalking(c, fx, "stop");
        fx.push({ type: "history_retract_user" });
        c = { ...c, state: "LISTENING", pendingUser: c.lastUserText || "" };
        c = userTurn(c, String(ev.text || ""), fx);
        break;
      }
      fx.push({ type: "dropped_turn", text: String(ev.text || ""), state: c.state });   // a backchannel while Kural talks
      break;

    case "first_audio_ready":
      if (c.state === "THINKING") { c = { ...c, state: "SPEAKING" }; fx.push({ type: "playback_start", turnId: c.turnId }); }
      break;

    case "nothing_to_say":   // the turn ended with no speech (only a delegation, or an empty reply)
      if (c.state !== "THINKING") break;
      fx.push({ type: "history_assistant", turnId: c.turnId, heard: "all" });
      c = flush({ ...c, state: "LISTENING", kind: null }, fx);
      break;

    case "playback_finished":
      if (c.state !== "SPEAKING") break;
      fx.push({ type: "history_assistant", turnId: c.turnId, heard: "all" });
      c = flush({ ...c, state: "LISTENING", kind: null }, fx);
      break;

    case "interrupt":   // the barge-in policy confirmed you're talking over Kural
      if (c.state !== "SPEAKING") break;
      fx.push({ type: "talker_cancel", turnId: c.turnId }, { type: "tts_cancel", turnId: c.turnId }, { type: "playback_stop", turnId: c.turnId, reason: "interrupt" });
      c = { ...c, state: "INTERRUPTED" };
      break;

    case "playback_stopped":
      if (c.state !== "INTERRUPTED") break;
      fx.push({ type: "history_truncate", turnId: c.turnId, heardUpToChunk: ev.heardUpToChunk, heardUpToMs: ev.heardUpToMs });
      c = { ...c, state: "LISTENING", kind: null };
      if (c.pendingTurn !== null) c = userTurn(c, c.pendingTurn, fx);
      else c = flush(c, fx);
      break;

    case "talker_done":   // (no state change: audio may still be coming; end_of_turn tells the page)
      fx.push({ type: "end_of_turn", turnId: c.turnId });
      break;

    case "talker_failed":
      if (c.state !== "THINKING") break;
      fx.push({ type: "show_error", message: String(ev.message || "Claude didn't answer.") });
      fx.push({ type: "speak_fixed", turnId: c.turnId, text: ev.spoken || "Sorry, I couldn't reach Claude. The details are on screen.", kind: "error" });
      break;

    case "delegate":
      if (c.working) { fx.push({ type: "job_followup", task: String(ev.task || "") }); break; }
      // (Kural has just said it started: the first spoken progress update waits the usual interval from now.)
      c = { ...c, working: true, lastProgressAt: Number.isFinite(ev.now) ? ev.now : c.lastProgressAt };
      fx.push({ type: "job_start", task: String(ev.task || ""), turnId: c.turnId });
      break;

    case "stop_job_requested":
      if (c.working) fx.push({ type: "job_stop" });
      break;

    case "job_progress": {
      if (!c.working) break;
      fx.push({ type: "show_job", phase: "progress", text: String(ev.text || "") });
      const now = Number(ev.now) || 0;
      if (now - c.lastProgressAt >= PROGRESS_EVERY_MS && !c.queue.some((q) => q.kind === "progress")) {
        c = { ...c, lastProgressAt: now, queue: [...c.queue, { kind: "progress", text: String(ev.text || "") }] };
        c = flush(c, fx);
      }
      break;
    }

    case "job_approval_needed":
      c = { ...c, approval: { id: ev.id, question: String(ev.question || "Claude Code wants to do something that needs your OK. Go ahead?"), asked: false } };
      fx.push({ type: "show_job", phase: "approval", text: c.approval.question });
      c = flush(c, fx);
      break;

    case "approval_resolved":   // answered with a click (or the job ended): nothing to ask any more
      if (c.approval && c.approval.id === ev.id) c = { ...c, approval: null };
      break;

    case "job_done":
    case "job_failed":
    case "job_stopped": {
      if (!c.working) break;
      const kind = t === "job_done" ? "job_done" : t === "job_failed" ? "job_failed" : "job_stopped";
      c = { ...c, working: false, approval: null, queue: [...c.queue.filter((q) => q.kind !== "progress"), { kind, text: String(ev.text || "") }] };
      fx.push({ type: "show_job", phase: t.slice(4), text: String(ev.text || "") });
      c = flush(c, fx);
      break;
    }

    default:
      fx.push({ type: "unknown_event", event: t });
  }
  return { ctx: c, effects: fx };
}

module.exports = { STATES, initial, step, isClearYes, PROGRESS_EVERY_MS };
