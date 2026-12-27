// The focus never falls on nothing. Owner: settings
import { nextTick, watch } from "vue"; import { S } from "../../core/store.js";
const first = (n) => [...n.querySelectorAll("button:not(:disabled),input,textarea")].find((x) => x.checkVisibility()), lost = () => document.activeElement === document.body && !S.dialog;
// @click.capture on a page (before the click does anything): what he clicked is gone (a form closed, a button became a text). The nearest thing that is still there gets the focus
export function keep(e) {
  const b = e.target.closest?.("button,input"); if (!b) return; const near = [".mroot", ".set", ".unf", "section", ".page"].map((s) => b.closest(s)), page = near[4];
  setTimeout(() => { if (!lost()) return; for (const n of near) if (n?.isConnected && !n.contains(page) && first(n)) return first(n).focus({ preventScroll: true }); page?.isConnected && page.focus({ preventScroll: true }); }, 0);
}
// the same when something ends by itself, for example a sign in
export const hold = (src) => watch(src, () => { const near = document.activeElement?.closest?.(".set"); nextTick(() => lost() && near?.isConnected && first(near)?.focus({ preventScroll: true })); });
// a page that opens takes the focus when nobody has it
export const land = (el) => nextTick(() => lost() && el.value?.focus({ preventScroll: true }));
