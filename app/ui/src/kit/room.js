// How much room a menu has over and under the thing it belongs to: in the window, and in whatever cuts off what hangs out of it.
import { zoomOf } from "../core/native.js";
/** -> {over, under} in pixels, with a little air at the edge. */
export function room(e) {
  let top = 0, end = innerHeight / zoomOf(e); const r = e.getBoundingClientRect();
  for (let x = e.parentElement; x; x = x.parentElement) if (getComputedStyle(x).overflowY !== "visible") { const q = x.getBoundingClientRect(); top = Math.max(top, q.top); end = Math.min(end, q.bottom); }
  return { over: r.top - top - 8, under: end - r.bottom - 8 };
}
/** A list at the box he writes in (@, /): the side it should stand on, else the one with more room, and how high it may be there. -> {below, max: css} */
export function side(box, below, most) {
  const e = box.closest(".bx,.ed") || box, { over, under } = room(e), low = below ? under >= Math.min(200, over) : under > 200 && over < 200; return { below: low, max: Math.max(120, Math.min(most, low ? under : over)) + "px" };
}
