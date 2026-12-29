// Uses one page like a person, through CDP (webContents.debugger): reads it (outline.js), points, presses, types, takes a picture. From 1.x (extension/lib/browser/page.js).
// Presses and keys are real input events at the middle of the element, after looking that nothing covers it there. Everything works while the view is hidden.
// Who may do what is not decided here: about() says what a call would touch, the host asks its rule, and act() looks again: other facts, nothing is done.
const path = require("path"), K = require("./keys"), O = require("./outline"), { HELPERS, NOPRINT } = require("./inside"), { strong, mute } = require("../../host/claude/policy/clicks");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms)), one = O.clip;
/** More parts than that aren't read as a whole: it takes many seconds, and Kural would stand still meanwhile. */
const HUGE = 40000;
/** A page that is drawn smaller than that can't be read on its picture. */
const READ = 0.45;
/** This is not possible, and why: the AI reads it. */
class Stop extends Error {}

class Drive {
  /** o: {asks(): a question of the page that waits, busy(): Kural still has the page, held(): waits until no request is held, loading(): another page comes, calm(): reduce motion, press(x, y), typed(key): a press or key comes, it is Kural's own} */
  constructor(wc, o) { this.wc = wc; this.o = o; this.d = wc.debugger; this.refs = new Map(); this.byNode = new Map(); this.next = 1; this.kids = new Map(); this.worlds = new Map(); this.main = ""; this.last = []; this.errors = []; this.size = { w: 1280, h: 800, scale: 1, zoom: 1 }; this.shown = false; this.chooser = null; this.seen = null; }
  /** Before any address: about:blank is there already. */
  async attach() {
    this.d.attach("1.3"); this.d.on("message", (_, m, p, sid) => this.heard(m, p, sid || "")); await this.ready(""); await this.send("Emulation.setFocusEmulationEnabled", { enabled: true }); this.main = (await this.send("Page.getFrameTree")).frameTree.frame.id;
  }
  /** What every frame needs, also one of another site, before a line of its own script runs. */
  async ready(sid) { await Promise.all([this.send("Page.enable", {}, sid), this.send("Page.addScriptToEvaluateOnNewDocument", { source: NOPRINT, runImmediately: true }, sid), this.send("Page.setInterceptFileChooserDialog", { enabled: true }, sid).catch(() => {}), this.send("Target.setAutoAttach", { autoAttach: true, waitForDebuggerOnStart: true, flatten: true, filter: [{ type: "iframe" }] }, sid)]); }
  send(method, params = {}, sid = "", ms = 15000) { let t; return Promise.race([this.d.sendCommand(method, params, sid || undefined), new Promise((_, no) => { t = setTimeout(() => no(new Error(`${method}: no answer`)), ms); })]).finally(() => clearTimeout(t)); }
  heard(m, p, sid) {
    if (m === "Target.attachedToTarget") { const s = p.sessionId; if (p.targetInfo.type === "iframe") this.kids.set(p.targetInfo.targetId, { sid: s, up: sid }); this.ready(s).catch(() => {}).finally(() => this.send("Runtime.runIfWaitingForDebugger", {}, s).catch(() => {})); }
    else if (m === "Target.detachedFromTarget") { for (const [f, k] of this.kids) if (k.sid === p.sessionId) this.kids.delete(f); }
    else if (m === "Page.frameNavigated") { for (const k of this.worlds.keys()) if (k.endsWith(`|${p.frame.id}`)) this.worlds.delete(k); if (!p.frame.parentId && !sid) { this.main = p.frame.id; this.worlds.clear(); this.refs.clear(); this.byNode.clear(); this.chooser = null; this.last = []; } }      // (the numbers count on, so an old one never names something new)
    else if (m === "Page.fileChooserOpened" && p.backendNodeId) this.chooser = { backend: p.backendNodeId, sid, many: p.mode === "selectMultiple" };
    this.o.event?.(m, p, sid);
  }
  /** Size of the page, and how big it is drawn (the panel is narrower than the page). Input counts after the drawing: page x scale. zoom: the one Chromium keeps for this site; it draws bigger, and input over CDP is multiplied by it once more */
  /** One after the other: a picture taken while the size changes shows the page small in a corner. */
  alone(f) { const p = (this.queue || Promise.resolve()).then(f); this.queue = p.catch(() => {}); return p; }
  resize(o) { return this.alone(() => this.sized(o)); }
  picture(o) { return this.alone(() => this.taken(o)); }
  async sized({ w, h, scale = 1, zoom: z = 1, phone = false }) { this.size = { w, h, scale, zoom: z }; const W = Math.round(w * z), H = Math.round(h * z); await this.send("Emulation.setDeviceMetricsOverride", { width: W, height: H, deviceScaleFactor: 0, mobile: phone, scale: scale / z, ...(phone ? { screenWidth: W, screenHeight: H } : {}) }); }

