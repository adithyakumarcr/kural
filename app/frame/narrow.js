// The chat may be pulled over nearly all of Code. VS Code then makes its side bar as small as it can, and leaves it so when there is room
// again. Here it gets the width back that it had, unless he changed it himself meanwhile. And its parts stay
// where they are: what gets the keyboard would be scrolled into sight, and the icons at the left out of it.
// And when he asks for something that has no room to be seen (a box, a file, another view), this says so: the page makes room.
function inside(key) {
  const css = document.createElement("style"); css.textContent = `.monaco-grid-branch-node>.monaco-split-view2>.monaco-scrollable-element>.scrollbar.horizontal:not(.part *){display:none}
    .monaco-grid-branch-node>.monaco-split-view2>.monaco-scrollable-element:not(.part *),.monaco-grid-branch-node>.monaco-split-view2>.monaco-scrollable-element>.split-view-container:not(.part *){overflow:clip!important}`; document.head.append(css);
  let had = 0, side = 0, asks = null, wide = innerWidth, late = 0, own = false; const EDITOR = 220;      // the least VS Code leaves its editor
  const keep = (w) => { had = w; try { if (w) localStorage.setItem(key, w); else localStorage.removeItem(key); } catch { /* then it lasts until the window closes */ } }; try { had = +localStorage.getItem(key) || 0; } catch { /* as above */ }      // VS Code starts again with the small one
  const back = () => {
    const bar = document.querySelector(".part.sidebar"), editor = document.querySelector(".part.editor"), sash = document.querySelector(".primary-sidebar-sash:not(.disabled)"), more = had - (bar?.offsetWidth || had);
    if (!had || more <= 0 || !sash || !editor || editor.offsetWidth - more < EDITOR) return; const r = sash.getBoundingClientRect(), b = bar.getBoundingClientRect(), x = r.left + r.width / 2, y = r.top + r.height / 2, to = Math.abs(b.right - x) < Math.abs(b.left - x) ? x + more : x - more;
    keep(0); own = true; for (const [type, at] of [["mousedown", x], ["mousemove", to], ["mouseup", to]]) sash.dispatchEvent(new MouseEvent(type, { bubbles: true, view: window, clientX: at, clientY: y, buttons: type === "mouseup" ? 0 : 1 })); own = false;      // as if he pulled its edge
  };
  addEventListener("mousedown", (e) => { if (!own && e.target.closest?.(".primary-sidebar-sash")) keep(0); }, true);
  addEventListener("resize", () => { clearTimeout(late); late = setTimeout(back, 120); });
  (function start() {
    const bar = document.querySelector(".part.sidebar"); if (!bar) return void setTimeout(start, 200);
    new ResizeObserver(() => { const w = bar.offsetWidth; if (w && side && w < side && innerWidth < wide) { if (!had) keep(side); } if (w) side = w; wide = innerWidth; }).observe(bar); addEventListener("resize", () => setTimeout(() => { wide = innerWidth; })); setTimeout(back, 500);
  })();
  const ask = () => { if (innerWidth < 480 && asks) { asks(true); asks = null; } }, shows = () => [".part.editor .editor-group-container.active .tab.active", ".part.sidebar .composite.title h2"].map((s) => document.querySelector(s)?.getAttribute("aria-label") || document.querySelector(s)?.textContent).join("\n"), at = () => document.activeElement?.closest(".part")?.id;
  // what a click or a key changed: another file, another view, with a key also the place of the keyboard
  const later = (e) => { if (innerWidth >= 480 || own) return; const was = shows(), from = at(), typed = e.type === "keydown"; if (typed && !(e.ctrlKey || e.metaKey || e.key === "Enter" || /^F\d/.test(e.key))) return; setTimeout(() => { if (shows() !== was || (typed && at() && at() !== from)) ask(); }, 350); };
  addEventListener("pointerdown", later, true); addEventListener("keydown", later, true); addEventListener("click", (e) => { if (e.target.closest?.(".part.activitybar .action-item")) ask(); }, true);
  (function box() {
    const w = document.querySelector(".monaco-workbench"); if (!w) return void setTimeout(box, 200); let q = null; const open = () => { if (q.style.display !== "none") ask(); }, look = new MutationObserver(open);
    const find = () => { const x = w.querySelector(".quick-input-widget"); if (x && x !== q) { q = x; look.disconnect(); look.observe(q, { attributes: true, attributeFilter: ["style"] }); open(); } }; new MutationObserver(find).observe(w, { childList: true }); find();
  })();
  window.__kuralNarrow = () => new Promise((done) => { asks = done; });
}
/** id: whose side bar it is. asked(): something needs room. */
module.exports = (wc, id, asked) => {
  let turn = 0; wc.on("dom-ready", async () => { const mine = ++turn; try { await wc.executeJavaScript(`(${inside})(${JSON.stringify(`kural.side.${id}`)})`, true); while (mine === turn && !wc.isDestroyed()) if ((await wc.executeJavaScript("window.__kuralNarrow()", true)) && mine === turn) asked(); } catch { /* it loads again, or is gone */ } });
};
