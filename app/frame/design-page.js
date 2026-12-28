// Design Mode, the part that is in the page (frame/design.js puts it there). It answers questions about elements and tries changes
// on them; it draws nothing and hears no key and no click: the frames, the notes and the drawing are Kural's own page, which lies above.
// It runs in an isolated world: the page can't see it, call it or answer in its place. Only the DOM and the CSSOM are used, so a
// strict security policy of the page stops nothing (a style attribute or a <style> would be stopped, element.style is not).
/** One element is known by a number. When the page draws itself anew, it is found again by its place, with what was tried on it. */
function page() {
  if (globalThis.__kuralDesign) return true;
  const D = document, ROOT = () => D.documentElement, all = new Map(), of = new WeakMap(); let last = 0;
  const attr = (n, k) => Element.prototype.getAttribute.call(n, k), one = (s) => { try { return D.querySelector(s); } catch { return null; } };   // (a form's own fields can hide form.id)
  const cut = (t, n) => String(t ?? "").slice(0, n), words = (t, n) => cut(String(t ?? "").trim().replace(/\s+/g, " "), n), px = (v) => Math.round((parseFloat(v) || 0) * 100) / 100;
  const box = (r) => ({ x: r.left, y: r.top, w: r.width, h: r.height }), good = (n) => n && n.nodeType === 1 && n !== ROOT() && !/^(head|script|style|link|meta)$/.test(n.localName);
  function place(el) {
    const out = []; for (let n = el; n && n.nodeType === 1 && n !== ROOT(); n = n.parentElement) {
      const id = attr(n, "id"); if (id && D.querySelectorAll("#" + CSS.escape(id)).length === 1) { out.unshift("#" + CSS.escape(id)); break; }
      const t = n.localName, same = n.parentElement ? [...n.parentElement.children].filter((c) => c.localName === t) : []; out.unshift(same.length > 1 ? `${CSS.escape(t)}:nth-of-type(${same.indexOf(n) + 1})` : CSS.escape(t));
    } return out.join(" > ");
  }
  function name(el) { if (el === D.body) return "The whole page"; const all = words(el.innerText, 80), t = all.length > 60 && !own(el).length ? "" : words(all || attr(el, "aria-label") || attr(el, "alt") || attr(el, "placeholder") || "", 40), id = attr(el, "id"), c = (attr(el, "class") || "").trim().split(/\s+/)[0]; return t ? `${el.localName} “${t.slice(0, 32)}${t.length > 32 ? "…" : ""}”` : el.localName + (id ? "#" + id : c ? "." + c : ""); }
  const keep = (el) => { let e = of.get(el); if (!e) { const sel = place(el); e = { id: ++last, el, sel, first: sel /* where it stood before he moved it */, tag: el.localName, now: new Map(), was: new Map(), texts: new Map(), order: null, html: "" }; of.set(el, e); all.set(e.id, e); if (all.size > 4000) for (const [k, x] of all) { if (all.size < 2000) break; if (!touched(x) && !held.has(k)) { all.delete(k); of.delete(x.el); } } } return e; };
  const touched = (e) => e.now.size || e.texts.size || e.order; let held = new Set();
  function get(id) {
    const e = all.get(+id); if (!e) return null; if (e.el.isConnected) return e;
    const n = one(e.sel); if (!n || n.localName !== e.tag || (of.get(n) && touched(of.get(n)))) return null;      // drawn anew at the same place
    of.set(n, e); e.el = n; e.was = new Map(); e.order = null; paint(e); for (const [k, t] of e.texts) { const x = n.childNodes[k]; if (x?.nodeType === 3 && x.data === t.was) x.data = t.now; else e.texts.delete(k); } return e;
  }

  // ---------- its look. A value from Kural: a number (pixels), or words of CSS. null: as the page has it
  const SIDES = { t: "top", r: "right", b: "bottom", l: "left" }, ROUND = ["top-left", "top-right", "bottom-right", "bottom-left"].map((c) => `border-${c}-radius`);
  const css = { color: ["color"], fill: ["background-color"], size: ["font-size"], weight: ["font-weight"], round: ROUND, gap: ["row-gap", "column-gap"] }; for (const s in SIDES) { css["p" + s] = ["padding-" + SIDES[s]]; css["m" + s] = ["margin-" + SIDES[s]]; }
  const put = (e, k, v) => { if (!e.was.has(k)) e.was.set(k, [e.el.style.getPropertyValue(k), e.el.style.getPropertyPriority(k)]); e.el.style.setProperty(k, v, "important"); };
  function paint(e) {
    const el = e.el, set = new Set(), to = (k, v) => { set.add(k); put(e, k, v); };
    if (e.now.size) { if (!e.was.size) e.bare = attr(el, "style") === null; to("transition", "none"); }                          // its own soft change would run behind his hand
    for (const [p, v] of e.now) if (css[p]) { for (const k of css[p]) to(k, typeof v === "number" && p !== "weight" ? v + "px" : String(v)); if (p === "fill" && /gradient/.test(getComputedStyle(el).backgroundImage)) to("background-image", "none"); }
    if (e.now.get("show") === false) to("display", "none");
    for (const [p, k, side] of [["w", "width", "offsetWidth"], ["h", "height", "offsetHeight"]]) {
      const v = e.now.get(p); if (v === undefined) continue; if (typeof v !== "number") { to(k, v); continue; }
      const s = getComputedStyle(el), more = s.boxSizing === "border-box" ? 0 : (p === "w" ? ["paddingLeft", "paddingRight", "borderLeftWidth", "borderRightWidth"] : ["paddingTop", "paddingBottom", "borderTopWidth", "borderBottomWidth"]).reduce((n, x) => n + px(s[x]), 0);
      to(k, Math.max(0, v - more) + "px");                                                                                          // he means the size he sees
      if (Math.abs(el[side] - v) > 0.6) { to("min-" + k, "0"); to("max-" + k, "none"); to("flex-grow", "0"); to("flex-shrink", "0"); to("flex-basis", "auto"); }      // something of the page holds it: for the look it lets go
    }
    // its own soft change comes back last, when all else stands already: else one reads values on their way
    for (const [k, [v, how]] of [...e.was].sort(([a], [b]) => (a === "transition") - (b === "transition"))) if (!set.has(k)) { if (k === "transition") void getComputedStyle(el).opacity; if (v) el.style.setProperty(k, v, how); else el.style.removeProperty(k); e.was.delete(k); }
    if (!e.was.size && e.bare && !attr(el, "style")) el.removeAttribute("style");
  }
  let ink = null; const seen = new Map();
  function colour(c) {      // any colour of CSS as [#rrggbb, how solid]
    c = String(c || ""); if (seen.has(c)) return seen.get(c); ink ||= new OffscreenCanvas(1, 1).getContext("2d", { willReadFrequently: true });
    let v = null; ink.fillStyle = "#010203"; ink.fillStyle = c; const a = ink.fillStyle; ink.fillStyle = "#030201"; ink.fillStyle = c;
    if (a === ink.fillStyle) { ink.clearRect(0, 0, 1, 1); ink.fillRect(0, 0, 1, 1); const d = ink.getImageData(0, 0, 1, 1).data; v = ["#" + [0, 1, 2].map((i) => (d[3] ? d[i] : 0).toString(16).padStart(2, "0")).join(""), Math.round((d[3] / 255) * 100) / 100]; }
    if (seen.size > 3000) seen.clear(); seen.set(c, v); return v;
  }
  /** The names and values of the page's own colours: its variables first, then what stands most often on the page. */
  function palette() {
    const names = new Set(), out = [], had = new Set(), s = getComputedStyle(ROOT()), add = (hex, var_) => { if (had.has(hex) || out.length >= 28) return; had.add(hex); out.push({ hex, ...(var_ ? { name: var_ } : {}) }); };
    const read = (rules, d = 0) => { for (const r of rules || []) { if (names.size > 400) return; if (r.style && /(^|,)\s*(:root|html|:host)\b/.test(r.selectorText || "")) for (const k of r.style) { if (/^--[\w-]{1,60}$/.test(k)) names.add(k); } if (r.cssRules && d < 3) read(r.cssRules, d + 1); } };
    for (const x of [...D.styleSheets, ...(D.adoptedStyleSheets || [])]) { try { read(x.cssRules); } catch { /* another site's */ } }
    for (const n of names) { const v = s.getPropertyValue(n).trim(), c = v && !/^[\d.\s-]+(px|rem|em|%|m?s)?$/.test(v) && colour(v); if (c && c[1] === 1) add(c[0], n); if (out.length >= 20) break; }
    const often = new Map(); let n = 0; for (const el of D.body?.getElementsByTagName("*") || []) { if (++n > 700) break; const c = getComputedStyle(el); for (const v of [c.backgroundColor, c.color]) { const h = colour(v); if (h && h[1] === 1) often.set(h[0], (often.get(h[0]) || 0) + 1); } }
    for (const [h] of [...often].sort((a, b) => b[1] - a[1]).slice(0, 12)) add(h); return out;
  }

  // ---------- what one is
  const rows = (el) => { const p = el.parentElement && getComputedStyle(el.parentElement); return !!p && (/flex/.test(p.display) ? !/^column/.test(p.flexDirection) : /grid/.test(p.display) ? !/^\S+$/.test(p.gridTemplateColumns.trim()) : /^inline|^table-cell/.test(getComputedStyle(el).display)); };
  const kin = (el) => (el === D.body ? [el] : el.parentElement ? [...el.parentElement.children].filter((n) => !/^(script|style|template)$/.test(n.localName)) : []);
  const own = (el) => [...el.childNodes].map((n, k) => [n, k]).filter(([n]) => n.nodeType === 3 && n.data.trim());      // the words that stand in it itself
  function look(e) {
    const el = e.el, s = getComputedStyle(el), v = { w: Math.round((el.offsetWidth ?? el.getBoundingClientRect().width) * 100) / 100, h: Math.round((el.offsetHeight ?? el.getBoundingClientRect().height) * 100) / 100, size: px(s.fontSize), weight: +s.fontWeight || 400, color: colour(s.color), fill: colour(s.backgroundColor), show: s.display !== "none" };
    for (const k in SIDES) { v["p" + k] = px(s["padding-" + SIDES[k]]); v["m" + k] = px(s["margin-" + SIDES[k]]); } const r = ROUND.map((k) => px(s.getPropertyValue(k))); v.round = r.every((x) => x === r[0]) ? r[0] : null; const g = [px(s.rowGap), px(s.columnGap)]; v.gap = g[0] === g[1] ? g[0] : null;
    const l = kin(el), i = l.indexOf(el), plain = s.display === "inline" && !/^(img|svg|video|canvas|input|button|select|textarea|iframe)$/.test(el.localName);
    return { v, can: { size: !plain, gap: /flex|grid/.test(s.display) && el.childElementCount > 1, text: own(el).length > 0, at: i, back: i > 0, on: i >= 0 && i < l.length - 1, row: rows(el), grad: /gradient/.test(s.backgroundImage), up: good(el.parentElement) } };
  }
  function html(e) {      // as it was before he tried something, and without what is typed in or hidden in a field, and without scripts
    if (e.html) return e.html; const many = e.el.getElementsByTagName("*").length > 300, n = D.implementation.createHTMLDocument("").importNode(e.el, !many);
    for (const x of [n, ...n.querySelectorAll("*")]) { if (x.localName === "input" && !/^(submit|button|reset)$/i.test(attr(x, "type") || "")) x.removeAttribute("value"); if (/^(script|style|textarea|template)$/.test(x.localName)) x.replaceChildren(); for (const k of ["src", "srcset", "href", "poster"]) if (/^\s*data:/i.test(attr(x, k) || "")) x.setAttribute(k, "data:"); } return (e.html = cut(n.outerHTML, 2000));
  }
  const brief = (e) => ({ id: e.id, name: name(e.el), tag: e.tag, rect: box(e.el.getBoundingClientRect()) });
  const info = (e) => ({ ...brief(e), ...look(e), sel: e.sel, html: html(e), text: words(e.el.innerText, 300), path: steps(e.el), now: Object.fromEntries(e.now) });
  const steps = (el) => { const out = []; for (let n = el; n && n !== ROOT(); n = n.parentElement) out.unshift(n.parentElement ? [...n.parentElement.children].indexOf(n) : 0); return out; };
  const under = (x, y) => { let n = D.elementFromPoint(x, y); while (n && n.nodeType === 1 && !good(n) && n.parentElement) n = n.parentElement; return good(n) ? n : null; };

  // ---------- the words of one, changed in their place
  const spot = (x, y) => { const c = D.caretPositionFromPoint?.(x, y); if (c) return [c.offsetNode, c.offset]; const r = D.caretRangeFromPoint?.(x, y); return r ? [r.startContainer, r.startOffset] : [null, 0]; };
  const shape = (t) => { const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(t); return { a: m[1], t: m[2], z: m[3] }; };
  function text(e, k) { const n = e.el.childNodes[k]; if (n?.nodeType !== 3) return null; const t = e.texts.get(k), s = shape(t ? t.was : n.data), flat = !/^(pre|break-spaces)/.test(getComputedStyle(e.el).whiteSpace); return { n, s, flat, from: flat ? s.t.replace(/\s+/g, " ") : s.t }; }
  function caret(n, a, b, el) {
    const r = D.createRange(), rects = (x, y) => { r.setStart(n, Math.min(x, n.length)); r.setEnd(n, Math.min(y, n.length)); return [...r.getClientRects()]; }, s = getComputedStyle(el), at = (i) => { const l = rects(i, i); let c = l[l.length - 1]; if (!c && i > 0) { c = rects(i - 1, i).pop(); if (c) return { x: c.right, y: c.top, h: c.height }; } if (!c && n.length) { c = rects(i, i + 1)[0]; } if (c) return { x: c.left, y: c.top, h: c.height }; const q = el.getBoundingClientRect(); return { x: q.left + px(s.paddingLeft), y: q.top + px(s.paddingTop), h: px(s.fontSize) * 1.2 }; };
    return { caret: at(b), marks: a === b ? [] : rects(a, b).slice(0, 60).map(box), colour: colour(s.color)?.[0], rect: box(el.getBoundingClientRect()) };
  }

  const DO = {
    /** His hand is over this place. */
    at: (x, y) => { const n = under(x, y); return n ? brief(keep(n)) : null; },
    step(id, way) { const e = get(id); if (!e) return null; const l = kin(e.el), i = l.indexOf(e.el), n = way === "up" ? e.el.parentElement : way === "in" ? [...e.el.children].find(good) : l[i + (way === "next" ? 1 : -1)]; return good(n) ? brief(keep(n)) : null; },
    info: (ids) => ids.map((id) => { const e = get(id); return e ? info(e) : null; }),
    /** The biggest elements that lie wholly in a frame he pulled. */
    inside(r) { const out = [], go = (el) => { for (const n of el.children) { if (out.length >= 8) return; if (!good(n)) continue; const b = n.getBoundingClientRect(); if (!b.width || !b.height) { if (n.childElementCount) go(n); continue; } if (b.left >= r.x - 2 && b.top >= r.y - 2 && b.right <= r.x + r.w + 2 && b.bottom <= r.y + r.h + 2) out.push(info(keep(n))); else if (b.right > r.x && b.left < r.x + r.w && b.bottom > r.y && b.top < r.y + r.h) go(n); } }; if (D.body) go(D.body); return out; },
    palette,
    set(ids, prop, v) { hot(); return ids.map((id) => { const e = get(id); if (!e || !(css[prop] || /^(w|h|show)$/.test(prop))) return null; html(e); if (v === null || v === undefined) e.now.delete(prop); else e.now.set(prop, v); paint(e); return { id: e.id, ...look(e), rect: box(e.el.getBoundingClientRect()) }; }); },
    /** to: its place among the others, from 0. */
    move(id, to) { hot(); const e = get(id), p = e?.el.parentElement; if (!p) return null; html(e); const l = kin(e.el), i = l.indexOf(e.el); e.order ||= { was: i, of: l.length }; to = Math.max(0, Math.min(l.length - 1, to)); if (to !== i) p.insertBefore(e.el, to > i ? l[to].nextSibling : l[to]); const r = { id: e.id, from: e.order.was, to, of: e.order.of, ...look(e), rect: box(e.el.getBoundingClientRect()) }; if (e.order.was === to) e.order = null; e.sel = place(e.el); return r; },
    /** Which words, and where in them. Without a place: all of the first ones. */
    words(id, x, y) { const e = get(id), l = e ? own(e.el) : []; if (!l.length) return null; html(e); let [n, i] = x === undefined ? [null, 0] : spot(x, y); let k = l.find(([m]) => m === n)?.[1]; if (k === undefined) { k = l[0][1]; n = null; } const t = text(e, k), now = e.texts.has(k) ? shape(t.n.data).t : t.from; return { k, from: t.from, t: now.replace(/\u00a0$/, " "), at: n ? Math.max(0, Math.min(now.length, i - t.s.a.length)) : null }; },
    offset(id, k, x, y) { const e = get(id), t = e && text(e, k); if (!t) return null; const [n, i] = spot(x, y); return n === t.n ? Math.max(0, i - t.s.a.length) : null; },
    /** v: the new words (null: as they were); a, b: what is marked, for the cursor Kural draws. */
    write(id, k, v, a, b) { hot(); const e = get(id), t = e && text(e, k); if (!t) return null; if (v === null) { const w = e.texts.get(k); if (w) t.n.data = w.was; e.texts.delete(k); return { rect: box(e.el.getBoundingClientRect()) }; } if (!e.texts.has(k)) e.texts.set(k, { was: t.n.data, now: "" }); const now = t.s.a + (t.flat ? v.replace(/ $/, "\u00a0") : v) + t.s.z; if (t.n.data !== now) t.n.data = now; e.texts.get(k).now = now; if (v === t.from && t.s.t === v) e.texts.delete(k); return caret(t.n, t.s.a.length + a, t.s.a.length + b, e.el); },
    /** Everything tried on these is taken back. */
    clear(ids) { hot(); for (const id of ids || [...all.keys()]) { const e = all.get(+id); if (!e || !touched(e)) continue; const l = e.el.isConnected && e.order ? kin(e.el) : null; if (l) { const i = l.indexOf(e.el), to = Math.min(e.order.was, l.length - 1); if (i !== to) e.el.parentElement.insertBefore(e.el, to > i ? l[to].nextSibling : l[to]); } for (const [k, t] of e.texts) { const n = e.el.childNodes[k]; if (n?.nodeType === 3 && n.data === t.now) n.data = t.was; } e.now.clear(); e.texts.clear(); e.order = null; if (e.was.size) paint(e); } return true; },
    /** A new page: what he has not sent yet is looked for by its place, and tried again. */
    again: (list) => list.map((x) => { const had = all.get(x.id), n = had?.first === x.sel && had.tag === x.tag && had.el.isConnected ? had.el : one(x.sel); if (!good(n) || n.localName !== x.tag) return null; const e = keep(n); html(e); for (const [p, v] of Object.entries(x.now || {})) if (css[p] || /^(w|h|show)$/.test(p)) e.now.set(p, v); if (e.now.size) paint(e); for (const t of x.texts || []) { const q = text(e, t.k); if (q && q.from === t.from) DO.write(e.id, t.k, t.to, 0, 0); } if (x.order && kin(n).indexOf(n) === x.order.from) DO.move(e.id, x.order.to); return info(e); }),
    /** The page scrolls, and hears nothing of the wheel itself: a page that moves something with it must not. */
    scroll(x, y, dx, dy) { hot(); const free = (s) => s.overflowX === "visible" && s.overflowY === "visible", top = getComputedStyle(ROOT()), inner = D.body && getComputedStyle(D.body), win = free(top) && inner ? inner : top;       // whose overflow is the window's
      const may = (n, d, a, b, c, o) => d && n[c] > n[b] + 1 && (o || (d < 0 ? n[a] > 0 : Math.ceil(n[a] + n[b]) < n[c])); for (let n = D.elementFromPoint(x, y); n && n !== ROOT() && (n !== D.body || win === top); n = n.parentElement) { const s = getComputedStyle(n), oy = /auto|scroll/.test(s.overflowY), ox = /auto|scroll/.test(s.overflowX); if ((oy && may(n, dy, "scrollTop", "clientHeight", "scrollHeight")) || (ox && may(n, dx, "scrollLeft", "clientWidth", "scrollWidth"))) { n.scrollBy({ left: dx, top: dy, behavior: "instant" }); return true; } } const still = (o) => /hidden|clip/.test(o); scrollBy({ left: still(win.overflowX) ? 0 : dx, top: still(win.overflowY) ? 0 : dy, behavior: "instant" }); return true; },
    show(id) { hot(); const e = get(id); if (e) e.el.scrollIntoView({ block: "center", inline: "nearest", behavior: "instant" }); return !!e; },
    to(x, y) { hot(); scrollTo({ left: x, top: y, behavior: "instant" }); return true; },
    /** Does the page take changes of its files by itself (Vite, Next, webpack)? Then it isn't loaded again. */
    live: () => !!one('script[src*="@vite/client"],script[src*="/_next/"],script[src*="webpack-dev-server"],script[src*="react-refresh"]'),
    /** Waits until something moved: where these stand now. was: what Kural knows already. */
    watch(ids, was) { held = new Set(ids.map(Number)); waiting?.(null); return new Promise((done) => { const from = performance.now(); waiting = (v) => { waiting = null; clearTimeout(timer); done(v); }; const go = () => { if (!waiting) return; const v = now(ids), k = JSON.stringify(v); if (k !== was || performance.now() - from > 4000) return waiting(k); soon(go); }; go(); }); },
    where: (ids) => now(ids),
    /** Two pictures later all of it is drawn: then one is taken. */
    drawn: () => new Promise((r) => { const t = setTimeout(() => r(true), 300); requestAnimationFrame(() => requestAnimationFrame(() => { clearTimeout(t); r(true); })); }),
    stop() { waiting?.(null); held = new Set(); return true; },
  };
  let waiting = null, timer = 0, until = 0; const hot = () => { until = performance.now() + 500; if (waiting && slow) { clearTimeout(timer); slow = false; timer = 0; const g = next; requestAnimationFrame(() => g?.()); } }; let slow = false, next = null;
  const soon = (go) => { next = go; if (performance.now() < until) requestAnimationFrame(() => next === go && go()); else { slow = true; timer = setTimeout(() => { slow = false; go(); }, 150); } };
  const r1 = (v) => Math.round(v * 10) / 10, now = (ids) => ({ x: r1(scrollX), y: r1(scrollY), w: innerWidth, h: innerHeight, at: Object.fromEntries(ids.map((id) => { const e = get(id), r = e && e.el.getBoundingClientRect(); return [id, r && (r.width || r.height) ? [r1(r.left), r1(r.top), r1(r.width), r1(r.height)] : null]; })) });
  for (const t of ["scroll", "resize", "transitionrun", "animationstart", "load"]) addEventListener(t, hot, { capture: true, passive: true }); new MutationObserver(hot).observe(D, { childList: true, subtree: true, attributes: true, characterData: true });
  D.activeElement?.blur?.(); getSelection()?.removeAllRanges();
  globalThis.__kuralDesign = (name, args) => (Object.hasOwn(DO, name) ? DO[name](...args) : null); return true;
}