  // ---------- Kural's world in a frame
  async world(sid = "", frame = this.main) { const k = `${sid}|${frame}`; if (!this.worlds.has(k)) { const p = (async () => { const { executionContextId: id } = await this.send("Page.createIsolatedWorld", { frameId: frame, worldName: "kural" }, sid); await this.send("Runtime.evaluate", { expression: HELPERS, contextId: id }, sid); return id; })(); this.worlds.set(k, p); p.catch(() => this.worlds.delete(k)); } return this.worlds.get(k); }
  async again(at, f) { for (let i = 0; ; i++) try { return await f(await this.world(at.sid, at.frame)); } catch (e) { if (i || !/context|destroyed/i.test(e.message)) throw e; this.worlds.delete(`${at.sid || ""}|${at.frame || this.main}`); } }
  val(r) { if (r.exceptionDetails) throw new Error(one(r.exceptionDetails.exception?.description || r.exceptionDetails.text, 300)); return r.result.value; }
  /** A function of inside.js without an element. */
  eval(code, at = {}, ms) { return this.again(at, async (contextId) => this.val(await this.send("Runtime.evaluate", { expression: `globalThis.__kural.${code}`, contextId, returnByValue: true, awaitPromise: true }, at.sid, ms))); }
  async object(at) { return this.again(at, async (executionContextId) => { try { return (await this.send("DOM.resolveNode", { backendNodeId: at.backend, executionContextId, objectGroup: "kural" }, at.sid)).object.objectId; } catch (e) { if (/node/i.test(e.message) && !/context/i.test(e.message)) throw new Stop("That part isn't on the page any more. Look again."); throw e; } }); }
  async call(at, name, ...args) { const objectId = await this.object(at), raw = args.at(-1)?.raw; if (raw) args.pop(); const r = await this.send("Runtime.callFunctionOn", { objectId, functionDeclaration: `function(...a){return globalThis.__kural.${name}(this,...a)}`, arguments: args.map((a) => (a?.objectId ? a : { value: a })), returnByValue: !raw, awaitPromise: true, objectGroup: "kural" }, at.sid); const v = this.val(r); if (!raw) this.send("Runtime.releaseObjectGroup", { objectGroup: "kural" }, at.sid).catch(() => {}); /* (raw: who asked still needs it) */ return raw ? r.result.objectId || null : v; }

