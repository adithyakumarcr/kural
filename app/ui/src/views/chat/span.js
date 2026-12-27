// Which blocks of a chat are drawn (Items.vue): its end at first, and what he scrolls to (Stream.vue). A chat of a thousand answers
// opens and types like a small one that way. lo: the first one. hi: behind the last one, Infinity: to the end, with what still comes.
import { reactive } from "vue";
export const LAST = 60, STEP = 40, FAR = LAST + 2 * STEP;   // FAR: with as many, those far away go
/** n: () => how many blocks there are. It can become less (Go back to here), so from() and to() always fit. */
export function span(n) {
  const s = reactive({ lo: Infinity, hi: Infinity }), to = () => Math.min(s.hi, n()), from = () => Math.max(0, Math.min(s.lo, to() - LAST)), set = (lo, hi) => { s.lo = lo; s.hi = hi >= n() ? Infinity : hi; };
  return {
    from, to, end: () => s.hi >= n(), whole: () => !from() && s.hi >= n(), size: () => to() - from(),
    tail: () => set(Infinity, Infinity),
    /** What is drawn now stays, whatever comes at the end. */
    hold: () => set(from(), s.hi),
    up: (k = STEP) => set(Math.max(0, from() - k), s.hi), down: (k = STEP) => set(from(), to() + k),
    /** Around one block, wherever it is. */
    at: (i) => set(Math.max(0, i - STEP / 2), i - STEP / 2 + LAST),
    /** Blocks a to z are near his eyes: the others go when that is worth it. */
    keep(a, z) { if (to() - from() < FAR) return; const lo = a - from() >= STEP ? a : from(), hi = to() - z >= STEP ? z : s.hi; if (lo !== from() || hi !== s.hi) set(lo, hi); },
  };
}
