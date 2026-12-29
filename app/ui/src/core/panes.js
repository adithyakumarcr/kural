// The chats that are open in a project: up to four panes beside or below each other, each with its row of chats and the one it shows.
// Plain data and pure rules, nothing of the page or the host in here (ui/test/panes.test.mjs).
//   layout = { root: pane or split, at: id of the active pane, gone: [{chat, pane, i}] the closed ones, last first }
//   pane   = { id, tabs: [chat ids], on: the chat it shows }
//   split  = { dir: "row" | "col", kids: [pane or split], sizes: [weights], high?: [weights of the lines of a row that had to break] }
// A chat is open in one pane only. A pane without chats exists only alone: a project whose first chat is still being made.
export const MAX = 4, MIN = 320, LOW = 200, READ = 260, HEAD = 40;      // panes in all; the least width beside another one; the least height under another one; what a chat needs to be read in; a pane that is folded to its row of tabs

let n = 0; const uid = () => `w${Date.now().toString(36)}${(n++).toString(36)}`;
const pane = (tabs = [], on = tabs[0] || "") => ({ id: uid(), tabs, on });
export const fresh = (tabs = []) => { const p = pane([...tabs]); return { root: p, at: p.id, gone: [] }; };

/** The panes as he reads them: from the left, from the top. */
export const panes = (l, x = l.root) => (x.kids ? x.kids.flatMap((k) => panes(l, k)) : [x]);
export const byId = (l, id) => panes(l).find((p) => p.id === id);
export const paneOf = (l, chat) => panes(l).find((p) => p.tabs.includes(chat));
export const active = (l) => byId(l, l.at) || panes(l)[0];
export const tabs = (l) => panes(l).flatMap((p) => p.tabs);

const over = (l, x, k = l.root) => (k.kids ? (k.kids.includes(x) ? k : k.kids.map((q) => over(l, x, q)).find(Boolean)) : undefined);
/** A pane goes; a split with one part left is that part, and a split in one of the same direction joins it. */
function drop(l, p) {
  const s = over(l, p); if (!s) return; const i = s.kids.indexOf(p); s.kids.splice(i, 1); s.sizes.splice(i, 1);
  if (l.at === p.id) l.at = panes(l, s.kids[Math.min(i, s.kids.length - 1)])[0].id;
  if (s.kids.length > 1) return; const one = s.kids[0], up = over(l, s); if (!up) return void (l.root = one);
  const j = up.kids.indexOf(s), w = up.sizes[j]; if (one.dir !== up.dir) return void up.kids.splice(j, 1, one);
  const sum = one.sizes.reduce((a, b) => a + b, 0); up.kids.splice(j, 1, ...one.kids); up.sizes.splice(j, 1, ...one.sizes.map((x) => (x / sum) * w));
}
/** Off its row. The one to the right takes its place, as in a browser. */
function take(l, chat, keep) {
  const p = paneOf(l, chat); if (!p) return null; const i = p.tabs.indexOf(chat); p.tabs.splice(i, 1);
  if (p.on === chat) p.on = p.tabs[Math.min(i, p.tabs.length - 1)] || ""; if (!p.tabs.length && !keep) drop(l, p); return { chat, pane: p.id, i };
}
const put = (l, p, chat, i = p.tabs.length) => { p.tabs.splice(Math.max(0, Math.min(p.tabs.length, i)), 0, chat); p.on = chat; l.at = p.id; };
const back = (l, chat) => { l.gone = l.gone.filter((g) => g.chat !== chat); };

