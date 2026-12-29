// How much room a menu has over and under the thing it belongs to: in the window, and in whatever cuts off what hangs out of it.
import { zoomOf } from "../core/native.js";
/** -> {over, under} in pixels, with a little air at the edge. */
export function room(e) {
  let top = 0, end = innerHeight / zoomOf(e); const r = e.getBoundingClientRect();
  for (let x = e.parentElement; x; x = x.parentElement) if (getComputedStyle(x).overflowY !== "visible") { const q = x.getBoundingClientRect(); top = Math.max(top, q.top); end = Math.min(end, q.bottom); }
  return { over: r.top - top - 8, under: end - r.bottom - 8 };
}
/** Where something beside `e` may lie: the window, less what cuts off what hangs out of it. -> {left, right, top, end} */
export function area(e) {
  const z = zoomOf(e), a = { left: 0, right: innerWidth / z, top: 0, end: innerHeight / z };
  for (let x = e.parentElement; x; x = x.parentElement) { const s = getComputedStyle(x); if (s.overflowX === "visible" && s.overflowY === "visible") continue; const q = x.getBoundingClientRect(); if (s.overflowX !== "visible") { a.left = Math.max(a.left, q.left); a.right = Math.min(a.right, q.right); } if (s.overflowY !== "visible") { a.top = Math.max(a.top, q.top); a.end = Math.min(a.end, q.bottom); } }
  return a;
}
/** A list at the box he writes in (@, /): the side it should stand on, else the one with more room, and how high it may be there. -> {below, max: css} */
export function side(box, below, most) {
  const e = box.closest(".bx,.ed") || box, { over, under } = room(e), low = below ? under >= Math.min(200, over) : under > 200 && over < 200; return { below: low, max: Math.max(120, Math.min(most, low ? under : over)) + "px" };
}
