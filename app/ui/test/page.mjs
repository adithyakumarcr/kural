// The real components of the page without a browser: vite compiles them, a document of a few lines holds what they draw. For tests that
// count what is drawn, and how often. Nothing here has a size: scrolling is tried in a running copy.
import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { fileURLToPath, pathToFileURL } from "node:url";
const noop = () => {}, SRC = fileURLToPath(new URL("../src/", import.meta.url));

class El {
  constructor(tag) { Object.assign(this, { __v_skip: true /* no proxy of it, as with a real element */, tag, kids: [], parentNode: null, attrs: {}, dataset: {}, on: {}, style: { setProperty: noop, removeProperty: noop }, offsetTop: 0, offsetHeight: 0, offsetWidth: 900, clientHeight: 0, scrollHeight: 0, scrollTop: 0 }); }
  get children() { return this.kids.filter((x) => x.tag !== "#"); } get firstElementChild() { return this.children[0]; } get childNodes() { return this.kids; } get firstChild() { return this.kids[0] || null; } get isConnected() { return true; }
  get nextSibling() { const l = this.parentNode?.kids || []; return l[l.indexOf(this) + 1] || null; }
  /* what Vue writes as one piece of HTML: one empty node here */ get content() { return Object.assign(new El("#"), { text: "" }); } get lastChild() { return this.kids.at(-1) || null; } get previousSibling() { const l = this.parentNode?.kids || []; return l[l.indexOf(this) - 1] || null; }
  insertBefore(n, at) { n.remove(); const i = at ? this.kids.indexOf(at) : -1; this.kids.splice(i < 0 ? this.kids.length : i, 0, n); n.parentNode = this; } appendChild(n) { this.insertBefore(n); } removeChild(n) { this.kids.splice(this.kids.indexOf(n), 1); n.parentNode = null; } remove() { this.parentNode?.removeChild(this); }
  setAttribute(k, v) { this.attrs[k] = String(v); if (k.startsWith("data-")) this.dataset[k.slice(5)] = String(v); } removeAttribute(k) { delete this.attrs[k]; } getAttribute(k) { return this.attrs[k] ?? null; } hasAttribute(k) { return k in this.attrs; }
  addEventListener(n, f) { (this.on[n] ||= []).push(f); } removeEventListener(n, f) { this.on[n] = (this.on[n] || []).filter((x) => x !== f); }
  click() { for (const f of this.on.click || []) f({ target: this, currentTarget: this, type: "click", detail: 1, timeStamp: Date.now(), _vts: Infinity /* Vue skips a click of the millisecond in which it drew */, preventDefault: noop, stopPropagation: noop }); }
  get textContent() { return this.text ?? this.kids.map((x) => x.textContent).join(""); } set textContent(t) { this.kids = t === "" ? [] : [Object.assign(new El("#"), { text: String(t), parentNode: this })]; } set nodeValue(t) { this.text = t; }
  get className() { return this.attrs.class || ""; } set className(v) { this.attrs.class = v; } cloneNode() { throw new Error("not here"); }
  /** All inside with this class (".x") or tag. */
  all(q) { const own = (x) => (q[0] === "." ? x.className.split(" ").includes(q.slice(1)) : x.tag === q); return this.children.flatMap((x) => [...(own(x) ? [x] : []), ...x.all(q)]); }
  matches(q) { return q === this.tag; } querySelector() { return null; } querySelectorAll() { return []; } getBoundingClientRect() { return { top: 0, left: 0, width: 0, height: 0, bottom: 0, right: 0 }; } focus() { document.activeElement = this; } select() {} scrollTo({ top }) { this.scrollTop = top; } contains(n) { while (n && n !== this) n = n.parentNode; return !!n; } get parentElement() { return this.parentNode; } getRootNode() { return document; }
  closest(q) { let e = this; while (e && !(q[0] === "." ? e.className.split(" ").includes(q.slice(1)) : e.tag === q)) e = e.parentNode; return e; }
  /** An event of his at this element, up to the top. */
  fire(type, o = {}) { for (let e = this; e; e = e.parentNode) for (const f of e.on[type] || []) f({ target: this, currentTarget: e, type, _vts: Infinity, preventDefault: noop, stopPropagation: noop, ...o }); }
}
/** What the page listens to at the window, and who wants to know sizes. */
export const heard = {}, sizes = new Set();
globalThis.innerHeight ??= 900; globalThis.window = { location: { search: "" }, addEventListener: noop }; Object.assign(globalThis, { addEventListener: (n, f) => (heard[n] ||= []).push(f), removeEventListener: noop, matchMedia: () => ({ matches: false, addEventListener: noop }), requestAnimationFrame: (f) => setTimeout(f, 0), cancelAnimationFrame: clearTimeout, ResizeObserver: class { constructor(f) { this.f = f; } observe() { sizes.add(this.f); } unobserve() {} disconnect() { sizes.delete(this.f); } }, getComputedStyle: () => ({ overflowY: "auto" }), NodeFilter: { SHOW_TEXT: 4 }, Element: El, SVGElement: class {}, HTMLElement: El, Document: class {}, ShadowRoot: class {}, getSelection: () => ({ isCollapsed: true }) });
globalThis.document = { createElement: (t) => new El(t), createElementNS: (_, t) => new El(t), createTextNode: (t) => Object.assign(new El("#"), { text: t }), createRange: () => ({ setStart(n, i) { this.startContainer = n; this.startOffset = i; }, setEnd: noop, getBoundingClientRect() { return { top: this.startContainer.parentNode.offsetTop }; } }), createTreeWalker: (root) => { const l = [], go = (e) => { for (const x of e.kids) x.tag === "#" ? l.push({ data: x.text, parentNode: x.parentNode, of: x }) : go(x); }; go(root); let i = -1; return { nextNode: () => ++i < l.length, get currentNode() { return l[i]; } }; }, createComment: () => Object.assign(new El("#"), { text: "" }), querySelector: () => null, querySelectorAll: () => [], addEventListener: noop, documentElement: Object.assign(new El("html"), { classList: { toggle: noop } }), body: new El("body"), visibilityState: "visible", activeElement: null };