export const focus = (l, id) => { if (byId(l, id)) l.at = id; };
/** Shows a chat: where it is open already, else beside the one he looks at. instead: an empty chat that gives its place. */
export function open(l, chat, { instead = "" } = {}) {
  const has = paneOf(l, chat); if (has) { has.on = chat; l.at = has.id; return; }
  const p = active(l), i = p.tabs.indexOf(instead); if (i >= 0) p.tabs.splice(i, 1);
  put(l, p, chat, i >= 0 ? i : p.tabs.indexOf(p.on) + 1); back(l, chat);
}
export function close(l, chat) { const g = take(l, chat); if (g) l.gone = [g, ...l.gone.filter((x) => x.chat !== chat)].slice(0, 20); }
/** All others of its row. */
export function closeOthers(l, chat) { const p = paneOf(l, chat); for (const c of [...(p?.tabs || [])].reverse()) if (c !== chat) close(l, c); if (p) { p.on = chat; l.at = p.id; } }
/** The chat is no more. */
export function remove(l, chat) { take(l, chat); back(l, chat); }
/** Where a chat stands, and there again: after "Undo" of a deletion. */
export const placeOf = (l, chat) => { const p = paneOf(l, chat); return p ? { chat, pane: p.id, i: p.tabs.indexOf(chat) } : null; };
export const putBack = (l, g) => { const p = g && !paneOf(l, g.chat) && byId(l, g.pane); if (p) put(l, p, g.chat, g.i); };
/** The last closed one that still exists, where it was. -> its id */
export function reopen(l, exists = () => true) {
  while (l.gone.length) { const g = l.gone.shift(); if (!exists(g.chat) || paneOf(l, g.chat)) continue; const p = byId(l, g.pane); put(l, p || active(l), g.chat, p ? g.i : undefined); return g.chat; }
  return "";
}
/** Into another row, or to another place in its own. i counts the row as he sees it, the chat itself included. */
export function move(l, chat, to, i) {
  const p = byId(l, to), from = paneOf(l, chat); if (!p || !from) return; const at = from.tabs.indexOf(chat); if (from === p && i > at) i--;
  take(l, chat, from === p); put(l, p, chat, i);
}
/** May the chat get a pane of its own beside this one? A chat that isn't open yet too. */
export function canSplit(l, id, chat) {
  const p = byId(l, id), from = chat && paneOf(l, chat); if (!p) return false;
  return from?.tabs.length === 1 ? from !== p : panes(l).length < MAX;
}
/** side: left | right | up | down of the pane `id`. -> did it */
export function split(l, id, side, chat) {
  if (!canSplit(l, id, chat)) return false; take(l, chat); back(l, chat);
  const p = byId(l, id), dir = side === "left" || side === "right" ? "row" : "col", next = pane([chat]), after = side === "right" || side === "down", s = over(l, p);
  if (s?.dir === dir) { const i = s.kids.indexOf(p), w = s.sizes[i] / 2, even = Math.max(...s.sizes) < Math.min(...s.sizes) * 1.05; s.kids.splice(after ? i + 1 : i, 0, next); s.sizes.splice(i, 1, w, w); if (even) equal(s); }      // equal ones stay equal
  else { const both = { dir, kids: after ? [p, next] : [next, p], sizes: [1, 1] }; if (s) s.kids.splice(s.kids.indexOf(p), 1, both); else l.root = both; }
  l.at = next.id; return true;
}
/** To the pane after its own. */
export function across(l, chat) { const all = panes(l), i = all.indexOf(paneOf(l, chat)); if (i < 0 || all.length < 2) return; move(l, chat, all[(i + 1) % all.length].id); }
/** The chat after or before the one he is in, through all rows. */
export function step(l, d) { const all = tabs(l), i = all.indexOf(active(l).on); if (all.length > 1) open(l, all[(i + d + all.length) % all.length]); }

