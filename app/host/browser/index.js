// The line to the pages of the AIs in the frame (frame/page/index.js), and who they belong to. One page for a chat, one for an agent; what a chat does with it is in ./in-chat.js.
// Without a frame (tests, dev.js) `on` is false, and no chat has the tools of ./tools.js.
//   options.browser: {idle: ms after the last answer until a page nobody sees closes, start: ms the project's app may take}
class Fault extends Error { constructor(t, stop) { super(t); this.stop = !!stop; } }      // stop: said by the page itself, in words for the AI

module.exports = (ctx) => {
  const chats = new Map(), waits = new Map(), opt = { idle: 600000, start: 60000, ...ctx.options.browser }; let port = null, n = 0;
  function heard(m) {
    if (!m || typeof m !== "object") return; if (m.ev) { if (m.ev !== "ready") chats.get(m.page)?.heard(m); return; }
    const w = waits.get(m.id); if (!w) return; waits.delete(m.id); m.err ? w.no(new Fault(m.err, m.stop)) : w.ok(m.r);
  }
  /** A project that was closed, or is gone: its pages, too. */
  ctx.on("state", (k) => { if (k === "projects") for (const b of [...chats.values()]) { const p = b.k.c && ctx.S.projects.find((x) => x.id === b.k.c.project); if (!p || p.closed) b.close(); } });
  return {
    opt, get on() { return !!port; },
    line(p) { port = p; p.on("message", (e) => heard(e?.data ?? e)); p.on("close", () => { if (port !== p) return; port = null; for (const w of [...waits.values()]) w.no(new Fault("The browser is gone.", true)); waits.clear(); }); p.start?.(); },
    join(b) { chats.set(b.k.id, b); }, leave(b) { if (chats.get(b.k.id) === b) chats.delete(b.k.id); }, get all() { return [...chats.values()]; },
    /** signal: nobody waits for the answer any more (the frame hears "rest" for that). */
    call(page, call, a = {}, signal) {
      return new Promise((ok, bad) => {
        if (!port) return bad(new Fault("There is no browser here now.", true)); if (signal?.aborted) return bad(new Fault("Stopped.", true)); const id = ++n, end = (f) => (v) => { waits.delete(id); signal?.removeEventListener("abort", off); f(v); }, off = () => end(bad)(new Fault("Stopped.", true));
        waits.set(id, { ok: end(ok), no: end(bad) }); signal?.addEventListener("abort", off); port.postMessage({ id, call, page, a });
      });
    },
    handlers: { "chat.page": ({ id }) => { chats.get(id)?.goOn(); return {}; } },
  };
};
