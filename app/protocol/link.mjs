// Calls and events over anything that can send objects both ways: a MessagePort, a process, a socket, a pair in one page.
// wire: {send(object), on(fn)}. A call {c, name, args} is answered by {r, v}. An event is {ev, args}. ONLY THE LEAD CHANGES THIS FILE.
import { check } from "./messages.mjs";

/** The side that answers. handlers: name -> async (args, from) => {...}. Returns {emit(name, args)}. */
export function serve(wire, { actions, events, handlers, log = () => {} }) {
  wire.on(async (m) => {
    if (!m || typeof m.c !== "number") return; const bad = check(actions, m.name, m.args || {}); let v;
    if (bad) { log(`refused: ${bad}`); v = { ok: false, why: "message", t: bad }; }
    else if (!handlers[m.name]) v = { ok: false, why: "later", t: "This comes later." };
    else try { v = { ok: true, ...(await handlers[m.name](m.args || {})) }; } catch (e) { log(`${m.name}: ${e.stack || e}`); v = { ok: false, why: e.why || "error", t: e.why ? e.message : "That didn’t work." , ...(e.more || {}) }; }
    wire.send({ r: m.c, v });
  });
  return { emit(name, args = {}) { const bad = check(events, name, args); if (bad) throw new Error(bad); wire.send({ ev: name, args }); } };
}
/** An answer that is no error of the program: no("ask", "Somebody changed this file.", {path}). */
export const no = (why, t, more) => Object.assign(new Error(t), { why, more });

/** The side that asks. onEvent(name, args). Returns call(name, args) -> {ok, ...}. Never throws, a dead link answers {ok: false, why: "gone", down: true}. */
export function ask(wire, { onEvent = () => {}, timeout = 0 } = {}) {
  let n = 0, gone = false; const open = new Map();
  wire.on((m) => { if (!m) return; if (typeof m.r === "number") { const f = open.get(m.r); open.delete(m.r); f?.(m.v); } else if (m.ev) onEvent(m.ev, m.args || {}); });
  const call = (name, args = {}) => new Promise((done) => {
    if (gone) return done({ ok: false, why: "gone", down: true, t: "Kural is starting again." }); const c = ++n; let t = 0; open.set(c, (v) => { clearTimeout(t); done(v); });
    if (timeout) t = setTimeout(() => { open.delete(c); done({ ok: false, why: "slow", t: "Kural didn’t answer." }); }, timeout); wire.send({ c, name, args });
  });
  call.close = () => { gone = true; for (const f of open.values()) f({ ok: false, why: "gone", down: true, t: "Kural is starting again." }); open.clear(); };
  return call;
}

/** Two ends in one process, for tests and the stand-in. Objects are copied, as over a real link. */
export function pair() {
  const mk = () => ({ l: [], send: null, on(f) { this.l.push(f); } }), a = mk(), b = mk(), to = (x) => (m) => { const s = structuredClone(m); queueMicrotask(() => x.l.forEach((f) => f(s))); };
  a.send = to(b); b.send = to(a); return [a, b];
}
/** A MessagePort of the browser or of Electron as a wire. */
export function portWire(port) {
  const l = []; const got = (e) => l.forEach((f) => f(e.data)); if (port.addEventListener) port.addEventListener("message", got); else port.on("message", got); port.start?.();
  return { send: (m) => port.postMessage(m), on: (f) => l.push(f) };
}
