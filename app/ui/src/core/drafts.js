// What he types belongs to its chat and lives in the host: saved at most 300 ms after a key, and before the page goes.
// One rule for two writers. The host numbers the drafts it writes itself (chat.dn, "Go back to here"); what the page sends carries
// the number it has seen. The newest number wins: the host drops words typed before its own, the page takes a draft of the host only
// with a number it hasn't seen. So an echo of our own typing (the same number) never puts old words back under his fingers.
// A picture in the box is megabytes: it goes to the host only when the chips change (chat.set without chips keeps them).
const small = (v) => JSON.stringify(v, (_, x) => (typeof x === "string" && x.length > 200 ? `${x.length}:${x.slice(0, 40)}${x.slice(-40)}` : x));

/** A draft in a chat event is the host's own only with a number the page hasn't seen; else it is its typing coming back. */
export const takes = (chat, set) => set.dn > (chat.dn || 0);

export function createDrafts({ send, num = () => 0, later = (f, ms) => setTimeout(f, ms), cancel = clearTimeout, kept }) {
  const timers = new Map(), dirty = new Set(), held = new Map(), gen = new Map();   // chat -> the chips the host has; -> one more whenever what was typed so far is over (sent, or replaced)
  const over = (id) => { gen.set(id, (gen.get(id) || 0) + 1); kept?.drop(id); }, stop = (id) => { cancel(timers.get(id)); timers.delete(id); };
  async function push(id, draft) {
    stop(id);
    const chips = small(draft.chips || []), same = held.get(id) === chips;
    held.set(id, chips);   // at once: the next key stroke must not send them again while this is on its way
    const g = gen.get(id), keep = () => gen.get(id) === g && kept.draft(id, draft, num(id)), late = kept && (kept.has(id) ? keep() : later(keep, 400));      // the host doesn't answer: the page keeps the words itself (unsent.js), and from then on the newest at once
    const r = await send(id, { text: draft.text || "", n: num(id), ...(same ? {} : { chips: draft.chips || [] }) });
    if (kept) { cancel(late); if (r?.ok === false) keep(); else kept.drop(id); }
    if (r?.ok === false) held.delete(id);
    if (r?.ok === false) dirty.add(id); else if (!timers.has(id)) dirty.delete(id);      // no yes (gone, slow, a full disk): the page's words are the newest
  }
  const hostHas = (id, d) => { if (!d || d.chips) held.set(id, small(d?.chips || [])); };
  return {
    changed(id, draft) { dirty.add(id); if (!timers.has(id)) timers.set(id, later(() => push(id, draft()), 250)); },
    /** Sent now, for the chat.send that follows or before the page goes. */
    flush(id, draft) { if (timers.has(id) || dirty.has(id)) push(id, draft()); },
    flushAll(of) { for (const id of new Set([...timers.keys(), ...dirty])) { const d = of(id); if (d) push(id, d); } },
    /** The draft as the host has it, after reading the chat. */
    hostHas,
    /** The host wrote a newer one: what still waits to go is older than it. */
    newer(id, d) { stop(id); over(id); dirty.delete(id); hostHas(id, d); },
    /** chat.send carries the words: nothing to save any more. */
    sent(id) { stop(id); over(id); dirty.delete(id); held.delete(id); },
    isDirty: (id) => dirty.has(id),
  };
}