  // ---------- reading
  ref(sid, frame) { return (backend, role, name) => { const k = `${sid}|${backend}`; let n = this.byNode.get(k); if (!n) this.byNode.set(k, (n = this.next++)); this.refs.set(n, { sid, frame, backend, role, name }); return n; }; }
  async tree(sid = "", frame = this.main, depth = 0) {
    const { nodes } = await this.send("Accessibility.getFullAXTree", sid && depth && !frame ? {} : { frameId: frame }, sid), frames = new Map(), t = { nodes, frames, ref: this.ref(sid, frame), sid, frame }; if (depth > 3) return t;
    const owned = nodes.filter((n) => /^Iframe/.test(n.role?.value || "") && n.backendDOMNodeId).slice(0, 12); await Promise.all(owned.map(async (n) => { try { const { node } = await this.send("DOM.describeNode", { backendNodeId: n.backendDOMNodeId }, sid), id = node.frameId || node.contentDocument?.frameId; if (!id) return; const kid = this.kids.get(id); frames.set(n.backendDOMNodeId, await this.tree(kid ? kid.sid : sid, id, depth + 1)); } catch { /* it just went away */ } })); return t;
  }
  async outline() {
    const n = await this.eval("size()", {}, 5000); if (n > HUGE) throw new Stop(`This page is too big to be read as a whole (${n} parts). Look at a picture of it, or open an address that shows less.`);
    const o = O.build(await this.tree()), l = o.lines.filter((x) => x.typed).slice(0, 60); await Promise.all(l.map(async (x) => { const f = await this.call({ sid: x.tree.sid, frame: x.tree.frame, backend: x.backend }, "fill").catch(() => null); if (!f || f.secret) x.t = x.typed > 0 ? `${x.t.slice(0, x.typed)}: (only the user sees what stands here)` : x.t.replace(/\bvalue [^,)]*/, "value only the user sees"); })); return o;
  }
  /** The first line that is on the screen, for a page that is longer than what the AI gets. */
  async top(lines) { const l = lines.map((x, i) => [x, i]).filter(([x]) => x.backend && !x.tree.sid && x.tree.frame === this.main); let a = 0, b = l.length; while (a < b) { const m = (a + b) >> 1; let y = 0; try { const { quads } = await this.send("DOM.getContentQuads", { backendNodeId: l[m][0].backend }); y = quads.length ? Math.max(...quads.map((q) => q[5])) : NaN; } catch { y = NaN; } if (!(y > 0) && !Number.isNaN(y)) a = m + 1; else b = m; } return l[a]?.[1] || 0; }
  part(n) { const r = this.refs.get(n); if (!r) throw new Stop(`There is no part ${n} on this page now. Look again and use a number from there.`); return r; }

  // ---------- where something is
  async offset(sid) { if (!sid) return { x: 0, y: 0 }; const [frame, k] = [...this.kids].find(([, k]) => k.sid === sid) || []; if (!k) throw new Stop("That part isn't on the page any more. Look again."); const { backendNodeId } = await this.send("DOM.getFrameOwner", { frameId: frame }, k.up), { model } = await this.send("DOM.getBoxModel", { backendNodeId }, k.up), up = await this.offset(k.up); return { x: up.x + model.content[0], y: up.y + model.content[1] }; }
  /** The middle of what is on the screen of it, scrolled there first. In the page's own pixels. */
  async point(at) {
    await this.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: at.backend }, at.sid).catch(() => {}); let quads; try { ({ quads } = await this.send("DOM.getContentQuads", { backendNodeId: at.backend }, at.sid)); } catch { throw new Stop("That part can't be seen: it has no size, or it is hidden."); }
    if (at.sid) await this.send("DOM.scrollIntoViewIfNeeded", { backendNodeId: (await this.send("DOM.getFrameOwner", { frameId: [...this.kids].find(([, k]) => k.sid === at.sid)?.[0] })).backendNodeId }).catch(() => {}); const o = await this.offset(at.sid), { cssLayoutViewport: v } = await this.send("Page.getLayoutMetrics");
    for (const q of quads || []) { const xs = [q[0], q[2], q[4], q[6]].map((x) => x + o.x), ys = [q[1], q[3], q[5], q[7]].map((y) => y + o.y), x0 = Math.max(0, Math.min(...xs)), x1 = Math.min(v.clientWidth, Math.max(...xs)), y0 = Math.max(0, Math.min(...ys)), y1 = Math.min(v.clientHeight, Math.max(...ys)); if (x1 - x0 >= 1 && y1 - y0 >= 1) return { x: (x0 + x1) / 2, y: (y0 + y1) / 2 }; } throw new Stop("That part isn't on the screen: it has no size, or lies outside the page.");
  }
  /** What lies on top at a point. (The hit test counts from the top of the whole page, a press from the top of the screen.) */
  async hit({ x, y }, sid = "", frame = this.main) {
    const { cssVisualViewport: v } = await this.send("Page.getLayoutMetrics", {}, sid); let r; try { r = await this.send("DOM.getNodeForLocation", { x: Math.round(x + (v.pageX || 0)), y: Math.round(y + (v.pageY || 0)) }, sid); } catch (e) { if (/No node/i.test(e.message)) return null; throw e; }
    const { node } = await this.send("DOM.describeNode", { backendNodeId: r.backendNodeId }, sid), kid = /^I?FRAME$/.test(node.nodeName) && this.kids.get(node.frameId); if (kid) { const [o, up] = await Promise.all([this.offset(kid.sid), this.offset(sid)]); return this.hit({ x: x - o.x + up.x, y: y - o.y + up.y }, kid.sid, node.frameId); } return { sid, frame: r.frameId || frame, backend: r.backendNodeId };
  }

  // ---------- what a call would touch: facts for the rule. gone: it can't be done, and why
  async about(a) {
    const f = {}, ask = this.o.asks(); if (ask) f.dialog = { type: ask.type, message: ask.message }; if (ask && a.answer === undefined) return f;
    try {
      if (a.fill?.length) f.fill = await Promise.all(a.fill.map(async ({ part }) => { const at = this.part(part), x = await this.call(at, "fill"); if (x.off) throw new Stop(`${part} (${x.label || at.name}) can't be changed now: it is switched off.`); return { part, ...x }; }));
      if (a.click !== undefined) { const at = this.part(a.click), pt = await this.point(at); f.act = { do: "click", part: a.click, ...(await this.under(pt, at, a.click)) }; const fill = await this.call(at, "fill"); if (/^(choice|date|colour)$/.test(fill.kind) && at.role !== "option") throw new Stop(`${a.click} is a field for a ${fill.kind}: set it with fill, not with a click.`); }
      else if (a.key !== undefined) { const k = K.parse(a.key); if (!k) throw new Stop(`Kural doesn't know the key ${JSON.stringify(a.key)}. Use names like Enter, Escape, Tab, ArrowDown, a, Control+a.`); f.act = { do: "key", key: k.key, name: a.key, mods: k.mods, focus: await this.focus(a.fill?.at(-1)?.part) }; }
      else if (a.scroll !== undefined) f.act = { do: "scroll" };
      else if (a.answer !== undefined) { if (!ask) throw new Stop("The page asks nothing now."); f.act = { do: "answer", ok: a.answer === "ok", message: ask.message, type: ask.type, asked: !!ask.asked }; }
      else if (a.file) { const at = this.part(a.file.part); f.act = { do: "file", part: a.file.part, label: (await this.call(at, "press")).label || at.name }; }
      else if (a.at) { const l = this.real(a.at), ends = []; for (const p of l) ends.push(await this.under(p)); if (ends.some((e) => /^(choice|date|colour)$/.test(e.kind))) throw new Stop("There is a field for a choice, a date or a colour: set it with fill and its number."); f.act = { ...(l.length > 1 ? {} : ends[0]), do: "at", drag: l.length > 1, label: ends[0].label, ends }; }
    } catch (e) { if (!(e instanceof Stop)) throw e; f.gone = e.message; }
    return f;
  }
  /** The same place or key as in the facts of the yes? Asked again at the last moment, when the pointer is there and the fields are filled in. */
  same(was, now, after, filled = "") {
    const only = ({ label, role, kind, chain, bare, submits, href, editable, composer, secret, form }, less) => JSON.stringify({ label, role, kind, bare, submits, href, editable, secret, composer, form, chain }, (k, v) => (less && k === "composer" ? undefined : v)); if (only(was) === only(now)) return; const key = was.editable !== undefined, name = now.label ? JSON.stringify(one(now.label, 60)) : "";
    if (filled && only(was, true) === only(now, true)) throw new Stop(`${filled} Nothing was ${key ? "pressed" : "clicked"} yet: a text stands written on the page now, so Kural looks again at what ${key ? "the key" : name || "this part"} does with it. Go on now, without asking: browser_act with only ${key ? "key" : "click"}, the same one.`);
    throw new Stop(`${after}It is another one now${name && ` (${name})`}, so nothing was ${key ? "pressed" : "clicked"}. Look again.`);
  }
  /** at in a picture -> points of the page. (The panel may have been made wider since the picture.) */
  real(at) { const g = this.seen; if (g && (g.w !== this.size.w || g.h !== this.size.h)) throw new Stop("The page has another size now than in your last picture. Take a new one first, with browser_look."); const z = this.size.w / (g?.px || Math.min(1024, this.size.w)), l = [{ x: at[0] * z, y: at[1] * z }]; if (at.length === 4) l.push({ x: at[2] * z, y: at[3] * z }); for (const p of l) if (p.x < 0 || p.y < 0 || p.x >= this.size.w || p.y >= this.size.h) throw new Stop("That point lies outside the picture."); return l; }
  /** The facts of what really gets a press there: what lies on top. */
  async under(pt, at, n) {
    const top = await this.hit(pt); if (!top) throw new Stop("There is nothing to click at that point.");
    if (at && !(top.backend === at.backend && top.sid === at.sid) && !(top.sid === at.sid && top.frame === at.frame && await this.call(at, "same", { objectId: await this.object(top) }))) throw new Stop(`${n} is covered by ${await this.call(top, "describe").catch(() => "something else")} there. Close or move that first.`); return this.plain(await this.call(top, "press"));
  }
  /** bare: no words, or only a sign like an arrow, next to something that is being written. */
  plain({ beside, ...x }) { return { ...x, ...(beside !== undefined ? { bare: beside && (x.chain || []).every((c) => mute(c.labels)) } : {}) }; }
  /** What has, or will have, the keyboard: also in a frame. */
  async focus(part) { let at = {}; if (part) return this.plain(await this.call(this.part(part), "focus")); for (let i = 0; i < 4; i++) { const id = await this.again(at, async (contextId) => (await this.send("Runtime.evaluate", { expression: "globalThis.__kural.inFrame()", contextId, objectGroup: "kural" }, at.sid)).result.objectId); if (!id) break; const { node } = await this.send("DOM.describeNode", { objectId: id }, at.sid), f = node.frameId, kid = this.kids.get(f); if (!f) break; at = { sid: kid ? kid.sid : at.sid, frame: f }; } return this.plain(await this.eval("focus()", at)); }

  // ---------- doing
  busy() { if (!this.o.busy()) throw new Stop("The user has the page now."); }
  /** A press or key that makes the page ask something is answered only when that is: Kural stops waiting when the question comes. */
  async input(method, params) { const p = this.send(method, params, "", 60000); p.catch(() => {}); let on = true; await Promise.race([p, (async () => { while (on && !this.o.asks()) await sleep(30); })()]).finally(() => (on = false)); }
  async point2(pt, down) { if (!this.shown || this.o.asks()) return; const calm = this.o.calm(); await this.eval(`pointer(${pt.x},${pt.y},${!!down},${calm})`).catch(() => {}); if (!calm && !down) await sleep(210); }
  /** still(): the last look, with the pointer already there. */
  async press(pt, to, still) {
    const size = this.size; await this.point2(pt); this.busy(); if (this.size !== size) throw new Stop("The page got another size just now. Look again."); const s = size.scale / size.zoom, x = pt.x * s, y = pt.y * s, m = (type, x, y, more) => this.input("Input.dispatchMouseEvent", { type, x, y, button: type === "mouseMoved" && !more?.buttons ? "none" : "left", clickCount: type === "mouseMoved" ? 0 : 1, ...more });
    await m("mouseMoved", x, y); if (still) { await sleep(30); await still(); this.busy(); } this.down = () => m("mouseReleased", x, y, { buttons: 0 }); this.o.press(x * size.zoom, y * size.zoom); this.point2(pt, true); await m("mousePressed", x, y, { buttons: 1 }); if (to && !this.o.asks()) { const n = 12, X = to.x * s, Y = to.y * s; for (let i = 1; i <= n; i++) { await m("mouseMoved", x + ((X - x) * i) / n, y + ((Y - y) * i) / n, { buttons: 1 }); await sleep(16); } this.point2(to); this.down = null; await m("mouseReleased", X, Y, { buttons: 0 }); return; } await this.release();
  }
  /** A button of the page never stays pressed: one that moves something as long as it is held would go on. (Not while the page asks something: then right after that.) */
  async release() { if (!this.down || this.o.asks()) return; const up = this.down; this.down = null; await up().catch(() => {}); }
  async key(k) { this.o.typed?.(k.key); for (const e of K.events(k)) { if (this.o.asks()) break; await this.input("Input.dispatchKeyEvent", e); } }
  async fill({ part, value }, was = {}) {
    const at = this.part(part), who = `${part} (${one(at.name || at.role, 60)})`; if (this.shown) await this.point(at).then((p) => this.point2(p)).catch(() => {}); this.busy(); const r = await this.call(at, "put", value, was.kind || ""); if (r.why) throw new Stop(`${who}: ${r.why}.`); if (r.done) return; if (r.click) { const pt = await this.point(at), look = async () => { const x = await this.under(pt, at, part), l = (await this.call(at, "fill")).label; if (was.label !== undefined && l !== was.label) throw new Stop(`${who} has another name now, so it was not changed. Look again.`); return x; }; await look(); await this.press(pt, null, look); return; } if (!(await this.call(at, "still"))) throw new Stop(`${who}: the page gives the keyboard to something else there, so nothing was typed.`);
    let s = value.replace(/\r\n?/g, "\n"); if (r.input) s = s.replace(/\n/g, " "); if (!s) return this.key(K.parse("Backspace")); if (r.rich && s.includes("\n")) { const l = s.split("\n"); for (let i = 0; i < l.length; i++) { if (i) await this.key(K.parse("Shift+Enter")); if (l[i]) await this.send("Input.insertText", { text: l[i] }); } return; } await this.send("Input.insertText", { text: s });      // (in a box for a message Enter alone could send it)
  }
  async file({ part, path: f }) { let at = null; if (this.chooser) at = this.chooser; else { const p = this.part(part), id = await this.call(p, "fileOf", { raw: true }); if (id) at = { sid: p.sid, backend: (await this.send("DOM.describeNode", { objectId: id }, p.sid)).node.backendNodeId }; this.send("Runtime.releaseObjectGroup", { objectGroup: "kural" }, p.sid).catch(() => {}); } if (!at) throw new Stop("There is no field for a file near that part. Click the page's own button for it first, then give the file."); await this.send("DOM.setFileInputFiles", { files: [f], backendNodeId: at.backend }, at.sid); this.chooser = null; }
  /** a: the call. answer(ok): to the page's own question. -> says what was done. */
  async act(a, { answer, file, facts = {} }) {
    await this.release(); let done = []; const act = facts.act || {}; if (a.fill?.length) { for (const [i, f] of a.fill.entries()) { this.busy(); if (this.o.asks()) throw new Stop("The page asked something while it was filled in."); await this.fill(f, facts.fill?.[i]); } done.push(`Filled in ${a.fill.length === 1 ? "1 field" : `${a.fill.length} fields`}.`); } this.busy();
    if (a.click !== undefined) { this.chooser = null; const at = this.part(a.click), pt = await this.point(at); const look = async () => this.same(act, await this.under(pt, at, a.click), done.length ? `${done.join(" ")} The part to click changed. ` : "", done.join(" ")); await look(); await this.press(pt, null, look); done.push("Clicked."); await sleep(60); if (this.chooser) done.push("The page asks for a file: give it with {file: {part, path}}."); }
    else if (a.key !== undefined) { if (a.fill?.length) await sleep(60); this.same(act.focus || {}, await this.focus(), done.length ? `${done.join(" ")} The keyboard is somewhere else. ` : "The keyboard is somewhere else. ", done.join(" ")); await this.key(K.parse(a.key)); done.push(`Pressed ${a.key}.`); }
    else if (a.scroll !== undefined) { if (Number.isInteger(a.scroll)) await this.point(this.part(a.scroll)); else { const [y, of] = await this.eval(`by(${JSON.stringify(a.scroll)})`); done.push(`Scrolled: ${y} of ${of}.`); } await sleep(150); }
    else if (a.answer !== undefined) { answer(a.answer === "ok"); await sleep(30); await this.release(); done.push(`Answered ${a.answer === "ok" ? "OK" : "Cancel"}.`); }
    else if (a.file) { await this.file({ part: a.file.part, path: file || a.file.path }); done.push(`Gave it ${path.basename(a.file.path)}.`); }
    else if (a.at) { const l = this.real(a.at); await this.press(l[0], l[1], async () => { for (const [i, p] of l.entries()) this.same(act.ends?.[i] || {}, await this.under(p), ""); }); done.push(l[1] ? "Dragged." : "Clicked."); }
    return done.join(" ");
  }
  /** Until the page has come to rest: loading, held requests, changes. */
  async settle(max = 1500) {
    await sleep(80); const end = Date.now() + 10000; for (;;) {
      await this.o.held(); if (this.o.asks()) return; if (this.o.loading() && Date.now() < end) { await sleep(60); continue; } let on = true; await Promise.race([this.eval(`quiet(200,${max})`, {}, max + 3000).catch(() => {}), (async () => { while (on && !this.o.asks()) await sleep(50); })()]); on = false; await this.o.held(); if (!this.o.loading() || Date.now() > end) return;      // (another page began to load meanwhile: that one counts)
    }
  }
  async wait(text, ms = 15000) { const end = Date.now() + ms; for (;;) { if (this.o.asks()) return true; this.busy(); if (await this.eval(`has(${JSON.stringify(text)})`, {}, 5000).catch(() => false)) return true; if (Date.now() > end) return false; await sleep(250); } }
  /** A picture of what is on the screen, 1024 wide at most, without the pointer. */
  async taken(o = {}) { let n = 0; const veil = (on) => Promise.all([this.eval(`veil(${on})`, {}, 2000), ...[...this.kids].map(([frame, k]) => this.eval(`veil(${on})`, { sid: k.sid, frame }, 2000))].map((p) => p.catch(() => 0))).then((l) => l.reduce((x, y) => x + y, 0)); if (!this.o.asks()) { n = await veil(true); if (n) await sleep(120); } try { return await this.shot(o); } finally { if (n && !this.o.asks()) await veil(false); } }
  /** On the screen the page is drawn smaller; its picture is taken as it is there. (Page.captureScreenshot in full size draws it big for a moment, and the person sees it jump: only where it would be too small to read.) -> {jpeg, w, h} */
  async shot({ width = 1024, quality = 75 } = {}) {
    const { w, h, scale, zoom: z } = this.size; if (!this.shown || this.o.asks()) return this.jpeg(await this.wc.capturePage(), width, quality);
    try {
      const dpr = await this.eval("hidePointer(true),devicePixelRatio").catch(() => 0); await sleep(40); let im = await this.wc.capturePage(); const s = im.getSize(), f = scale / z, near = (x) => Math.abs(s.width - x * dpr) < 3, all = near(w) && f <= 1 /* the room of the whole page, with the page small in its corner */;
      if (all && f < 1) im = im.crop({ x: 0, y: 0, width: Math.min(s.width, Math.round(s.width * f)), height: Math.min(s.height, Math.round(s.height * f)) });
      if (!(all || near(w * f)) || (width > 480 && im.getSize().width < w * READ)) im = require("electron").nativeImage.createFromBuffer(Buffer.from((await this.send("Page.captureScreenshot", { format: "jpeg", quality: 90, clip: { x: 0, y: 0, width: w, height: h, scale: 1 } })).data, "base64")); return this.jpeg(im, width, quality);
    } finally { this.eval("hidePointer(false)").catch(() => {}); }
  }
  jpeg(im, width, quality) { const s = im.getSize(); if (!s.width) return null; const w = Math.min(width, this.size.w, s.width), h = Math.round((s.height * w) / s.width); return { jpeg: (s.width === w ? im : im.resize({ width: w, height: h, quality: "good" })).toJPEG(quality), w, h }; }
  clear() { this.release(); if (!this.wc.isDestroyed() && this.d.isAttached() && !this.o.asks()) this.eval("noPointer()", {}, 1000).catch(() => {}); }
}
module.exports = { Drive, Stop, word: strong };
