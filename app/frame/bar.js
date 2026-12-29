// The bar at the foot of a workbench goes on under the chat, to the end of the window: one row, drawn by two. The workbench lays its items
// out for the whole row and is cut off at its own edge; the page draws the same items at the same places (views/chat/Foot.vue), cut off at
// its left edge. So this tells what the row looks like, as plain data: height, colours, and every item with its pieces of text and icons.
// All of it is read from the workbench as it is drawn, so nothing has to be kept in step with VS Code.

/** Runs in the workbench. Items are told by the distance from the end of the row: it stays the same while he pulls the edge of the chat. */
function inside() {
  const root = document.documentElement, n = (v) => Math.round(v * 100) / 100, clear = (c) => (c === "rgba(0, 0, 0, 0)" || c === "transparent" ? "" : c); let bar = null, row = 0, now = "", told = "", wait = null, due = 0, last = 0, fades = [], peek = null;
  const css = document.createElement("style"); css.textContent = `
    [data-kural-row] .monaco-workbench .part.statusbar{overflow:clip}
    [data-kural-row] .monaco-workbench .part.statusbar>.right-items{margin-right:calc(100vw - var(--kural-row))}
    [data-kural-row] .monaco-workbench .part.statusbar>.items-container>.statusbar-item{max-width:calc(var(--kural-row)*.4)}
    [data-kural-words] .monaco-workbench .part.statusbar>.right-items{margin-right:var(--kural-words)}
    .kural-words{position:absolute;right:4px;top:0;height:100%;padding:0 8px;cursor:pointer;white-space:nowrap}.kural-words:hover{background:var(--vscode-statusBarItem-hoverBackground)}
    .kural-words>span{display:none;position:fixed;right:6px;bottom:28px;padding:4px 8px;border-radius:6px;font-size:12px;line-height:1.45;white-space:pre;color:var(--vscode-editorHoverWidget-foreground);background:var(--vscode-editorHoverWidget-background);border:1px solid var(--vscode-editorHoverWidget-border);box-shadow:0 4px 12px #0004}.kural-words:hover>span:not([hidden]){display:block;animation:kural-late .5s step-end}@keyframes kural-late{from{visibility:hidden}}
    [data-kural-peek] .workbench-hover-container,[data-kural-peek] .workbench-hover,[data-kural-peek] .context-view{opacity:0!important;pointer-events:none!important}`; document.head.append(css);
  // At most zooms the page is a part of a pixel wider than VS Code counts: the bar goes on over that last line
  const edge = document.createElement("div"); edge.setAttribute("aria-hidden", "true"); edge.style.cssText = "position:fixed;width:2px;pointer-events:none"; document.body.append(edge);
  // The limits of the AI, while the chat isn't there to have them: the last thing in this bar
  const own = document.createElement("div"), tip = document.createElement("span"), text = document.createTextNode(""); own.className = "kural-words"; own.setAttribute("role", "button"); own.append(text, tip); let words = "", sized = 0;
  own.addEventListener("pointerleave", () => { tip.hidden = false; }); own.addEventListener("click", () => { tip.hidden = true; const f = wait; wait = null; f?.("words"); });
  const say = () => { root.toggleAttribute("data-kural-words", !!words); if (!words || !bar) return void own.remove(); if (own.parentElement !== bar) bar.append(own); own.style.lineHeight = `${bar.offsetHeight}px`; const w = own.offsetWidth + 4; if (w !== sized) root.style.setProperty("--kural-words", `${(sized = w)}px`); };
  const items = () => [...bar.querySelectorAll(":scope>.items-container>.statusbar-item")], byId = (id) => items().find((e) => e.id === id);
  function item(e, b) {
    const r = e.getBoundingClientRect(); if (!r.width || r.top - b.top > b.height / 2) return null;          // hidden, or no room for it in the row
    const a = e.querySelector(".statusbar-item-label") || e, q = a.getBoundingClientRect(), p = [], walk = document.createTreeWalker(e, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT), range = document.createRange();
    for (let x; (x = walk.nextNode()); ) {
      if (x.nodeType === 1) {
        if (!x.classList.contains("codicon")) continue; const i = getComputedStyle(x, "::before"), c = getComputedStyle(x), t = /^["'](.+)["']$/.exec(i.content)?.[1], s = x.getBoundingClientRect(); if (!t || !s.width) continue;
        const f = i.fontFamily.replace(/["']/g, ""); p.push({ t, x: n(s.left - r.left), y: n(s.top - b.top), w: n(s.width), h: n(s.height), s: parseFloat(i.fontSize), c: c.color, f: f === "codicon" ? f : x.classList.contains("codicon-kural-tab-off") ? "kural-icons" : "", ...(/spin/.test(x.className) ? { spin: true } : {}) });      // the icons of other extensions have fonts the page doesn't know: their place stays empty
      } else if (x.data) { range.selectNodeContents(x); const s = range.getBoundingClientRect(), c = getComputedStyle(x.parentElement); if (s.width) p.push({ t: x.data, x: n(s.left - r.left), y: n(s.top - b.top), w: n(s.width), h: n(s.height), s: parseFloat(c.fontSize), c: c.color }); }
    }
    const w = getComputedStyle(e), l = getComputedStyle(a); return { id: e.id, end: n(b.left + row - r.right), w: n(r.width), bg: clear(w.backgroundColor), t: e.getAttribute("aria-label") || "", on: e.classList.contains("has-command"), a: [n(q.left - r.left), n(q.width)], font: l.fontFamily, p };
  }
  // before its theme is read VS Code wears a bare "vs-dark": its bar is bright blue then, and that is nothing to tell the page (a theme's class ends with its file)
  const worn = () => /-(json|jsonc|tmtheme)(\s|$)/i.test(bar.closest(".monaco-workbench")?.className || "");
  function see() {
    due = 0; last = performance.now(); if (!bar?.isConnected || !worn()) return; say(); const c = getComputedStyle(bar), b = bar.getBoundingClientRect();
    const v = { h: n(b.height), bg: bar.style.backgroundColor || c.backgroundColor /* where it fades to, not a colour on the way */, fg: c.color, line: bar.classList.contains("status-border-top") ? getComputedStyle(bar, "::after").backgroundColor : "", hov: getComputedStyle(bar.closest(".monaco-workbench")).getPropertyValue("--vscode-statusBarItem-hoverBackground").trim(), row, items: row && b.height ? items().map((e) => item(e, b)).filter(Boolean) : [] };
    Object.assign(edge.style, { left: `${b.right}px`, top: `${b.top}px`, height: `${b.height}px`, background: v.bg, boxShadow: v.line ? `inset 0 1px ${v.line}` : "none" });
    now = JSON.stringify(v); if (now !== told && wait) { const f = wait; wait = null; told = now; f(now); }
  }
  /** At most ten times a second, however fast the cursor moves; the last state is always told. */
  const soon = () => { due ||= setTimeout(see, Math.max(0, last + 100 - performance.now())); };
  const later = () => { soon(); fades.forEach(clearTimeout); fades = [300, 1200].map((ms) => setTimeout(soon, ms)); };       // a new theme comes in steps: classes, then colours, and they fade in
  (function start() {
    const w = document.querySelector(".monaco-workbench"); bar = document.querySelector(".part.statusbar"); if (!bar || !w) return void setTimeout(start, 100);
    const look = new MutationObserver(later), own = new MutationObserver(soon), t = document.querySelector("style.contributedColorTheme");
    for (const e of [bar, w]) look.observe(e, { attributes: true, attributeFilter: ["class", "style"] }); if (t) look.observe(t, { childList: true, characterData: true, subtree: true });
    for (const e of bar.querySelectorAll(":scope>.items-container")) own.observe(e, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ["class", "style", "aria-label"] });
    new ResizeObserver(soon).observe(bar); document.fonts?.addEventListener("loadingdone", soon); later();
  })();
  const opened = (id) => { root.setAttribute("data-kural-peek", ""); const e = byId(id), r = e?.getBoundingClientRect(); e?.dispatchEvent(new MouseEvent("contextmenu", { bubbles: true, cancelable: true, view: window, button: 2, clientX: Math.max(0, Math.min(innerWidth - 4, r.left)), clientY: r.top })); return [...document.querySelectorAll(".context-view .monaco-menu .action-item")].filter((x) => x.querySelector(".action-label:not(.separator)")); };
  const closed = () => { document.body.dispatchEvent(new MouseEvent("mousedown", { bubbles: true, view: window })); setTimeout(() => peek || root.removeAttribute("data-kural-peek"), 200); };
  window.__kuralBar = {
    next: () => new Promise((done) => { wait = done; if (now && now !== told) { wait = null; told = now; done(now); } }),
    /** px: how long the whole row is, 0: the bar ends with the workbench, as VS Code has it. */
    row(px) { if (px === row) return; row = px; root.toggleAttribute("data-kural-row", !!px); root.style.setProperty("--kural-row", `${px}px`); soon(); },
    words(t, more) { words = text.data = t; tip.textContent = more; say(); },
    click(id) { (byId(id)?.querySelector(".statusbar-item-label") || byId(id))?.click(); },
    /** What a right click offers: VS Code's menu is opened unseen and read, the page shows it where the mouse is. pick: the n-th of it. -> [{t, on?}] */
    async menu(id) { const l = opened(id), out = l.map((x) => ({ t: x.querySelector(".action-label").textContent.trim(), ...(x.querySelector(".checked") || x.matches(".checked") ? { on: true } : {}) })); if (l.length) closed(); return out; },
    async pick(id, n) { const x = opened(id)[n]; await new Promise((r) => setTimeout(r, 200)); /* a menu takes no click in its first moment */ x?.dispatchEvent(new MouseEvent("mouseup", { bubbles: true, cancelable: true, view: window })); closed(); },
    /** What VS Code would say about it. Only its own box knows that, so it opens it unseen and reads it. -> text */
    tip: (id) => new Promise((done) => {
      peek?.(""); const e = byId(id); if (!e) return done(""); const end = (t) => { peek = null; clearTimeout(no); seen.disconnect(); e.dispatchEvent(new MouseEvent("mouseleave", { view: window })); setTimeout(() => peek || root.removeAttribute("data-kural-peek"), 200); done(t); };
      const seen = new MutationObserver(() => { const t = document.querySelector(".workbench-hover")?.innerText.replace(/[\ue000-\uf8ff]/g, "").replace(/[\s|]+$/gm, "").trim(); /* without icons and what stood between them */ if (t && !/^Loading/.test(t)) end(t); }), no = setTimeout(end, 2500, "");
      peek = end; root.setAttribute("data-kural-peek", ""); seen.observe(document.body, { childList: true, subtree: true, characterData: true }); e.dispatchEvent(new MouseEvent("mouseover", { bubbles: true, view: window }));
    }),
  };
}

/** tell(look) at once and at every change, as long as the page of this workbench lives. pressed(): he clicked the words. -> { row(px), words(text, tip), do(what, id, n) } */
module.exports = (wc, tell, pressed) => {
  let turn = 0, row = 0, said = ["", ""]; const run = async (js) => { if (!wc.isDestroyed()) return wc.executeJavaScript(js, true); }, set = () => run(`window.__kuralBar?.row(${row})`).catch(() => {}), put = () => run(`window.__kuralBar?.words(${said.map((t) => JSON.stringify(t))})`).catch(() => {});
  wc.on("dom-ready", async () => {
    const mine = ++turn; try { await run(`(${inside})()`); set(); if (said[0]) put(); while (mine === turn && !wc.isDestroyed()) { const s = await run("window.__kuralBar.next()"); if (mine === turn && s === "words") pressed(); else if (mine === turn && typeof s === "string") tell(JSON.parse(s)); } } catch { /* it loads again, or is gone */ }
  });
  return { row(px) { px = Math.max(0, Math.round(px * 100) / 100); if (px === row) return; row = px; set(); }, words(...now) { if (now.join("\n") === said.join("\n")) return; said = now; put(); }, do: (what, id, n) => run(`window.__kuralBar?.${what}(${JSON.stringify(id)}${n === undefined ? "" : `,${+n}`})`) };
};