// ---------- where they stand
/** The width a part needs so that every pane has its least. */
export const needs = (x) => (!x.kids ? MIN : x.dir === "row" ? x.kids.reduce((s, k) => s + needs(k), 0) : Math.max(...x.kids.map(needs)));
/** `all` pixels by their weights, but none under its least (when there is room for that). */
function share(all, sizes, least) {
  if (least.reduce((a, b) => a + b, 0) > all) least = least.map(() => 0); const out = sizes.map(() => 0), held = new Set();
  for (;;) {
    const left = all - [...held].reduce((s, i) => s + least[i], 0), w = sizes.reduce((s, x, i) => (held.has(i) ? s : s + x), 0) || 1; let again = false;
    sizes.forEach((x, i) => { out[i] = held.has(i) ? least[i] : (x / w) * left; }); sizes.forEach((_, i) => { if (!held.has(i) && out[i] < least[i] - 0.01) { held.add(i); again = true; } });
    if (!again || held.size === sizes.length) return out;
  }
}
/** The parts of a row, broken into as few lines as fit: four that have no room beside each other are two and two. */
function lines(kids, W) {
  for (let m = 1; m < kids.length; m++) { const out = []; for (let i = 0, k = m; k; k--) { const n = Math.ceil((kids.length - i) / k); out.push(kids.slice(i, (i += n))); } if (out.every((l) => l.reduce((s, x) => s + needs(x), 0) <= W)) return out; }
  return kids.map((k) => [k]);
}
/** How many panes stand on top of each other in a part. */
const tall = (x, W) => (!x.kids ? 1 : x.dir === "row" ? lines(x.kids, W).reduce((s, q) => s + Math.max(...q.map((k) => tall(k, W / q.length))), 0) : x.kids.reduce((s, k) => s + tall(k, W), 0));
/** Too many on top of each other to read any: the one he is in gets the height, the others keep their row of tabs. */
function fold(l, parts, W, H) {
  const n = parts.map((q) => Math.max(...q.map((k) => tall(k, W / q.length)))), all = n.reduce((s, x) => s + x, 0); if (parts.length < 2 || all * READ <= H || all * HEAD >= H) return null;
  const at = Math.max(0, parts.findIndex((q) => q.some((k) => panes(l, k).some((p) => p.id === l.at)))); return n.map((x, i) => (i === at ? H - (all - x) * HEAD : x * HEAD));
}
/** -> { panes: [{pane, x, y, w, h}], bars: [{split, key, i, dir, x, y, len, sizes: pixels, least}] }. key: where the split keeps the weights, "sizes" of its parts or "high" of its lines. */
export function place(l, w, h) {
  const out = { panes: [], bars: [] };
  (function lay(x, X, Y, W, H) {
    if (!x.kids) return void out.panes.push({ pane: x, x: X, y: Y, w: W, h: H });
    const L = x.dir === "row" ? lines(x.kids, W) : [x.kids], low = (l) => LOW * Math.max(...l.map((k) => panes(l, k).length));
    /** parts below or beside each other, a line before each but the first */
    const run = (parts, key, dir, X, Y, W, H, from, all, least, go) => {
      const flat = dir === "col" && fold(l, parts.map((k) => [k].flat()), W, H), px = flat || share(dir === "row" ? W : H, all.slice(from, from + parts.length), least), whole = [...all], most = all.map(() => 0); px.forEach((v, i) => { whole[from + i] = v; most[from + i] = least[i]; }); let at = 0;
      parts.forEach((k, i) => { const a = Math.round(at), b = Math.round((at += px[i])); if (i && !flat) out.bars.push({ split: x, key, i: from + i, dir, x: dir === "row" ? X + a : X, y: dir === "row" ? Y : Y + a, len: dir === "row" ? H : W, sizes: whole, least: most }); if (dir === "row") go(k, X + a, Y, b - a, H); else go(k, X, Y + a, W, b - a); });
    };
    if (x.dir === "col") return run(x.kids, "sizes", "col", X, Y, W, H, 0, x.sizes, x.kids.map((k) => low([k])), lay);
    run(L, "high", "col", X, Y, W, H, 0, x.high?.length === L.length ? x.high : L.map(() => 1), L.map(low), (line, X, Y, W, H) => run(line, "sizes", "row", X, Y, W, H, x.kids.indexOf(line[0]), x.sizes, line.map(needs), lay));
  })(l.root, 0, 0, w, h); return out;
}
/** The line before a part goes to `d` pixels from where it was; the parts beside it give and take. */
export function resize(bar, d) {
  const px = [...bar.sizes], i = bar.i, least = (j) => Math.min(bar.least[j], px[j]);
  d = Math.min(px[i] - least(i), Math.max(least(i - 1) - px[i - 1], d)); px[i - 1] += d; px[i] -= d; bar.split[bar.key] = px;
}
export const equal = (s) => { s.sizes = s.kids.map(() => 1); delete s.high; };

/** Where a chat he drags would land. r: the pane under the pointer as place() gives it, x and y in the same pixels, head: the height
    of its row, mids: the middles of its tabs, room: the width all panes together may get. -> {pane, side} | {pane, i} | null */
export function landing(l, r, x, y, chat, { head = 40, mids = [], room = 0 } = {}) {
  const id = r.pane.id, from = paneOf(l, chat); if (y < r.y + head) return { pane: id, i: mids.filter((m) => m < x).length };
  if (!canSplit(l, id, chat)) return from === r.pane ? null : { pane: id };
  const side = x < r.x + r.w / 2 ? "left" : "right", t = JSON.parse(JSON.stringify(l)); split(t, id, side, chat);
  if (needs(t.root) <= room) return { pane: id, side };
  return y > r.y + head + (r.h - head) / 2 ? { pane: id, side: "down" } : from === r.pane ? null : { pane: id };
}

/** What was saved, made whole: chats that are gone or stand there twice go, as does everything that isn't a layout. */
export function tidy(l, exists = () => true) {
  const had = new Set(), size = (x) => (typeof x === "number" && x > 0 && Number.isFinite(x) ? x : 1); let count = 0;
  const look = (x, deep = 0) => {
    if (!x || typeof x !== "object" || deep > 6) return null;
    if (Array.isArray(x.kids)) { const both = x.kids.map((k, i) => [look(k, deep + 1), size(x.sizes?.[i])]).filter(([k]) => k); return both.length < 2 ? both[0]?.[0] || null : { dir: x.dir === "col" ? "col" : "row", kids: both.map(([k]) => k), sizes: both.map(([, w]) => w), ...(both.length === x.kids.length && Array.isArray(x.high) ? { high: x.high.map(size) } : {}) }; }
    const list = (Array.isArray(x.tabs) ? x.tabs : []).filter((c) => typeof c === "string" && exists(c) && !had.has(c) && had.add(c)); if (!list.length || count >= MAX) return null;
    count++; return { id: typeof x.id === "string" ? x.id : uid(), tabs: list, on: list.includes(x.on) ? x.on : list[0] };
  };
  const root = look(l?.root); if (!root) return fresh(); const out = { root, at: l.at, gone: (Array.isArray(l.gone) ? l.gone : []).filter((g) => g && typeof g.chat === "string" && exists(g.chat) && !had.has(g.chat)) };
  out.at = active(out).id; return out;
}
