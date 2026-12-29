// Has he begun to write in Kural's page since a moment? A code editor that takes seconds to start then comes without the keyboard: the rest of his sentence would go into a file.
module.exports = (wc) => {
  let wrote = -Infinity, clicked = -Infinity;
  wc.on("before-input-event", (_, i) => { if (i.type === "keyDown" && !i.control && !i.meta && (i.key.length === 1 || i.key === "Backspace" || i.key === "Process")) wrote = performance.now(); });
  wc.on("input-event", (_, i) => { if (i.type === "mouseDown") clicked = performance.now(); });
  /** since: performance.now() of then. A click counts when it went into a box to write in. */
  return async (since) => wrote > since || (clicked > since && (await wc.executeJavaScript('!!document.activeElement?.matches("input,textarea,[contenteditable]")').catch(() => false))) || wrote > since;
};
