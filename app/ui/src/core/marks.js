// What he says about the page in Design (views/chat/Design.vue), as words and as things that go along with a message. Without Vue and
// without the page, for tests. A mark: {n, els: [info of frame/design-page.js], area, strokes, text, sets: {prop: {to, from: {element key: value}}}, texts, order, pic, code}
// What comes from the page (names, words in it, component) goes only into the chips. The message holds his own words and numbers.
export const NAMES = { w: "Width", h: "Height", gap: "Gap", color: "Text colour", fill: "Fill", size: "Text size", weight: "Text weight", round: "Corners", show: "Shown" };
const SIDE = { t: "top", r: "right", b: "bottom", l: "left" }, CSS = { w: "width", h: "height", gap: "gap", color: "color", fill: "background-color", size: "font-size", weight: "font-weight", round: "border-radius", show: "display" };
for (const s in SIDE) { CSS["p" + s] = "padding-" + SIDE[s]; CSS["m" + s] = "margin-" + SIDE[s]; }
export const PROPS = Object.keys(CSS);

const num = (v) => String(Math.round(v * 100) / 100);
/** A value in words: 16 -> "16 px", ["#fff", 1] -> "#fff". */
export function say(prop, v) {
  if (v === null || v === undefined) return "mixed"; if (prop === "show") return v ? "yes" : "no"; if (Array.isArray(v)) return v[1] === 0 ? "none" : v[1] < 1 ? `${v[0]} ${Math.round(v[1] * 100)} %` : v[0];
  return typeof v === "number" ? num(v) + (prop === "weight" ? "" : " px") : v === "transparent" ? "none" : String(v);
}
const css = (prop, v) => (v === null || v === undefined ? "" : prop === "show" ? (v ? "as it was" : "none") : Array.isArray(v) ? (v[1] === 1 ? v[0] : v[1] === 0 ? "transparent" : v[0] + Math.round(v[1] * 255).toString(16).padStart(2, "0")) : typeof v === "number" ? num(v) + (prop === "weight" ? "" : "px") : String(v));
/** One value of all of them, null when they differ. */
export const same = (l) => (l.length && l.every((x) => JSON.stringify(x) === JSON.stringify(l[0])) ? l[0] : null);
const fromOf = (s) => same(Object.values(s.from));

/** Everything he changed by hand in this mark, a line each: {key, props, t, from, to}. Equal sides are one line. */
export function lines(m) {
  const out = [], sets = m.sets || {};
  for (const p of ["w", "h"]) if (sets[p]) out.push([p]);
  for (const k of ["p", "m"]) { const by = new Map(); for (const s of "trbl") if (sets[k + s]) { const v = JSON.stringify([fromOf(sets[k + s]), sets[k + s].to]); by.set(v, [...(by.get(v) || []), k + s]); } out.push(...by.values()); }
  for (const p of ["gap", "color", "fill", "size", "weight", "round", "show"]) if (sets[p]) out.push([p]);
  const l = out.map((props) => {
    const p = props[0], s = sets[p]; if (p === "show") return { key: p, props, t: s.to ? "Shown" : "Hidden", from: "", to: "" };
    const side = /^[pm][trbl]$/.test(p) ? props.map((x) => SIDE[x[1]]) : null, t = side ? `Space ${p[0] === "p" ? "inside" : "outside"}${side.length === 4 ? "" : `, ${side.length === 2 && side.join() === "right,left" ? "left and right" : side.join(" and ")}`}` : NAMES[p];
    return { key: props.join(), props, t, from: say(p, fromOf(s)), to: say(p, s.to) + (s.name ? ` (${s.name})` : "") };
  });
  for (const x of m.texts || []) l.push({ key: `text ${x.key} ${x.k}`, text: x, t: "Words", from: x.from, to: x.to || "nothing" });
  if (m.order) l.push({ key: "order", order: true, t: "Place", from: String(m.order.from + 1), to: `${m.order.to + 1} of ${m.order.of}` });
  return l;
}
export const empty = (m) => !m.text.trim() && !m.strokes.length && !lines(m).length;
/** A line of the message. The words that stood on the page before are the page's: they go with the chip. */
const line = (x) => (x.text ? (x.text.to ? `New words: “${x.text.to}”` : "Without the words") : x.from ? `${x.t}: ${x.from} to ${x.to}` : x.t);
const about = (m) => { const l = lines(m).map(line), t = m.text.trim(); return [t, ...l].filter(Boolean).join("\n") || (m.strokes.length ? "See the drawing." : ""); };

