// Design Mode: what Kural's page may ask of the page in the preview. Kural's page lies above the preview meanwhile (ui.lift) and takes
// every click and key; from here it learns what stands where, tries changes and takes pictures. See design-page.js.
// It works on the app of the project, in the preview and in the AI's page (page/). Never on a website: main.js says which page may be worked on.
const { page, component } = require("./design-page"), WORLD = 4243;
const ASKS = new Set(["at", "step", "info", "inside", "palette", "set", "move", "words", "offset", "write", "clear", "again", "scroll", "show", "to", "live", "where", "drawn"]);
const late = (p, ms, v = null) => { let t; return Promise.race([p, new Promise((r) => (t = setTimeout(() => r(v), ms)))]).finally(() => clearTimeout(t)); };

/** wc(): the page that is shown, if it may be worked on. take(): the person has it from now on, also when Kural works in it. */
module.exports = function design(frame, { wc: now, take, emit, log = () => {}, mac = process.platform === "darwin" }) {
  let wc = null, on = false, turn = 0, ids = [], was = ""; const heard = new WeakSet(), been = new WeakSet();       // been: something he tried may still be on these
  const js = (code, c = wc) => c.executeJavaScriptInIsolatedWorld(WORLD, [{ code }]);
  const ask = (name, args = [], ms = 3000, c = wc) => late(js(`globalThis.__kuralDesign?.(${JSON.stringify(name)},${JSON.stringify(args)})`, c).catch(() => null), ms);
  const begin = () => late(js(`(${page})()`).catch((e) => (log(`design: ${e.message}`), false)), 5000, false);
  const tell = (more) => emit("design.state", { url: wc.getURL(), ...more });
  /** Follows the elements he works on, until the next question or a new page. */
  async function follow() { const n = ++turn; for (;;) { const v = await ask("watch", [ids, was], 6000); if (n !== turn || !on) return; if (v === null) { await new Promise((r) => setTimeout(r, 300)); if (n !== turn || !on) return; continue; } if (v !== was) { was = v; tell({ page: JSON.parse(v) }); } } }
  async function fresh() { if (!on) return; turn++; was = ""; if (!(await begin()) || !on) return; tell({ fresh: true }); follow(); }
  /** The page went to a website, or it isn't the one that is shown any more. */
  const end = () => { on = false; turn++; emit("design.state", { url: wc?.getURL() || "", gone: true }); };
  /** What he tried is taken off this page, and Design ends there: Kural works in it now, or he goes on in another one. It is tried again when he comes back (core/design.js). */
  async function leave(c) { if (!c || !been.has(c)) return; been.delete(c); if (c.isDestroyed()) return; if (c === wc && on) end(); await ask("clear", [], 1000, c); ask("stop", [], 1000, c); }
  function hear(c) { if (heard.has(c)) return; heard.add(c); c.on("did-navigate", () => c === wc && on && now() !== c && end()); c.on("dom-ready", () => c === wc && fresh()); c.on("did-navigate-in-page", (_, u, main) => main && on && c === wc && tell()); c.on("destroyed", () => { if (c === wc) { on = false; turn++; wc = null; } }); }
  const rectOf = () => [...frame.views.keys()].find((v) => v.webContents === wc)?.getBounds();
  return {
    leave,
    async on() { const c = now(); if (!c || c.isDestroyed()) return { ok: false, why: "page", t: "There is no page to work on yet." }; take?.(); if (c !== wc && wc && !wc.isDestroyed()) await leave(wc); wc = c; been.add(c); hear(c); on = true; ids = []; was = ""; if (!(await begin())) { on = false; return { ok: false, why: "page", t: "Kural can’t work on this page." }; } follow(); return { url: wc.getURL() }; },
    /** Ctrl+Shift+D (Cmd on a Mac) while the page has the keyboard. -> it was that */
    key(c, e, i) { if (i.alt || !i.shift || !(mac ? i.meta && !i.control : i.control) || (i.key || "").toLowerCase() !== "d" || c !== now()) return false; e.preventDefault(); if (i.type === "keyDown" && !i.isAutoRepeat) emit("key", { name: "design" }); return true; },
    /** What he tried stays in the page: he may come back to it. */
    off() { on = false; turn++; if (wc) ask("stop"); },
    track(l) { ids = l.map(Number).slice(0, 200); if (on) follow(); },
    async ask({ what, args = [] }) { if (!ASKS.has(what) || !wc || (!on && what !== "clear" && what !== "live")) return { ok: false, why: "off", t: "Design is off." }; return { v: await ask(what, args) }; },
    /** What React, Vue or Svelte say about it. steps: from info(). */
    async component({ steps }) { if (!on) return {}; const v = await late(wc.executeJavaScript(`(${component})(${JSON.stringify(steps.map(Number))})`).catch(() => null), 1000); if (!v || typeof v !== "object") return {}; const s = (x, n) => String(x ?? "").slice(0, n); return { v: { by: s(v.by, 20), stack: (Array.isArray(v.stack) ? v.stack : []).slice(0, 6).map((x) => s(x, 120)), file: s(v.file, 300), line: +v.line || 0 } }; },
    /** A picture of a part of the page, in its own pixels: {x, y, w, h} -> a data address. Kural's frames are not on it: they are not in this page. */
    async shot({ rect: r }) { if (!on) return {}; await ask("drawn"); const v = rectOf(), size = JSON.parse(was || "null") || {}, k = v && size.w ? v.width / size.w : 1, n = Math.round; const img = await late(wc.capturePage({ x: n(r.x * k), y: n(r.y * k), width: Math.max(1, n(r.w * k)), height: Math.max(1, n(r.h * k)) }), 5000); return !img || img.isEmpty() ? {} : { v: img.toDataURL() }; },
  };
};
