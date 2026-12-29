// The editor and the preview are native views ABOVE the page. While a menu, a list, Settings or a box is open the page is lifted
// above them (ui.lift); one place counts, here.
import { watch, watchEffect, onUnmounted, computed, nextTick } from "vue";
import { S, front, floats, project, asked } from "./store.js";

/** A list that isn't S.menu (the @ list of the chat box ...) says so while it is open. */
export function useFloat(open) {
  let on = false;
  const set = (v) => { if (v !== on) { on = v; S.floats += v ? 1 : -1; } };
  watch(open, (v) => set(!!v), { immediate: true });
  onUnmounted(() => set(false));
}
/** Is a native view on screen, under the page? */
export const nativeShown = () => (front.value === "code" && !project.value.none) || (front.value === "chat" && S.right === "preview" && S.pv.shown);
export const floating = () => !!(S.menu || S.fromEditor || S.bell?.project === S.projectId || S.dialog || asked.value || S.quick || floats(S.page) || S.floats > 0 || (S.list && S.narrow));

// Did the press that opens a menu take the keyboard out of the editor? Then the page got it just before that press. Esc gives it back there, as after a menu he opened with keys
const hand = { fresh: false, came: false, esc: false, into: null };
/** The page got the keyboard, or he pressed something. over: something is open already. */
export function pressed(e, over) { if (e.type === "focus") return void (hand.fresh = true); hand.esc = e.key === "Escape"; hand.into = (over && e.type === "pointerdown" && e.target?.closest?.("[data-native]")) || null; if (!over) hand.came = hand.fresh && e.type === "pointerdown" && !!(e.button || e.ctrlKey || e.target?.closest("button")); hand.fresh = false; }      // a press into the chat box opens nothing: there he wants to write

/** What he pressed is answered and gone, and the keyboard was in the code before that press: there it goes. -> did it? */
export async function giveBack() {
  if (!S.app || !hand.came || !nativeShown()) return false; hand.esc = true;
  if (!floating()) { S.floats++; await nextTick(); S.floats--; }      // (a box that closes gives it back by itself)
  return true;
}

/** The chat column is put away: he goes on where he was in the code (a terminal too). Was he in the chat, the keyboard goes into the editor. */
export const intoCode = async () => { if (!(await giveBack())) window.kural?.frame?.call("code.do", { what: "focus" }); };

/** He closed a menu with a click into the code (or the preview): there he goes on, not in the chat box. */
export const intoNative = () => !!hand.into && nativeShown();

export function startLift() {
  if (!S.app) return;
  let was = false;
  watchEffect(() => {
    const on = floating() && nativeShown();
    if (on !== was) { was = on; window.kural.frame.call("ui.lift", { on, back: !on && hand.came && hand.esc, ...(!on && hand.into ? { at: rectOf(hand.into) } : {}) }); }
  });
}
/** `zoom` above the element (the text size, App.vue). Chromium with currentCSSZoom already counts it in the rects; ours doesn't. */
export const zoomOf = (el) => { if ("currentCSSZoom" in el) return 1; let z = 1; for (let n = el; n; n = n.parentElement) z *= +getComputedStyle(n).zoom || 1; return z; };
/** Where an element lies in the window, in the window's pixels: what a native view is placed by. The frame rounds, once it has counted the window's zoom: rounded here too, the view would be a line off. */
export const rectOf = (el) => { const r = el.getBoundingClientRect(), z = zoomOf(el), n = (v) => Math.round(v * z * 100) / 100; return { x: n(r.left), y: n(r.top), w: n(r.width), h: n(r.height) }; };
/** The same as the browser would say it (left, top, right, bottom), not rounded: what the mouse and the window's size are compared with. A bare getBoundingClientRect is wrong for that at every text size but 13. */
export const inWin = (el) => { const r = el.getBoundingClientRect(), z = zoomOf(el); return { left: r.left * z, top: r.top * z, right: r.right * z, bottom: r.bottom * z, width: r.width * z, height: r.height * z }; };
/** Calls f(rect) whenever the element moves or changes its size, also while the window is resized or the text size changes. */
export function follow(el, f) {
  let last = "", frame = 0;
  const tell = () => { if (!el.isConnected) return; const r = rectOf(el), k = JSON.stringify(r); if (k !== last && r.w > 0 && r.h > 0) { last = k; f(r); } };
  const ro = new ResizeObserver(tell); ro.observe(el); ro.observe(document.documentElement);
  // a new zoom can leave every unzoomed size as it was, so no observer fires: look again once it is laid out
  const later = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(() => (frame = requestAnimationFrame(tell))); };
  const unwatch = watch(() => [S.look.size, S.narrow], later);
  addEventListener("resize", tell); tell();
  return () => { unwatch(); cancelAnimationFrame(frame); ro.disconnect(); removeEventListener("resize", tell); };
}