/** marks -> {text, chips}: one message for all of them. page: {url, w, as: phone | tablet when he looks at it that way}. */
export function message(marks, page = {}) {
  const many = marks.length > 1, chips = [];
  const text = marks.map((m, i) => { const t = about(m); return many ? `${i + 1}. ${t.replace(/\n(?=.)/g, "\n   ")}` : t; }).join("\n");
  marks.forEach((m, i) => {
    const n = i + 1, pre = many ? `${n} ` : "", tried = lines(m), mine = {
      ...(many ? { n } : {}), ...(m.area ? { area: true } : {}), ...(m.strokes.length ? { drawn: m.strokes.length } : {}), ...(m.pic ? { picture: true } : {}),
      set: tried.filter((x) => x.props).flatMap((x) => x.props).map((p) => ({ css: CSS[p], to: css(p, m.sets[p].to), ...(m.sets[p].name ? { is: m.sets[p].name } : {}) })), ...(m.order ? { order: { to: m.order.to + 1, of: m.order.of } } : {}), texts: (m.texts || []).map((x) => ({ to: x.to })),
    }, url = m.url || page.url || "";
    const was = (e) => ({ ...Object.fromEntries(Object.entries(m.sets || {}).map(([p, s]) => [CSS[p], css(p, s.from[e.key])]).filter(([, v]) => v)), ...(m.order ? { place: m.order.from + 1 } : {}), ...((m.texts || []).some((x) => x.key === e.key) ? { words: m.texts.filter((x) => x.key === e.key).map((x) => x.from) } : {}) });
    const els = m.els.slice(0, 12), left = m.els.length - els.length;
    els.forEach((e, j) => { const w = was(e); chips.push({ k: "element", t: pre + e.name, data: { url, width: page.w || 0, ...(page.as ? { as: page.as } : {}), selector: e.sel, html: e.html, text: e.text, rect: { x: Math.round(e.rect.x), y: Math.round(e.rect.y), w: Math.round(e.rect.w), h: Math.round(e.rect.h) }, ...(e.code ? { component: e.code.stack, by: e.code.by, ...(e.code.file ? { source: e.code.file + (e.code.line ? `:${e.code.line}` : "") } : {}) } : {}), ...(Object.keys(w).length ? { was: w } : {}), ...(j === els.length - 1 && left > 0 ? { more: left } : {}), design: j ? { ...(many ? { n } : {}), with: true } : mine } }); });
    if (!els.length) chips.push({ k: "element", t: pre + (m.strokes.length ? "Drawing" : "Part of the page"), data: { url, width: page.w || 0, ...(page.as ? { as: page.as } : {}), rect: m.area || m.strokes.length ? Object.fromEntries(Object.entries(m.area || strokeBox(m.strokes)).map(([k, v]) => [k, Math.round(v)])) : {}, design: mine } });
    if (m.pic) chips.push({ k: "image", t: many ? `Picture of ${n}` : "Picture of the page", data: m.pic });
  });
  return { text, chips };
}

