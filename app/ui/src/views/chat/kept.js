// What he unfolded in a block of the chat stays so while the block isn't drawn (span.js), until he opens another chat.
import { inject, provide } from "vue";
/** Items.vue: {forget(id), clear()}. */
export function keeps() { let m = new Map(); provide("keeps", () => m); return { forget: (id) => m.delete(id), clear: () => (m = new Map()) }; }
/** A ref or an object of one block; make() the first time. */
export function kept(id, make) { const m = inject("keeps", null)?.(); if (!m) return make(); if (!m.has(id)) m.set(id, make()); return m.get(id); }
