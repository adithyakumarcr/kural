// @ in the box: a name that stands in the words ("@preflow.py") is one piece. The textarea stays a textarea (undo, IME, dictation,
// drafts); which file a name means is a chip of the message with in: true, matched by the name itself, which is unique in it.
const BEFORE = /[\s([{"'`]/, AFTER = /^(?![\w/\\@-])(?!\.\w)/;

/** How a chip's name is written in the words: a file and a chat with "@", his shortcuts and skills with "/". */
export const written = (c) => (c.k === "shortcut" || c.k === "skill" ? "/" : "@") + c.t;

/** Where the names stand in the text: [{from, to, chip}], the longer name first where one begins like another. */
export function spans(text, chips = []) {
  const out = [], free = (a, b) => out.every((s) => b <= s.from || a >= s.to);
  for (const chip of chips.filter((c) => c.in && c.t).sort((a, b) => b.t.length - a.t.length)) {
    const w = written(chip);
    for (let i = text.indexOf(w); i >= 0; i = text.indexOf(w, i + 1)) { const to = i + w.length; if ((!i || BEFORE.test(text[i - 1])) && AFTER.test(text.slice(to)) && free(i, to)) out.push({ from: i, to, chip }); }
  }
  return out.sort((a, b) => a.from - b.from);
}
/** What goes with the message: every chip, and of the names only those that still stand in it. */
export function used(text, chips = []) { const here = new Set(spans(text, chips).map((s) => s.chip)); return chips.filter((c) => !c.in || here.has(c)); }
/** The text in parts, to draw it: [{t}] and [{t, chip}]. */
export function parts(text, chips) {
  const out = []; let at = 0;
  for (const s of spans(text, chips)) { if (s.from > at) out.push({ t: text.slice(at, s.from) }); out.push({ t: text.slice(s.from, s.to), chip: s.chip }); at = s.to; }
  if (at < text.length) out.push({ t: text.slice(at) });
  return out;
}

/** The name for a file: the shortest end of its path that no other of these files has, and no other file in the message. */
export function nameFor(path, others, chips = [], shown = (p) => p) {
  const l = shown(path).split("/"), rest = others.filter((p) => p !== path).map((p) => "/" + shown(p));
  const mine = chips.find((c) => c.in && c.path === path); if (mine) return mine.t;
  for (let n = 1; n < l.length; n++) { const t = l.slice(-n).join("/"); if (!rest.some((p) => p.endsWith("/" + t)) && !chips.some((c) => c.in && c.t === t)) return t; }
  return l.join("/");
}
/** A chat by its title; two of one title are numbered. */
export function chatName(title, id, chips = []) {
  const mine = chips.find((c) => c.in && c.chat === id); if (mine) return mine.t;
  let t = title, n = 2; while (chips.some((c) => c.in && c.t === t)) t = `${title} ${n++}`; return t;
}

/** Is this a good match, not only letters strewn over a long name: the words in one piece, or a few beginnings of words. */
export function fits(q, path) {
  const s = q.toLowerCase().replace(/\s+/g, ""); if (!s) return true;
  if (path.toLowerCase().includes(s)) return true;
  const name = s.includes("/") ? path : path.split("/").pop(), low = name.toLowerCase();
  const starts = (i) => !i || /[-_./ ]/.test(name[i - 1]) || (/[A-Z]/.test(name[i]) && /[a-z\d]/.test(name[i - 1]));
  const seen = new Map();
  // the fewest pieces the letters can be found in, each piece beginning a word (or following the letter before)
  const least = (i, from, joined) => {
    if (i === s.length) return 0; const key = `${i} ${from} ${joined}`; if (seen.has(key)) return seen.get(key); let best = Infinity;
    if (joined && low[from] === s[i]) best = least(i + 1, from + 1, true);
    for (let k = from; k < low.length; k++) if (low[k] === s[i] && starts(k)) best = Math.min(best, 1 + least(i + 1, k + 1, true));
    seen.set(key, best); return best;
  };
  return s.length <= 60 && least(0, 0, false) <= 3;
}

/** The selection after it moved: never inside a name. by: "pointer" takes what it touches; a key goes on the way it was going. */
export function snap(list, s, e, back, was, by) {
  const inside = (p) => list.find((x) => p > x.from && p < x.to), near = (x, p) => (p - x.from < x.to - p ? x.from : x.to);
  if (s === e) { const x = inside(s); if (!x) return [s, e]; const p = by === "pointer" || was === null || was === s ? near(x, s) : s > was ? x.to : x.from; return [p, p]; }
  let a = s, b = e; const x = inside(a), y = inside(b);
  if (by === "pointer" || was === null) return [x ? x.from : a, y ? y.to : b];
  // the end that moves goes on its way (so Shift and an arrow also gives a name back), the other one stays whole
  if (back) { if (x) a = a > was ? x.to : x.from; if (y) b = y.to; } else { if (y) b = b < was ? y.from : y.to; if (x) a = x.from; }
  return a <= b ? [a, b] : [b, a];
}
/** What he types or pastes, with a space where it would stand against a name, or a name it brings against a word, and so
 *  take its colour. -> [the text to insert, where the caret goes in it] */
export function spaced(text, s, e, ins, chips = []) {
  const head = text.slice(0, s), tail = text.slice(e), list = spans(text, chips), mine = spans(ins, chips);
  const before = (list.some((x) => x.to === s) && !AFTER.test(ins + tail)) || (mine[0]?.from === 0 && !!head && !BEFORE.test(head.at(-1))) ? " " : "";
  const after = (list.some((x) => x.from === e) && !BEFORE.test(ins.at(-1) || " ")) || (mine.at(-1)?.to === ins.length && !!tail && !AFTER.test(tail)) ? " " : "";
  return [before + ins + after, before.length + ins.length];
}
/** Backspace and Delete: the range to take, when a name is in the way. null: the textarea does it itself. */
export function cuts(list, s, e, key) {
  if (s !== e) return null;
  const x = list.find((n) => (key === "Backspace" ? s > n.from && s <= n.to : key === "Delete" ? s >= n.from && s < n.to : false));
  return x ? [x.from, x.to] : null;
}