/** What a field takes: "16" and "16px" -> 16, "50%", "2rem", "auto" -> as they are, else null. */
export function parse(t, { words = false, min = -Infinity, max = Infinity } = {}) {
  const s = String(t).trim().toLowerCase().replace(",", "."), m = /^(-?(?:\d+\.?\d*|\.\d+))\s*(px|rem|em|%|vw|vh|ch)?$/.exec(s);
  if (!m) return words && s === "auto" ? s : null; if (m[2] && m[2] !== "px") return words && +m[1] >= min ? +m[1] + m[2] : null; return Math.min(max, Math.max(min, Math.round(m[1] * 100) / 100));
}
/** "#abc", "aabbcc", "#aabbccdd", "none" -> ["#rrggbb", alpha], else null. */
export function hexOf(t) {
  const s = String(t).trim().toLowerCase(); if (/^(none|transparent)$/.test(s)) return ["#000000", 0]; let h = s.replace(/^#/, ""); if (!/^[\da-f]+$/.test(h)) return null; if (h.length === 3 || h.length === 4) h = [...h].map((c) => c + c).join("");
  return h.length === 6 ? ["#" + h, 1] : h.length === 8 ? ["#" + h.slice(0, 6), Math.round((parseInt(h.slice(6), 16) / 255) * 100) / 100] : null;
}
export function toHsv(hex) { const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255), v = Math.max(r, g, b), d = v - Math.min(r, g, b); return [d ? (((v === r ? (g - b) / d : v === g ? 2 + (b - r) / d : 4 + (r - g) / d) * 60) + 360) % 360 : 0, v ? d / v : 0, v]; }
export function fromHsv(h, s, v) { const f = (n) => { const k = (n + h / 60) % 6; return Math.round((v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255).toString(16).padStart(2, "0"); }; return "#" + f(5) + f(3) + f(1); }
/** The value for CSS. */
export const cssOf = ([hex, a]) => (a >= 1 ? hex : a <= 0 ? "transparent" : hex + Math.round(a * 255).toString(16).padStart(2, "0"));

/** The smallest frame around these, or null. */
export function around(l) { l = l.filter((r) => r && (r.w || r.h)); if (!l.length) return null; const x = Math.min(...l.map((r) => r.x)), y = Math.min(...l.map((r) => r.y)); return { x, y, w: Math.max(...l.map((r) => r.x + r.w)) - x, h: Math.max(...l.map((r) => r.y + r.h)) - y }; }
/** Of the page, for a picture: what it is about and enough around it that one sees where it is. */
export function crop(r, page, pad = 48) { const w = Math.min(page.w, Math.max(320, r.w + 2 * pad)), h = Math.min(page.h, Math.max(200, r.h + 2 * pad)), x = Math.max(0, Math.min(page.w - w, r.x + r.w / 2 - w / 2)), y = Math.max(0, Math.min(page.h - h, r.y + r.h / 2 - h / 2)); return { x: Math.floor(x), y: Math.floor(y), w: Math.ceil(w), h: Math.ceil(h) }; }
export function strokeBox(l) { const p = l.flatMap((s) => (s.k === "text" ? [s.a, { x: s.a.x + Math.max(20, s.t.length * 9), y: s.a.y + 22 }] : s.pts || [s.a, s.b])); return p.length ? around([{ x: Math.min(...p.map((q) => q.x)), y: Math.min(...p.map((q) => q.y)), w: Math.max(...p.map((q) => q.x)) - Math.min(...p.map((q) => q.x)) + 1, h: Math.max(...p.map((q) => q.y)) - Math.min(...p.map((q) => q.y)) + 1 }]) : null; }
/** A pen's points as a soft line of SVG. */
export const curve = (p) => (p.length < 3 ? `M${p.map((q) => `${q.x} ${q.y}`).join("L")}${p.length === 1 ? "h.1" : ""}` : `M${p[0].x} ${p[0].y}` + p.slice(1, -1).map((q, i) => `Q${q.x} ${q.y} ${(q.x + p[i + 2].x) / 2} ${(q.y + p[i + 2].y) / 2}`).join("") + `L${p.at(-1).x} ${p.at(-1).y}`);
/** The two lines of an arrow's head at b. */
export function tip(a, b, n = 12) { const w = Math.atan2(b.y - a.y, b.x - a.x), l = Math.min(n, Math.hypot(b.x - a.x, b.y - a.y) * 0.6), at = (d) => ({ x: b.x - l * Math.cos(w + d), y: b.y - l * Math.sin(w + d) }); return [at(0.5), at(-0.5)]; }
/** Where a card of w x h stands beside a frame, inside W x H: right of it, left, below, above, else in the corner that hides least. */
export function beside(r, w, h, W, H, by, gap = 12) {
  const y = Math.max(8, Math.min(H - h - 8, r.y)), x = Math.max(8, Math.min(W - w - 8, r.x));
  if (r.x + r.w + gap + w <= W - 8) return { x: r.x + r.w + gap, y }; if (r.x - gap - w >= 8) return { x: r.x - gap - w, y };
  if (r.y + r.h + gap + h <= H - 8) return { x, y: r.y + r.h + gap }; if (r.y - gap - h >= 8) return { x, y: r.y - gap - h };
  if (by && r.h > H * 0.6) return beside({ x: by.x - 4, y: by.y - 4, w: 8, h: 8 }, w, h, W, H);
  return { x: Math.max(8, W - w - 8), y: Math.max(8, Math.min(H - h - 8, r.y + r.h + gap)) };         // a row across the page: its beginning stays in sight
}
/** A file as the page's framework names it -> "repo/path", or "" outside the project. (Vite writes "C:/..." where the folder is "c:\\...", and capitals count on Linux only.) */
export function inRepo(file, repos, os = "") { const name = (x) => { const s = x.replace(/\\/g, "/"); return os === "ubuntu" ? s : s.toLowerCase(); }, r = repos.find((x) => x.dir && name(file).startsWith(name(x.dir) + "/")); return r ? `${r.id}/${file.replace(/\\/g, "/").slice(r.dir.length + 1)}` : ""; }
