// Times in words, as short as they can be.
export function resets(at, now = Date.now()) {
  if (!at) return "";
  const d = new Date(at), today = d.toDateString() === new Date(now).toDateString(), t = d.toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
  if (at - now > 6 * 864e5) return d.toLocaleDateString("en-GB", { day: "numeric", month: "long" });      // a free ChatGPT account: up to a month away
  return today ? t : d.toLocaleDateString("en-GB", { weekday: "long" }) + " " + t;
}
export const time = (s) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min${s % 60 ? ` ${s % 60} s` : ""}`);
export const many = (n, w, more = w + "s") => `${n} ${n === 1 ? w : more}`;

/** The app the preview offers when he chose none: one of a repo this chat changed, then one that is a web page. */
export function appOf(list, chat, chosen) {
  const changed = new Set((chat?.items || []).filter((i) => i.k === "files" && !i.undone).flatMap((i) => i.f.map(([path]) => path.split("/")[0])));
  const page = new Set((chat?.items || []).filter((i) => i.k === "files" && !i.undone).flatMap((i) => i.f.filter(([path]) => /\.(html|vue|svelte|jsx|tsx|css|scss)$/i.test(path)).map(([path]) => path.split("/")[0])));
  const rank = (a) => (page.has(a.id) ? 4 : 0) + (changed.has(a.id) ? 2 : 0) + (a.url ? 1 : 0);      // the repo whose page changed first
  return list.find((a) => a.id === chosen) || [...list].sort((a, b) => rank(b) - rank(a))[0];
}