/** page("views/chat/Items.vue", ...): {Items, ..., S, V, link, h, reactive, nextTick, draw}. */
export async function page(...files) {
  const { build } = await import("vite"), vue = (await import("@vitejs/plugin-vue")).default, name = (f) => path.basename(f, ".vue"), entry = "\0entry";
  const code = [...files.map((f) => `export { default as ${name(f)} } from ${JSON.stringify(SRC + f)};`), `export * as store from ${JSON.stringify(SRC + "core/store.js")}; export * as actions from ${JSON.stringify(SRC + "core/actions.js")}; export * as changes from ${JSON.stringify(SRC + "views/changes/state.js")}; export * as native from ${JSON.stringify(SRC + "core/native.js")}; export * as move from ${JSON.stringify(SRC + "core/move.js")}; export * from "vue";`].join("\n");
  const r = await build({ configFile: false, root: path.dirname(SRC), logLevel: "error", plugins: [vue(), { name: "entry", resolveId: (id) => (id === "entry" ? entry : null), load: (id) => (id === entry ? code : null) }], define: { "process.env.NODE_ENV": '"production"' }, build: { write: false, minify: false, target: "es2022", cssCodeSplit: false, assetsInlineLimit: 0, rollupOptions: { input: "entry", preserveEntrySignatures: "strict", output: { format: "es", inlineDynamicImports: true } } } });
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kural-page-")), "page.mjs"); fs.writeFileSync(file, [r].flat()[0].output.find((x) => x.type === "chunk").code);
  const m = await import(pathToFileURL(file)); fs.rmSync(path.dirname(file), { recursive: true });
  /** Draws one component. n: how often each kind of component was drawn again. */
  const draw = (C, props, n = {}) => { const el = new El("div"), app = m.createApp({ render: () => m.h(C, props) }); app.mixin({ updated() { const k = this.$options.__name || "?"; n[k] = (n[k] || 0) + 1; } }); app.config.warnHandler = noop; app.mount(el); return { el, n, end: () => app.unmount() }; };
  return { ...m, S: m.store.S, V: m.changes.V, D: m.changes.D, draw };
}
