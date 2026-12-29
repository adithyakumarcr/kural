// Agents who talk with each other (item "group"), without the page (ui/test/group.test.mjs): who is who, what stands under one name, and where his words go.
import { many, time } from "../../core/words.js"; import { parts } from "../../core/mentions.js";

const on = (it) => it.state === "run" || it.state === "pause";
/** The conversation that goes on in this chat: the chat box writes to it. Messages between agents that work are none. */
export const talking = (c) => c?.items.findLast((i) => i.k === "group" && !i.work && on(i)) || null;
/** chat -> {chat, t, sign, color: 1 to 6, does, model, out}. A role keeps its colour; who has none gets one that is free. */
export function faces(who = []) {
  const taken = new Set(who.map((w) => w.role?.color).filter(Boolean)), left = [1, 4, 2, 5, 3, 6].filter((n) => !taken.has(n)), free = left.length ? left : [1, 4, 2, 5, 3, 6]; let n = 0;
  return new Map(who.map((w) => [w.chat, { chat: w.chat, t: w.t, sign: w.role?.sign || "person", color: w.role?.color || free[n++ % free.length], does: w.role?.t && w.role.t !== w.t ? w.role.t : "", model: w.model || "", out: w.out || "" }]));
}
/** Does this message begin a new block: another one speaks, to somebody else, or much later. */
export const begins = (m, was) => !was || was.by !== m.by || (was.to || "") !== (m.to || "") || m.at - was.at > 6e5;
/** "@Maya, what do you think?" -> {to: her chat, text: "what do you think?"}. Without a name in front: {to, text} as they are. */
export function aimed(text, who = [], to = "") {
  const t = text.trimStart(), low = t.toLowerCase(), hit = [...who.filter((w) => !w.out), { chat: "", t: "everyone" }, { chat: "", t: "all" }].sort((a, b) => b.t.length - a.t.length).find((w) => w.t && low.startsWith("@" + w.t.toLowerCase()) && !/^[\p{L}\p{N}_-]/u.test(t.slice(w.t.length + 1)));
  if (!hit) return { to, text: text.trim() }; const rest = t.slice(hit.t.length + 1).replace(/^\s*[,:]?\s*/, "").trim(); const more = rest.toLowerCase().replace(/^(and|und|&)\s+/, ""); if (rest[0] === "@" || (more.length < rest.length && (more[0] === "@" || who.some((w) => w.t && more.startsWith(w.t.toLowerCase()))))) return { to: "", text: text.trim() }; /* two names: for all */ return { to: hit.chat, text: rest || text.trim() };
}
/** A conversation that is over, and he speaks to one of them by name: it goes on with his words. Else null: they are for Kural. */
export function again(c, text) { const g = c?.items.findLast((i) => i.k === "group" && !i.work), to = g && !on(g) && c.status === "idle" ? aimed(text, g.who, "-").to : ""; return to && to !== "-" ? g : null; }
/** What stands under it when it is over. */
export function ended(it) {
  const n = many(it.turns || 0, "turn"), s = Math.round((it.ms || 0) / 1000), how = it.state === "stopped" ? `Stopped after ${n}` : it.state === "err" ? `Ended after ${n}` : `${n}${s ? ` in ${time(s)}` : ""}`;
  return !it.why ? how : it.state === "done" && /^\d+ turns?\b/.test(it.why) ? it.why : `${how}. ${it.why}`;      // "20 turns, as agreed." says it itself
}
/** All of it as text, to copy. */
export const written = (it) => { const f = faces(it.who); return it.list.map((m) => `**${nameOf(m.by, f)}${m.to ? ` to ${nameOf(m.to, f)}` : ""}:** ${m.t}`).join("\n\n"); };
export const nameOf = (by, f) => (by === "me" ? "You" : by === "lead" ? "Kural" : f.get(by)?.t || "Agent");
/** His words with what he added, as text: the agents get nothing else. A file is named by its path. -> {text} | {no: what can't go along} */
export function asText(text, chips = []) {
  const top = chips.filter((c) => !c.in && c.k !== "open"), no = top.find((c) => !c.path && !(typeof c.data === "string" && (c.k === "paste" || (c.k === "file" && !c.keep)))); if (no) return { no: no.t };
  const words = parts(text, chips).map((p) => (p.chip?.k === "shortcut" ? p.chip.data : p.chip?.path ? `\`${p.chip.path}\`` : p.t)).join("");
  return { text: [words, ...top.map((c) => (c.path ? `\`${c.path}\`` : c.k === "file" ? `${c.t}:\n${c.data}` : c.data))].filter((x) => x.trim()).join("\n\n") };
}
/** The items of a turn as they are read: what the leading AI said when it had begun a conversation ("They discuss it now.") stands before it, or it would hang under it all the time. */
export function inOrder(L) {
  if (!L.some((i) => i.k === "group" && !i.work)) return L; const from = L.findIndex((i) => i.k === "group" && !i.work), out = L.filter((i, n) => !(n > from && i.k === "stop" && i.over));      // (stopped and gone on: its own line says where it stands)
  for (const g of L.filter((i) => i.k === "group" && !i.work)) { const end = on(g) ? Infinity : g.list.at(-1)?.at || g.at, a = out.indexOf(g); let z = a + 1; while (out[z] && /^(ans|think|step)$/.test(out[z].k) && out[z].at <= end) z++; out.splice(a, 1); out.splice(z - 1, 0, g); }
  return out;
}
