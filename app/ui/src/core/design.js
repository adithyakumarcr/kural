// Design: the page in the preview is worked on. Here is what he is at and what he has collected; frame/design.js asks the page,
// views/chat/Design.vue draws it above the page. What he says goes to the chat as one message (core/marks.js).
// The page is the app in the preview or, when it shows the same app, the AI's page: what waits on one waits on the other, too.
import { reactive, watch, toRaw } from "vue"; import { S, near } from "./store.js"; import * as A from "./actions.js"; import * as M from "./marks.js";
export const INKS = [["#e5484d", "Red"], ["#f5a524", "Amber"], ["#2f7cf6", "Blue"], ["#ffffff", "White"], ["#111111", "Black"]];
const saved = (k, or) => { try { return localStorage.getItem(k) ?? or; } catch { return or; } }, store = (k, v) => { try { localStorage.setItem(k, v); } catch { /* only this time */ } };
const clean = () => ({ on: false, url: "", tool: "pick", page: null, hover: null, m: null, marks: [], sent: null, palette: null, edit: null, band: "", busy: "", why: "" });
/** marks: those that wait for Send. m: the one whose card is open; it is among them once it was closed with something in it. sent: {chat, marks}, on their way into the code. edit: words that are changed in place. */
export const D = reactive({ ...clean(), key: "", of: "" /* the AI's page he works on (the id of its chat), or "": the app itself */, ink: saved("kural.design.ink", INKS[0][0]), tune: saved("kural.design.tune", "") === "1", n: 0 });
watch(() => [D.ink, D.tune], () => { store("kural.design.ink", D.ink); store("kural.design.tune", D.tune ? "1" : ""); });
// kept: what waits at another app of his. Marks of an app outlive the program: what he said and changed, without the pictures, which are taken anew. (Kural's own page is gone with it.)
// uid counts on from the clock, so that nothing of today has the number of something of yesterday
const KEPT = "kural.design.marks", had = () => { try { const o = JSON.parse(localStorage.getItem(KEPT)) || {}; return Object.fromEntries(Object.entries(o).filter(([k, v]) => !k.startsWith("page ") && Array.isArray(v?.marks) && v.marks.length)); } catch { return {}; } };
const kept = reactive(had()); let hears = false, undone = [], done = [], uid = Date.now();
const whole = (k) => (k === D.key ? [...D.marks, ...(D.m && !among(D.m) ? [D.m] : [])] : kept[k]?.marks || []).filter((m) => !M.empty(m)).map((m) => ({ ...m, els: m.els.map((e) => ({ ...e, id: 0 })), pic: "", shot: undefined, by: null }));
let late = 0; const keep = () => { clearTimeout(late); late = 0; const o = {}; for (const k of new Set([D.key, ...Object.keys(kept)])) { const marks = k && !k.startsWith("page ") ? whole(k) : []; if (marks.length) o[k] = { marks, url: k === D.key ? D.url : kept[k]?.url || "" }; } try { if (Object.keys(o).length) localStorage.setItem(KEPT, JSON.stringify(o)); else localStorage.removeItem(KEPT); } catch { /* no room: only as long as Kural runs */ } };
watch(() => [D.key, D.m, D.marks, kept], () => { late ||= setTimeout(keep, 300); }, { deep: true }); globalThis.addEventListener?.("pagehide", () => late && keep());

