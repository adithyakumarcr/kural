// His shortcuts for messages: "/name" in the words stands for a text of his (S.shortcuts, kept by app/host/shortcuts). In a message one is a chip
// {k: "shortcut", t: name, in: true, data: the text for this message, fill?} that is matched by its name in the words, like an @name (mentions.js).
// No page in here: tested in ui/test.
import { parts, spans } from "./mentions.js";

/** A place to fill in: {file}, {what to check}. As app/host/claude/prompt.js PLACE. */
const PLACE = /\{[\p{L}][\p{L}\d _-]{0,39}\}/gu;
export const places = (text) => [...String(text || "").matchAll(PLACE)].map((m) => ({ from: m.index, to: m.index + m[0].length, name: m[0] }));
/** The next place from `at` on (back: the one before it), round the end. null: there is none. */
export function next(text, at, back = false) { const l = places(text); return (back ? l.findLast((p) => p.to <= at) || l.at(-1) : l.find((p) => p.from >= at) || l[0]) || null; }

export const chipOf = (s) => ({ k: "shortcut", t: s.name, in: true, data: s.text, ...(s.fill ? { fill: true } : {}) });
/** The chips of the message with those he only typed: "/name" by hand counts as picked. A skill he picked under the same name stays the skill. */
export function withTyped(text, chips, list = []) {
  if (!text.includes("/")) return chips; const have = new Set(chips.filter((c) => c.k === "shortcut" || c.k === "skill").map((c) => c.t)), more = list.filter((s) => !have.has(s.name)).map(chipOf), here = more.length ? new Set(spans(text, more).map((s) => s.chip)) : null;
  return here?.size ? [...chips, ...more.filter((c) => here.has(c))] : chips;
}
/** A message as plain words, to keep it: a shortcut in it as what it stands for (one in another isn't looked for). */
export const plain = (text, chips = []) => parts(text, chips.filter((c) => c.k === "shortcut")).map((p) => (p.chip ? p.chip.data : p.t)).join("");
/** A row of the "/" list was chosen (own: his shortcut): the chips then. A skill that has the name of a shortcut of his is marked as the skill he meant. */
export function took(r, chips, list = []) { const n = r.put?.slice(1), rest = chips.filter((c) => !(c.t === n && (r.own ? c.k === "skill" : c.k === "shortcut" || c.k === "skill"))), mark = !r.own && list.some((s) => s.name === n); return !n || (!mark && rest.length === chips.length) ? chips : mark ? [...rest, { k: "skill", t: n, in: true }] : rest; }
/** The box was emptied: what he writes now is a new start, so a name typed again means what it always means, with its places open. (An @name stays: Ctrl Z brings its word back.) */
export const anew = (chips) => (chips.some((c) => c.in && (c.k === "shortcut" || c.k === "skill")) ? chips.filter((c) => !(c.in && (c.k === "shortcut" || c.k === "skill"))) : chips);
/** The first one of these with a place he has not filled in. */
export const open = (chips) => chips.find((c) => c.k === "shortcut" && c.fill && places(c.data).length);
/** Rows for a list that opens at "/": his own come first, those that begin with what he typed before those that only hold it. */
export function matching(q, list = []) { const s = q.toLowerCase(), at = (x) => (x.name.startsWith(s) ? 0 : x.name.includes(s) ? 1 : x.text.toLowerCase().includes(s) && s.length > 2 ? 2 : 3); return list.map((x) => [at(x), x]).filter(([n]) => n < 3).sort((a, b) => a[0] - b[0] || a[1].name.localeCompare(b[1].name)).map(([, x]) => x); }
/** A name for a text: its first words. */
export const nameFrom = (text) => String(text || "").replace(/[@/]\S+/g, " ").toLowerCase().normalize("NFD").replace(/[^a-z0-9\s]/g, "").trim().split(/\s+/).slice(0, 3).join("-").slice(0, 30);
export const firstLine = (t) => String(t || "").replace(/\s+/g, " ").trim();
