// The words of the agents' card, without the page (ui/test/agents.test.mjs). A line: {chat, t, model, role?, state, now, t0, ms, why?, files?, tok?}
import { many, time } from "../../core/words.js";

// working leans and moves, amber waits for him, red failed, finished stands upright. Waiting and stopped lean, still and grey
export const SLASH = { wait: "still", run: "run", ask: "ask", ok: "new", err: "bad", stopped: "still" };
export const count = (list) => list.reduce((n, x) => ({ ...n, [x.state]: (n[x.state] || 0) + 1 }), { wait: 0, run: 0, ask: 0, ok: 0, err: 0, stopped: 0 });
/** What one agent does, or how it ended, in as few words as it takes. low: those that wait do so because the computer has no memory left. */
export function word(x, low) {
  if (x.state === "run") return String(x.now || "Working").replace(/`/g, "");
  if (x.state === "ok") return x.files ? `${many(x.files, "file")} changed` : "Done";
  if (x.state === "err") return x.why || "Failed";
  if (x.state === "stopped") return !x.why ? "Stopped" : /[.!?]$/.test(x.why) ? x.why : `Stopped, ${x.why}`;      // "Stopped, Kural was closed", but "No internet. Kural continues when you are back."
  return x.state === "ask" ? "Needs you" : low ? "Waits for memory" : "Waits";
}
/** The role beside an agent's name, unless its name says it already: "Critic of the slider" needs no "Critic". */
export const job = (x) => (x.role?.t && !x.t.toLowerCase().includes(x.role.t.toLowerCase()) ? x.role.t : "");
export const trouble = (it) => it.list.some((x) => x.state !== "ok");
/** The one line when they are over. Never "done" for something that wasn't. */
export function said(it, secs) {
  const n = count(it.list), rest = n.stopped + n.wait + n.run + n.ask;
  if (Math.max(rest, n.err) === it.list.length) return `${many(it.list.length, "agent")} ${rest ? "stopped" : "failed"} after ${time(secs)}`;
  return [`${many(it.list.length, "agent")} worked ${time(secs)}`, n.err && `${n.err} failed`, rest && `${rest} stopped`].filter(Boolean).join(", ");
}

// ---------- many of them: a line for each would be a wall, so they stand in groups, those that need him first
export const FEW = 12, GROUPS = [["ask", "Need you"], ["err", "Failed"], ["stopped", "Stopped"], ["run", "Working"], ["wait", "Waiting"], ["ok", "Done"]];
/** The rows of the list: {cap, n} for a group, then its agents {x: chat}. */
export function grouped(list, low) { const by = {}; for (const x of list) (by[x.state] ||= []).push(x); return GROUPS.flatMap(([k, t]) => (by[k] ? [{ k, cap: k === "wait" && low ? "Waiting for memory" : k === "ask" && by[k].length === 1 ? "Needs you" : t, n: by[k].length }, ...by[k].map((x) => ({ k, x: x.chat }))] : [])); }
/** "840", "12 k", "1.2 M" */
export const short = (n) => (n < 1000 ? String(n) : n < 1e6 ? `${Math.round(n / 1000)} k` : `${(n / 1e6).toFixed(n < 1e7 ? 1 : 0)} M`);
/** What they took so far, and what is left of the plan. win: [name, {used}] of the window that ends first, or nothing. */
export function took(list, win) { const n = list.reduce((a, x) => a + (x.tok || 0), 0), left = win?.[1] ? Math.max(0, 100 - Math.round(win[1].used)) : -1; return [n >= 1000 && `${short(n)} tokens`, n >= 1000 && left >= 0 && `${left} % of the ${{ "5 hours": "5 hours", Week: "week", Month: "month" }[win[0]] || "plan"} left`].filter(Boolean).join(", "); }
