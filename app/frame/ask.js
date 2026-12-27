// The questions of VS Code (delete, save, Git, an extension's) are drawn by Kural's page: in the middle of the window, everything
// behind them dimmed. A question is never lost and never answered by itself: when the page isn't there, or doesn't say within two
// seconds that it has it, the workbench hears null and shows VS Code's own box.
const { randomUUID } = require("crypto");
module.exports = ({ emit, up, wait = 2000 }) => {
  const open = new Map(), bells = new Set();
  const end = (id, v) => { const q = open.get(id); if (!q) return false; open.delete(id); clearTimeout(q.t); q.done(v); return true; };
  const drop = (id) => { if (end(id, null)) emit("code.ask.end", { id }); }, dropAll = (wc) => { for (const [id, q] of open) if (q.wc === wc) drop(id); };
  return {
    attach(wc, project) {
      wc.ipc.handle("vscode:kuralAsk", (_, key, ask) => (up() ? new Promise((done) => { const id = randomUUID(); open.set(id, { wc, key, done, t: setTimeout(drop, wait, id) }); emit("code.ask", { id, project, ask }); }) : null));
      wc.ipc.on("vscode:kuralAskEnd", (_, key) => { for (const [id, q] of open) if (q.wc === wc && q.key === key) drop(id); });      // whoever asked doesn't want to know any more
      // the list of the bell, and how dark the page's parts of the window are: what the workbench says last counts
      const bell = (v) => { bells[v ? "add" : "delete"](wc); emit("code.bell", { project, ...(v ? { bell: v } : {}) }); }, dim = (on) => emit("code.dim", { project, on }), over = () => { dropAll(wc); if (bells.has(wc)) bell(null); dim(""); };
      wc.ipc.on("vscode:kuralBell", (_, v) => bell(v)); wc.ipc.on("vscode:kuralDim", (_, on) => dim(on));
      wc.on("did-start-navigation", (e) => e.isMainFrame && !e.isSameDocument && over()); wc.once("destroyed", over);
    },
    has: (id) => { clearTimeout(open.get(id)?.t); },
    answer: ({ id, button, checked, values }) => { end(id, { button, checkboxChecked: checked, values }); },
    link: ({ id, n }) => { const q = open.get(id); if (q) q.wc.send("vscode:kuralAskLink", q.key, n); },
    /** The page is gone or loads again: VS Code asks itself. */
    lost: () => { for (const wc of bells) if (!wc.isDestroyed()) wc.send("vscode:kuralBellDo", "hide"); for (const id of [...open.keys()]) end(id, null); },
  };
};
