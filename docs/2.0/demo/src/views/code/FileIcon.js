// File icons as in VS Code: the Seti font with its own colours for dark and light.
import { h } from "vue";
import { S, base } from "../../core/store.js";
import { mode } from "../../core/actions.js";
import { DEFS, EXT, NAME, FILE } from "./seti.js";
export const iconOf = (p) => { const n = base(p || "").toLowerCase(); if (NAME[n] !== undefined) return DEFS[NAME[n]]; const a = n.split("."); for (let i = 1; i < a.length; i++) { const e = a.slice(i).join("."); if (EXT[e] !== undefined) return DEFS[EXT[e]]; } return DEFS[FILE]; };
export default Object.assign((p, { attrs }) => { S.look.mode; const d = iconOf(p.p), s = p.s || 16; return h("i", { ...attrs, class: ["ci seti", attrs.class], style: { color: d[mode() === "light" ? 2 : 1], fontSize: s * 1.5 + "px", width: s + "px", height: s + "px" }, "aria-hidden": "true" }, String.fromCodePoint(d[0])); }, { displayName: "FileIcon", props: ["p", "s"], inheritAttrs: false });