const call = async (name, a = {}) => (await A.frame()?.call(name, a)) || {}, ask = async (what, ...args) => (await call("design.ask", { what, args: JSON.parse(JSON.stringify(args)) })).v ?? null;
const every = () => [D.m, ...D.marks, ...(D.sent?.marks || [])].filter(Boolean), alive = (m) => toRaw(m) === toRaw(D.m) || among(m);
/** A mark belongs to the page it was made on: another one may have something else at the same place. */
const addr = (u) => String(u || "").replace(/#(?!\/).*$/, "").replace("//127.0.0.1", "//localhost"); export const here = (m) => !m.url || m.url === addr(D.url);
const track = () => { const l = [...new Set(every().filter(here).flatMap((m) => m.els.map((e) => e.id)).filter(Boolean))]; D.on && call("design.track", { ids: l }); };
const blank = (o = {}) => reactive({ uid: ++uid, url: addr(D.url), els: [], area: null, strokes: [], text: "", sets: {}, texts: [], order: null, pic: "", by: null, ...o });
const el = (i) => ({ ...i, key: ++uid, base: i.v });
export const change = (m) => M.lines(m);
const among = (m) => D.marks.some((x) => toRaw(x) === toRaw(m));
export const waiting = () => D.marks.filter((m) => !M.empty(m)).length + (D.m && !among(D.m) && !M.empty(D.m) ? 1 : 0);
/** What waits at this app, also while he is at another one. */
export const waits = (key) => (key === D.key ? waiting() : (kept[key]?.marks || []).filter((m) => !M.empty(m)).length);
/** While something of his waits at the app, a page the AI opens doesn't take its place (core/browse.js). */
watch(() => D.on && !D.of && (!!D.m || D.marks.length > 0), (v) => (S.pv.held = v), { flush: "sync" });

// ---------- on and off
/** key: which app this is. What waited there is there again. of: the AI's page it is shown in. */
export async function start(key, of = "") {
  await stop(); await left; D.of = of;
  if (D.key !== key) { if (D.key) kept[D.key] = { marks: D.marks, sent: D.sent, url: D.url }; Object.assign(D, clean(), kept[key] || {}, { key }); delete kept[key]; done = []; undone = []; }
  listen();
  D.on = true; D.tool = "pick"; D.why = ""; const r = await call("design.on"); if (!r.ok) { D.on = false; D.why = r.t || ""; return false; } if (r.url) D.url = r.url;
  const s = D.sent, c = s && S.chats[s.chat]; if (s && (s.ran || s.go) && (!c || c.status === "idle")) finish();
  if (D.marks.length || D.sent) { track(); await again(); } else await ask("clear");                                  // (what a Kural that was started anew tried before)
  ask("palette").then((p) => (D.palette = p || [])); return true;
}
/** The preview is on screen: Ctrl+Shift+D opens and ends Design, in Kural's page and in the page of the preview. */
let flip = null; export function keyed(f) { flip = f; listen(); }
const listen = () => { if (hears || !A.frame()) return; hears = true; A.frame().on((name, a) => (name === "design.state" ? heard(a) : name === "key" && a.name === "design" && flip?.()));
  addEventListener("keydown", (e) => { if (!flip || S.dialog || e.altKey || !e.shiftKey || e.key?.toLowerCase() !== "d" || !(S.os === "mac" ? e.metaKey && !e.ctrlKey : e.ctrlKey)) return; e.preventDefault(); e.stopPropagation(); if (!e.repeat) flip(); }, true); };
let left = null, last = null; /** What his hand holds at this moment, a line or words he just writes on the page, is kept when Design ends by itself. */ export const atEnd = (f) => (last = f);
export async function stop() { if (!D.on) return; last?.(); if (D.edit) await words(true); const m = D.m; await settle(); if (!D.on) return; D.on = false; D.hover = null; left = (async () => { await m?.shot; if (!D.on) await call("design.off"); })(); await left; }
/** From the frame: things moved, or the page is a new one. */
async function heard(a) {
  if (a.gone) return stop(); if (a.url) D.url = a.url; if (a.page) D.page = a.page;
  if (a.fresh) { D.hover = null; D.edit = null; D.sent = null; D.palette = null; await again(); ask("palette").then((p) => (D.palette = p || [])); }
}
/** The page is loaded anew: his marks are looked for again, with what he tried. One that isn't there keeps its words and waits. */
const seat = (l) => { if (D.page) D.page.at = { ...D.page.at, ...Object.fromEntries(l.filter(Boolean).map((v) => [v.id, [v.rect.x, v.rect.y, v.rect.w, v.rect.h]])) }; };        // its frame stands at once
async function again() {
  const sent = new Set((D.sent?.marks || []).map(toRaw)), els = [...new Set([D.m, ...D.marks, ...(D.sent?.marks || [])])].filter(Boolean).flatMap((m) => (here(m) ? m.els.map((e) => ({ m, e })) : (m.els.forEach((e) => (e.id = 0)), []))); if (!els.length) return track();
  const r = await ask("again", els.map(({ m, e }) => ({ id: e.id, sel: e.sel, tag: e.tag, ...(sent.has(toRaw(m)) ? {} : { now: Object.fromEntries(Object.entries(m.sets).filter(([, s]) => s.from[e.key] !== undefined).map(([p, s]) => [p, s.css ?? s.to])), texts: m.texts.filter((t) => t.key === e.key), order: m.order?.key === e.key ? m.order : null }) })));      // (what is on its way is only found again, not tried again)
  els.forEach(({ e }, i) => { const v = r?.[i]; e.id = v ? v.id : 0; if (v) Object.assign(e, { v: v.v, can: v.can, rect: v.rect, path: v.path }); }); seat(r || []); track();
}

// ---------- pointing
let looks = 0, more = null;
/** The mouse moves: only the newest place is asked for, one question at a time. */
export function over(x, y) { more = [x, y]; if (looks) return; looks = 1; (async () => { while (more) { const [a, b] = more; more = null; const v = await ask("at", a, b); if (!more && D.on && D.tool === "pick" && !D.edit) D.hover = v; } looks = 0; })(); }
export const scroll = (x, y, dx, dy) => ask("scroll", x, y, dx, dy);
export const out = () => { more = null; D.hover = null; };
const markOf = (id) => D.marks.find((m) => m.els.some((e) => e.id === id));
const about = async (m, e) => { const r = await call("design.component", { steps: [...e.path] }); if (r.v) e.code = r.v; };
export async function take(id, also = false, by = null) {
  const old = markOf(id); if (old && toRaw(old) !== toRaw(D.m)) return also && D.m && !M.empty(D.m) ? A.toast(`Mark ${D.marks.findIndex((x) => toRaw(x) === toRaw(old)) + 1} has this part already`) : open(old); if (!also && D.m?.els.some((e) => e.id === id)) return;
  if (also && D.m) { const i = D.m.els.findIndex((e) => e.id === id); if (i >= 0) { if (D.m.els.length > 1 && !M.lines(D.m).length) D.m.els.splice(i, 1); else if (M.empty(D.m)) return settle(); else A.toast("The open mark has this part already"); return track(); } }
  const [v] = (await ask("info", [id])) || []; if (!v) return; if (!(also && D.m)) { await settle(); D.m = blank({ by }); } seat([v]); const m = D.m, e = reactive(el(v)); if (Object.keys(m.sets).length) for (const [p, s] of Object.entries(m.sets)) { s.from[e.key] = v.v[p]; ask("set", [e.id], p, s.css ?? s.to); }
  m.els.push(e); D.hover = null; about(m, e); track(); return m;
}
export async function pick(x, y, also) { const v = await ask("at", x, y); if (v) await take(v.id, also, { x: x + (D.page?.x || 0), y: y + (D.page?.y || 0) }); }
/** r: a frame he pulled, on the screen. */
export async function area(r) { await settle(); const l = (await ask("inside", r)) || []; D.m = blank({ area: { x: r.x + D.page.x, y: r.y + D.page.y, w: r.w, h: r.h }, els: l.map((v) => reactive(el(v))) }); for (const e of D.m.els.slice(0, 3)) about(D.m, e); track(); }
/** From the element he is at to the one around it, in it or beside it. */
export async function step(way) {
  const m = D.m, from = m ? m.els.at(-1) : D.hover; if (!from) return; const v = await ask("step", from.id, way); if (!v) return; if (!m) return void (D.hover = v);
  if (M.lines(m).length || m.els.length > 1) return take(v.id); const old = markOf(v.id); if (old) return open(old); const [i] = (await ask("info", [v.id])) || []; if (!i) return; const e = reactive(el(i)); m.els = [e]; about(m, e); track();
}
export async function open(m) { if (toRaw(m) === toRaw(D.m)) return; await settle(); D.m = m; D.hover = null; D.tool = "pick"; const e = m.els.find((x) => x.id), at = e && D.page?.at?.[e.id], to = !e && D.page && (m.area || M.strokeBox(m.strokes)); if (e && at && (at[1] + at[3] < 0 || at[1] > D.page.h)) await ask("show", e.id); else if (to && here(m) && (to.y + to.h < D.page.y || to.y > D.page.y + D.page.h)) await ask("to", Math.max(0, to.x - 40), Math.max(0, to.y - D.page.h / 3)); track(); }

// ---------- changing it by hand
/** What it is now. Hidden it has no size: its fields keep what they said. */
const seen = (e, v) => (v.v.show === false && e.v?.show !== undefined ? { v: { ...v.v, w: e.v.w, h: e.v.h }, can: { ...v.can, size: e.can.size, gap: e.can.gap } } : { v: v.v, can: v.can, rect: v.rect });
const queue = new Map(); let pumps = false;
async function pump() {
  if (pumps) return; pumps = true; try { while (queue.size) { const [k, q] = queue.entries().next().value; queue.delete(k); const r = await ask("set", q.els.map((e) => e.id), q.prop, q.v); r?.forEach((v, i) => v && Object.assign(q.els[i], seen(q.els[i], v))); } } finally { pumps = false; }
}
const put = (m, prop, s) => { if (s) m.sets[prop] = s; else delete m.sets[prop]; const els = m.els.filter((e) => e.id); queue.delete(m.uid + prop); queue.set(m.uid + prop, { els, prop, v: s ? s.css ?? s.to : null }); return pump(); };
/** One gesture (g) is one step, also when it changes two values at a time: the corner, left and right. */
const log = (e) => { let l = null; if (e.g) for (let i = done.length - 1; i >= 0 && done[i].g === e.g && !l; i--) if (done[i].m === e.m && done[i].prop === e.prop) l = done[i]; if (l) l.after = e.after; else done.push(e.g ? { ...e, all: e.g } : e); undone = []; D.n++; if (done.length > 500) done.shift(); };
/** v: a number, words of CSS or [hex, how solid]; null: as it was. o: {name: the page's own name of a colour, g: one gesture of his hand, undone in one step} */
export function set(prop, v, { name, g } = {}) {
  const m = D.m; if (!m?.els.length) return; const before = m.sets[prop] && { ...toRaw(m.sets[prop]) }, from = before?.from || Object.fromEntries(m.els.map((e) => [e.key, e.base[prop]]));
  const gone = v === null || (!name && Object.values(from).every((x) => JSON.stringify(x) === JSON.stringify(v))), after = gone ? undefined : { to: v, from, ...(Array.isArray(v) ? { css: name ? `var(${name})` : M.cssOf(v), ...(name ? { name } : {}) } : {}) };
  if (JSON.stringify(before) === JSON.stringify(after)) return; log({ m, prop, g, before, after }); return put(m, prop, after);
}
/** What a field shows: what he set, or what they have. null: they differ. */
export const value = (prop) => { const m = D.m; if (!m?.els.length) return null; const s = m.sets[prop]; return s ? s.to : M.same(m.els.map((e) => e.v[prop])); };
export async function move(d) {
  const m = D.m, e = m?.els[0]; if (!e) return; const before = m.order && { ...toRaw(m.order) }, r = await ask("move", e.id, e.can.at + d); if (!r || r.to === e.can.at) return;
  Object.assign(e, { v: r.v, can: r.can, rect: r.rect }); m.order = r.from === r.to ? null : { key: e.key, from: r.from, to: r.to, of: r.of }; log({ m, order: e, before, after: m.order && { ...toRaw(m.order) } });
}
/** One line of the card is taken back. */
export async function takeBack(m, x) {
  if (x.props) { const g = {}; for (const prop of x.props) { log({ m, prop, before: { ...toRaw(m.sets[prop]) }, after: undefined, all: g }); await put(m, prop); } }
  else if (x.text) { const t = toRaw(x.text); await write(m, t, null); log({ m, words: t, before: t.to, after: null }); }
  else if (x.order) { const e = m.els.find((v) => v.key === m.order.key), before = { ...toRaw(m.order) }; await order(m, e, null); log({ m, order: e, before, after: null }); }
}
async function order(m, e, o) { const now = m.order; const r = await ask("move", e.id, o ? o.to : now.from); if (r) Object.assign(e, { v: r.v, can: r.can, rect: r.rect }); m.order = o; }
async function write(m, t, to) { const e = m.els.find((v) => v.key === t.key); await ask("write", e?.id, t.k, to, 0, 0); const i = m.texts.findIndex((x) => x.key === t.key && x.k === t.k); if (to === null) { if (i >= 0) m.texts.splice(i, 1); } else if (i >= 0) m.texts[i].to = to; else m.texts.push({ ...t, to }); }
const apply = async (x, v) => { if (x.gone) { if (v) { await settle(); D.m = x.m; await again(); } else await away1(x.m); } else if (x.prop) await put(x.m, x.prop, v); else if (x.words) await write(x.m, x.words, v); else if (x.order) await order(x.m, x.order, v); else if (x.stroke) { if (v) x.m.strokes.push(x.stroke); else x.m.strokes = x.m.strokes.filter((s) => toRaw(s) !== x.stroke); if (!v && !x.m.els.length && M.empty(x.m) && toRaw(x.m) === toRaw(D.m)) { D.m = null; ghost = x.m; } else if (v && !alive(x.m)) D.m = x.m; } };
let ghost = null; const usable = (x) => x.gone || alive(x.m) || (x.stroke && toRaw(x.m) === toRaw(ghost) && !D.m);
async function turn(a, b, side) { let x; while (a.length && !usable(a.at(-1))) a.pop(); x = a.pop(); if (!x) return void D.n++; do { b.push(x); await apply(x, x[side]); } while (x.all && a.at(-1)?.all === x.all && (x = a.pop())); D.n++; }
export const undo = () => turn(done, undone, "before"), redo = () => turn(undone, done, "after");
export const can = () => (D.n, { undo: done.some((x) => usable(x)), redo: undone.some((x) => usable(x)) });

// ---------- the words of an element, in place
export async function edit(x, y) {
  const m = D.m, e = m?.els[0]; if (!e || !e.can.text) return false; const v = await ask("words", e.id, ...(x === undefined ? [] : [x, y])); if (!v) return false; const was = m.texts.find((t) => t.key === e.key && t.k === v.k);
  D.edit = { m, e, k: v.k, from: was?.from ?? v.from, start: was ? was.to : v.t, t: was ? was.to : v.t, at: v.at, look: null }; D.hover = null; await type(D.edit.t, 0, D.edit.t.length); return true;
}
/** a, b: what is marked in the words. */
export async function type(t, a, b) { const d = D.edit; if (!d) return; d.t = t; d.a = a; d.b = b; const v = await ask("write", d.e.id, d.k, t, a, b); if (D.edit === d && v && d.t === t) d.look = v; }
export const place = async (x, y) => (D.edit ? ask("offset", D.edit.e.id, D.edit.k, x, y) : null);
export async function words(keep) {
  const d = D.edit; if (!d) return; D.edit = null; const t = { key: d.e.key, k: d.k, from: d.from }, had = d.start !== d.from, to = keep ? d.t.trim() : d.start;
  if (to === d.from) await write(d.m, t, null); else await write(d.m, t, to); if (keep && to !== d.start) log({ m: d.m, words: { ...t }, before: had ? d.start : null, after: to === d.from ? null : to });
  const [v] = (await ask("info", [d.e.id])) || []; if (v) Object.assign(d.e, { v: v.v, can: v.can, rect: v.rect });
}

// ---------- drawing. Places of a stroke are the page's, so it scrolls along
export function draw(s) { if (!D.m) D.m = blank(); const m = D.m; m.strokes.push(s); log({ m, stroke: toRaw(m.strokes.at(-1)), before: false, after: true }); }

// ---------- collecting and sending
/** Closes the card. What he said or changed stays as a numbered mark, nothing else does. */
export async function settle() { const m = D.m; if (!m) return; D.m = null; if (M.empty(m)) D.marks = D.marks.filter((x) => toRaw(x) !== toRaw(m)); else { m.pic = ""; if (!among(m)) D.marks.push(m); m.shot = picture(m); } track(); }
const away1 = async (m) => { D.marks = D.marks.filter((x) => toRaw(x) !== toRaw(m)); if (toRaw(D.m) === toRaw(m)) D.m = null; await ask("clear", m.els.map((e) => e.id).filter(Boolean)); track(); };
/** Discarded, with all he said and drew. Undo brings it back. */
export async function drop(m) { log({ m, gone: true, before: true, after: false }); await away1(m); }
const screen = (r, P) => r && { x: r.x - P.x, y: r.y - P.y, w: r.w, h: r.h }, placeOf = (e, P) => { const a = P.at?.[e.id]; return a && { x: a[0], y: a[1], w: a[2], h: a[3] }; };
/** What this mark is about, on the screen as it is now. */
export const frameOf = (m, P = D.page) => P && here(m) && M.around([...(m.area ? [screen(m.area, P)] : m.els.map((e) => placeOf(e, P))), screen(M.strokeBox(m.strokes), P)]);
/** go: the page may be scrolled there for a moment, when it has moved on since. */
async function picture(m, go) {
  if (!here(m)) return;
  try {
    const look = () => ask("where", m.els.map((e) => e.id).filter(Boolean)), off = (r, P) => !r || r.y + r.h < 4 || r.y > P.h - 4 || r.x + r.w < 4 || r.x > P.w - 4; let P = await look(), r = P && frameOf(m, P), back = null; if (!P) return;
    if (off(r, P)) { if (!go) return; back = [P.x, P.y]; const to = m.area || M.strokeBox(m.strokes), e = m.els.find((x) => x.id); if (to) await ask("to", Math.max(0, to.x - 40), Math.max(0, to.y - P.h / 3)); else if (!e || !(await ask("show", e.id))) return; P = await look(); r = P && frameOf(m, P); }
    if (!off(r, P)) { const c = M.crop(r, P, m.strokes.length ? 96 : 48), v = (await call("design.shot", { rect: c })).v; if (v) m.pic = await paint(v, c, m, P); } if (back) await ask("to", ...back);
  } catch { /* it goes without a picture */ }
}
/** The page's picture with his marks on it. */
async function paint(url, c, m, P) {
  const img = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = url; }), k = Math.min(1, 1800 / Math.max(img.width, img.height)), cv = document.createElement("canvas"); cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  const g = cv.getContext("2d"), z = cv.width / c.w; g.drawImage(img, 0, 0, cv.width, cv.height); g.scale(z, z); g.translate(-c.x, -c.y); g.lineJoin = g.lineCap = "round";
  const frame = (r, dash) => { g.setLineDash(dash ? [5, 4] : []); g.lineWidth = 3; g.strokeStyle = "#fff"; g.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4); g.lineWidth = 1.5; g.strokeStyle = "#0b7f8c"; g.strokeRect(r.x - 2, r.y - 2, r.w + 4, r.h + 4); g.setLineDash([]); };
  if (m.area) frame(screen(m.area, P), true); else for (const e of m.els) { const r = placeOf(e, P); if (r) frame(r); }
  g.translate(-P.x, -P.y); for (const s of m.strokes) ink(g, s); const out = cv.toDataURL("image/png"); return out.length < 1.5e6 ? out : cv.toDataURL("image/jpeg", 0.88);
}
function ink(g, s) {
  g.strokeStyle = g.fillStyle = s.ink; g.lineWidth = 3; if (s.k === "text") { g.font = "600 16px sans-serif"; g.textBaseline = "top"; g.fillText(s.t, s.a.x, s.a.y + 2); return; }
  if (s.k === "pen") return g.stroke(new Path2D(M.curve(s.pts))); if (s.k === "box") return g.strokeRect(Math.min(s.a.x, s.b.x), Math.min(s.a.y, s.b.y), Math.abs(s.b.x - s.a.x), Math.abs(s.b.y - s.a.y));
  g.beginPath(); g.moveTo(s.a.x, s.a.y); g.lineTo(s.b.x, s.b.y); const [p, q] = M.tip(s.a, s.b); g.moveTo(p.x, p.y); g.lineTo(s.b.x, s.b.y); g.lineTo(q.x, q.y); g.stroke();
}
const pageNow = () => { const w = D.of ? S.pages[D.of]?.width : S.pv.width; return { url: D.url, w: D.page?.w || 0, as: /phone|tablet/.test(w) ? w : "" }; };
/** On their way into the code: n: from which item of the chat on. go: they were sent, not only put into the box. */
function away(chat, marks, n, go) { const s = D.sent; D.sent = { chat, marks: [...(s?.marks || []), ...marks], n: s?.chat === chat ? s.n : n, go: go || !!s?.go, ran: /run|ask/.test(S.chats[chat]?.status || "") }; track(); }
/** All that waits, and the open card, as one message to the chat he writes in. */
export async function send() {
  const c = near.value; if (D.busy || !c) return; if (D.edit) await words(true); D.busy = "send"; try {
    await settle(); const l = [...D.marks]; if (!l.length) return; for (const m of l) { await m.shot; if (!m.pic) await picture(m, true); }
    const { text, chips } = M.message(l, pageNow()), n = c.items.length; D.marks = D.marks.filter((m) => !l.includes(m)); let r = null; try { r = await A.send(c, text, chips, { keep: true }); } catch { /* they wait again */ }
    if (r?.ok) { D.tool = "pick"; away(c.id || S.chatId, l, n, true); } else D.marks = [...l, ...D.marks];
  } finally { D.busy = ""; }
}
/** The open card into the chat box instead: he writes more there. */
export async function toBox() {
  const c = near.value, m = D.m; if (D.busy || !m || !c) return; D.busy = "box"; try {
    await picture(m, true); const { text, chips } = M.message([m], pageNow()); D.m = null; D.marks = D.marks.filter((x) => toRaw(x) !== toRaw(m)); A.setDraft(c, [c.draft.text, text].filter((t) => t.trim()).join("\n"), [...c.draft.chips, ...chips]); if (c.id) away(c.id, [m], c.items.length); await A.toBox();
  } finally { D.busy = ""; }
}
/** The AI has loaded its page itself since it wrote the last file: then it stays as it is, with what stands in it. */
const looked = (s) => !!D.of && (S.open[s.chat]?.items || []).slice(s.n).findLast((i) => i.k === "files" || i.k === "page")?.k === "page";
/** The chat is done: what was tried leaves the page, which shows the code as it is now. */
async function finish() {
  const s = D.sent; if (!s) return; D.sent = null; const wrote = (S.open[s.chat]?.items || []).slice(s.n).some((i) => i.k === "files"), used = new Set([D.m, ...D.marks].filter(Boolean).flatMap((m) => m.els.map((e) => e.id)));
  await ask("clear", s.marks.flatMap((m) => m.els.map((e) => e.id)).filter((id) => id && !used.has(id))); if (wrote && !looked(s) && !(await ask("live"))) call("preview.do", { what: "reload", page: D.of }); track();
}
watch(() => D.sent && [S.chats[D.sent.chat]?.status, D.sent.chat], (v) => { if (!v || !D.sent) return; const c = S.open[D.sent.chat]; if (v[0] === "run" || v[0] === "ask") D.sent.ran = true; else if (D.sent.ran && !c?.items.some((i) => i.wait)) finish(); });
// what he put into the box and then threw away is not on its way any more
let idle = 0; watch(() => { const s = D.sent, c = s && !s.go && !s.ran && S.open[s.chat]; return c ? c.draft.chips.some((x) => x.data?.design) : null; }, (has, was) => { clearTimeout(idle); if (was && has === false) idle = setTimeout(() => { const s = D.sent; if (s && !s.go && !s.ran) finish(); }, 1500); });
