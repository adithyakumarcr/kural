// The words of the agents' card, without the page (ui/test/agents.test.mjs). A line: {chat, t, model, state, now, t0, ms, why?, files?}
import { many, time } from "../../core/words.js";

// working leans and moves, amber waits for him, red failed, finished stands upright. Waiting and stopped lean, still and grey
export const SLASH = { wait: "still", run: "run", ask: "ask", ok: "new", err: "bad", stopped: "still" };
export const count = (list) => list.reduce((n, x) => ({ ...n, [x.state]: (n[x.state] || 0) + 1 }), { wait: 0, run: 0, ask: 0, ok: 0, err: 0, stopped: 0 });
/** What one agent does, or how it ended, in as few words as it takes. */
export function word(x) {
  if (x.state === "run") return String(x.now || "Working").replace(/`/g, "");
  if (x.state === "ok") return x.files ? `${many(x.files, "file")} changed` : "Done";
  if (x.state === "err") return x.why || "Failed";
  if (x.state === "stopped") return x.why ? `Stopped, ${x.why}` : "Stopped";      // "Stopped, Kural was closed"
  return x.state === "ask" ? "Needs you" : "Waits";
}
export const trouble = (it) => it.list.some((x) => x.state !== "ok");
/** The one line when they are over. Never "done" for something that wasn't. */
export function said(it, secs) {
  const n = count(it.list), rest = n.stopped + n.wait + n.run + n.ask;
  if (Math.max(rest, n.err) === it.list.length) return `${many(it.list.length, "agent")} ${rest ? "stopped" : "failed"} after ${time(secs)}`;
  return [`${many(it.list.length, "agent")} worked ${time(secs)}`, n.err && `${n.err} failed`, rest && `${rest} stopped`].filter(Boolean).join(", ");
}
