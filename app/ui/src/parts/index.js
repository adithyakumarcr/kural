// Small shared parts. Import them from here: import { Ic, Mark, Wave, Strokes, Acc, Sw, Seg, Kbd, Dot, Txt } from "../parts/index.js"
import { h, computed } from "vue";
import { CI, MARK } from "./icons.js"; import { plainly } from "../core/words.js";
const P = (name, props, render) => Object.assign((p, c) => render(p, c), { displayName: name, props });
export const Ic = P("Ic", ["n", "s"], (p, { attrs }) => h("i", { ...attrs, class: ["ci", attrs.class], style: [p.s ? { fontSize: p.s + "px" } : null, attrs.style], "aria-hidden": "true" }, String.fromCodePoint(CI[p.n] || CI.file)));
export const Mark = P("Mark", ["size", "a", "b"], (p) => h("svg", { width: p.size || 18, height: p.size || 18, viewBox: `0 0 ${MARK.box} ${MARK.box}`, style: { flex: "none" } }, ((p.size || 18) <= 20 ? MARK.small : MARK.p).map(([d, k]) => h("path", { d, fill: (k ? p.b : p.a) || p.a || "currentColor" }))));
const H = [8, 14, 22, 11, 27, 18, 30, 13, 24, 9, 19, 28, 12, 21, 15, 7, 17, 25, 10, 20];
export const Wave = P("Wave", ["who", "n", "h"], (p) => h("span", { class: ["wave", p.who || "idle"], style: { height: (p.h || 32) + "px" } }, Array.from({ length: p.n || 16 }, (_, i) => h("i", { style: { height: (p.who === "idle" || !p.who ? 5 : H[i % 20] * ((p.h || 32) / 32)) + "px", animationDelay: -((i * 137) % 900) + "ms" } }))));
// agents are slashes: list = [[color 1..4, "run"|"done"|"wait"|"ask"], ...]
export const Strokes = P("Strokes", ["list", "h"], (p) => { const H2 = p.h || 34; return h("span", { style: { display: "inline-flex", gap: H2 / 7 + "px", alignItems: "center" } }, p.list.map(([c, s]) => h("i", { style: { width: H2 / 5.5 + "px", height: H2 + "px", transform: "skewX(-20deg)", borderRadius: "1px", background: s === "wait" ? "var(--surface-4)" : `var(--agent-${c})`, opacity: s === "run" ? 0.75 : 1 } }))); });
export const Acc = P("Acc", ["name", "a"], (p) => h("span", { class: "acc-" + (p.a || "edit")[0] }, [h(Ic, { n: { edit: "edit", context: "eye", ask: "lock" }[p.a || "edit"], s: 13, class: p.a === "ask" ? "warn" : "" }), p.name]));
export const Dot = P("Dot", ["c"], (p) => h("span", { class: "dot", style: { "--c": p.c ? `var(--agent-${p.c})` : "var(--text-faint)" } }));
export const Kbd = P("Kbd", ["k"], (p) => h("span", { class: "kbd" }, p.k));
// <Sw v-model="x" label="what it does" />
export const Sw = Object.assign((p, { emit, attrs }) => h("button", { ...attrs, class: ["sw", p.modelValue && "on"], role: "switch", "aria-checked": !!p.modelValue, "aria-label": p.label, onClick: () => emit("update:modelValue", !p.modelValue) }), { props: ["modelValue", "label"], emits: ["update:modelValue"] });
// <Seg v-model="x" :o="[['dark','Dark'],['light','Light','iconName']]" />
export const Seg = Object.assign((p, { emit }) => h("span", { class: "seg", role: "group" }, p.o.map(([v, t, i]) => h("button", { type: "button", class: p.modelValue === v ? "on" : "", "aria-pressed": p.modelValue === v, onClick: () => emit("update:modelValue", v) }, [i ? h(Ic, { n: i, s: 14 }) : null, t]))), { props: ["modelValue", "o"], emits: ["update:modelValue"] });
// plain text with `code` parts, safe
export const Txt = P("Txt", ["t"], (p) => h("span", plainly(p.t).split(/`([^`]+)`/).map((x, i) => (i % 2 ? h("span", { class: "mono" }, x) : x))));
