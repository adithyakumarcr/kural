// What a textarea with names in it does: they are stepped over, taken whole and say their path when the pointer is on one.
import { computed } from "vue"; import { zoomOf } from "./native.js"; import { spans, snap, cuts, spaced } from "./mentions.js";

export const where = (c) => (c.k === "shortcut" ? `Stands for: ${String(c.data || "").slice(0, 600)}` : c.k === "skill" ? "A skill" : c.k === "chat" ? `The chat “${c.t}”` : c.k === "rule" ? "A rule of this project" : c.path);
export function mentionBox({ box, layer, text, chips }) {
  const list = computed(() => spans(text(), chips())); let was = null, down = false;
  const move = (by) => {
    const b = box(); if (!b || !list.value.length) { was = b ? b.selectionStart : null; return; }
    const back = b.selectionDirection === "backward", [s, e] = snap(list.value, b.selectionStart, b.selectionEnd, back, was, by);
    if (s !== b.selectionStart || e !== b.selectionEnd) b.setSelectionRange(s, e, back ? "backward" : "forward");
    was = back ? s : e;
  };
  return {
    list,
    select() { if (!down) move("key"); },
    pointerdown() { down = true; addEventListener("pointerup", () => { down = false; setTimeout(() => move("pointer")); }, { once: true }); },
    /** true: it was a key for a name. */
    key(e) {
      if (e.isComposing) return false; const b = box(), r = b && cuts(list.value, b.selectionStart, b.selectionEnd, e.key); if (!r) return false;
      e.preventDefault(); b.setSelectionRange(...r); document.execCommand("delete");      // (execCommand: Ctrl Z brings it back)
      return true;
    },
    /** beforeinput */
    input(e) {
      if (!/^insert(Text|FromPaste)$/.test(e.inputType) || typeof e.data !== "string" || !e.data) return;
      const b = box(), s = b.selectionStart, [t, at] = spaced(b.value, s, b.selectionEnd, e.data, chips().filter((c) => c.k !== "shortcut" && c.k !== "skill")); if (t === e.data) return;
      e.preventDefault(); document.execCommand("insertText", false, t); b.setSelectionRange(s + at, s + at);
    },
    scroll() { const l = layer(); if (l) l.scrollTop = box().scrollTop; },
    /** The name under the pointer: its element. */
    at(e) { const z = zoomOf(box()), x = e.clientX / z, y = e.clientY / z; return [...(layer()?.querySelectorAll("[data-at]") || [])].find((n) => [...n.getClientRects()].some((r) => x >= r.left && x <= r.right && y >= r.top && y <= r.bottom)); },
    hover(e) { const b = box(), at = this.at(e); b.title = at?.dataset.at || ""; b.style.cursor = at?.dataset.short ? "pointer" : ""; },
  };
}