/** Runs among the page's own scripts, because React, Vue and Svelte keep there what they know: which component drew this and in which file.
    The page could say anything here. It is told to the AI as something the page says, no more. */
function component(steps) {
  const s = (v, n = 120) => (typeof v === "string" && v ? v.slice(0, n) : ""), base = (f) => f.split(/[\\/]/).pop().replace(/\.(vue|svelte)$/, ""); let el = document.documentElement; for (const i of steps) el = el?.children[i]; if (!el) return null;
  const out = { by: "", stack: [], file: "", line: 0 }, add = (n) => { if (n && out.stack.length < 6 && out.stack[out.stack.length - 1] !== n) out.stack.push(n); };
  const key = Object.keys(el).find((k) => /^__react(Fiber|InternalInstance)\$/.test(k));
  if (key) { out.by = "React"; for (let f = el[key], i = 0; f && i < 120 && out.stack.length < 6; f = f.return, i++) {
    if (!out.file && f._debugSource) { out.file = s(f._debugSource.fileName, 300); out.line = +f._debugSource.lineNumber || 0; }
    if (!out.file && f._debugStack) { const m = String(f._debugStack.stack || "").split("\n").map((l) => /(https?:\/\/[^\s)]+?)(?:\?[^\s):]*)?:\d+:\d+/.exec(l)).find((x) => x && !/node_modules|\/@|react/i.test(x[1])); if (m) out.file = s(new URL(m[1]).pathname, 300); }      // React 19 (the line is one of what the server made of it: not said)
    const t = f.type; if (t && typeof t !== "string") add(s(t.displayName || t.name || t.render?.displayName || t.render?.name || t.type?.displayName || t.type?.name)); } }
  if (!out.by) { let n = el; while (n && !n.__vueParentComponent && !n.__vue__) n = n.parentElement; const v3 = n?.__vueParentComponent;
    if (n) { out.by = "Vue"; for (let c = v3 || n.__vue__, i = 0; c && i < 60 && out.stack.length < 6; c = v3 ? c.parent : c.$parent, i++) { const t = (v3 ? c.type : c.$options) || {}, f = s(t.__file, 300); add(s(t.name || t.__name || t._componentTag) || (f && base(f))); out.file ||= f; } } }
  if (!out.by) { let n = el; while (n && !n.__svelte_meta) n = n.parentElement; const l = n?.__svelte_meta?.loc; if (l) { out.by = "Svelte"; out.file = s(l.file, 300); out.line = (+l.line || 0) + 1; add(out.file && base(out.file)); } }
  return out.by && (out.stack.length || out.file) ? out : null;
}
module.exports = { page, component };
