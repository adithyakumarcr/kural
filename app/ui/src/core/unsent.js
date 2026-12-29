// His words that the host has not taken yet, kept by the page itself: while the host hangs he can close the window, and nobody else knows them.
// chat -> {sent: [{key, t, chips, at, dn}] messages that stand as waiting, draft: {text, chips, dn}}. What the host took is out of it at once.
import { down } from "./places.js";
const KEY = "kural.kept", read = () => { try { const v = JSON.parse(localStorage.getItem(KEY)); return v && typeof v === "object" ? v : {}; } catch { return {}; } };
const slim = (l) => JSON.stringify(l, (k, v) => (k === "chips" && Array.isArray(v) ? v.filter((c) => JSON.stringify(c).length < 2e5) : v));      // too much for this store (pictures): the words count
export const makeKept = () => {
  const now = read(), old = new Set(Object.keys(now)); let any = old.size > 0; const away = new Set();      // old: from the window before this one. away: chats that are deleted
  const save = () => { const has = Object.keys(now).length > 0; if (!has && !any) return; any = has; for (const text of [JSON.stringify, slim]) try { has ? localStorage.setItem(KEY, text(now)) : localStorage.removeItem(KEY); return down(); } catch { /* the next one is smaller */ } };
  const tidy = (id) => { const x = now[id]; if (x && !x.sent?.length && !x.draft) delete now[id]; save(); };
  return {
    old, draft(id, d, dn = 0) { if (away.has(id)) return; (now[id] ||= {}).draft = { text: d.text || "", chips: d.chips || [], dn }; save(); },
    has: (id) => !!now[id]?.draft && !old.has(id),
    drop(id) { if (now[id]?.draft && !old.has(id)) { delete now[id].draft; tidy(id); } },
    sent(id, m) { if (away.has(id)) return; ((now[id] ||= {}).sent ||= []).push(m); save(); },
    took(id, key) { const l = now[id]?.sent, n = l ? l.findIndex((m) => m.key === key) : -1; if (n >= 0) { l.splice(n, 1); tidy(id); } },
    /** The chat is deleted: its words go too, and what still waits for the host's answer isn't kept again. */
    gone(id) { away.add(id); old.delete(id); if (now[id]) { delete now[id]; save(); } },
    /** What was left when the window closed, for the box, now that the chat is read: not what the host took after all. null: nothing. */
    back(id, chat) {
      away.delete(id); if (!old.delete(id)) return null; const { sent = [], draft } = now[id] || {}, n = chat.dn || 0, his = chat.items.filter((i) => i.k === "me"), own = (d) => (d?.dn || 0) >= n;
      const rest = sent.filter((m) => { const t = m.t.trim(), i = his.findIndex((x) => x.at >= m.at && x.t === t); if (i >= 0) his.splice(i, 1); return i < 0; }), mine = draft && own(draft) ? draft : null; now[id] = {}; if (!rest.length && !mine) return tidy(id), null;
      const box = mine || (rest.every(own) ? {} : chat.draft) || {}, d = { text: [...rest.map((m) => m.t), box.text].filter(Boolean).join("\n\n"), chips: [...rest.flatMap((m) => m.chips || []), ...(box.chips || [])] }; this.draft(id, d, n); return d;      // (the older draft of the host became the message)
    },
  };
};
