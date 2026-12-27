// Ctrl+K, Tab and others ask the host with a number, answered by "answer". Ask in Search hears "found" meanwhile.
const ASK_MS = 130000;

module.exports = (send) => {
  const waiting = new Map(), hears = new Map(); let n = 0;
  const settle = (a, v) => { const f = waiting.get(a); hears.delete(a); if (f) { waiting.delete(a); f(v); } };
  return {
    messages: { answer: (m) => settle(m.a, m), found: (m) => hears.get(m.a)?.(m) },
    /** -> {ok, v, t}, or null when the token cancelled it. */
    ask(name, args, token, ms = ASK_MS, more) {
      if (token?.isCancellationRequested) return Promise.resolve(null);
      const a = ++n;
      return new Promise((done) => {
        let sub = null; const t = setTimeout(() => { if (name === "ui") send("ui.end", { a }); settle(a, { ok: false, t: "Kural didn’t answer." }); }, ms);      // (the page's question goes: VS Code asks it now)
        waiting.set(a, (v) => { clearTimeout(t); sub?.dispose(); done(v); });
        if (more) hears.set(a, more);
        if (!send(name, { ...args, a })) return settle(a, { ok: false, t: "Kural isn’t connected." });
        sub = token?.onCancellationRequested(() => { send(name === "ui" ? "ui.end" : "ai.stop", { a }); settle(a, null); });
      });
    },
    /** The host is gone: nothing will answer. */
    lost() { for (const a of [...waiting.keys()]) settle(a, { ok: false, t: "Kural isn’t connected." }); },
  };
};
