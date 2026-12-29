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
/** Why an app stopped, in one line: its own words where there are some (they stand above a long list of places, out of sight), else how it ended. */
export const whyOf = (app) => { const said = /wasn.t found|already use/.test(app.note || "") ? "" : (app.out || []).findLast((l) => /^\s*(?:[\w.]+(?:Error|Exception)|Error|error(?:\[\w+\])?|fatal|panic)\b[^:]{0,40}: ?\S/.test(l)); return (said || app.note || "").trim().slice(0, 300); };
/** Letters nobody sees, and those that turn the direction of what follows: a command in a question would read otherwise than it runs. They are written out. */
const HID = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u200b\u200e\u200f\u2028-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e0fff}]/gu;
export const plainly = (t) => String(t ?? "").replace(HID, (c) => `[U+${c.codePointAt(0).toString(16).toUpperCase().padStart(4, "0")}]`);
