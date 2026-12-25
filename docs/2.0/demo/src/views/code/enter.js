// From Chat to Code: which file to show. Only when this chat changed something since he was here last, and no other file was asked for (a click on a file name) and he does not look at Preview or Changes. Owner: code-edit
import { watch } from "vue";
import { S, files, chat, code, didOf } from "../../core/store.js";
const seen = new Map(); let asked = -1e9, at = 0;       // chat -> {path: text} as it was when he saw it here
watch(() => code.value.closed, () => (asked = performance.now()), { flush: "sync" });   // A.openFile unfolds the repo of the file, so this tells that a file was asked for
watch(() => S.epoch, () => seen.clear());
watch(() => S.page, (p) => { if (p === "code") at = performance.now(); }, { flush: "sync" });
const now = (c) => Object.fromEntries(didOf(c).map((p) => [p, files.value[p]?.text]));
export const stay = () => { const c = chat.value; if (c) seen.set(c.id, now(c)); };
/** Called first of all when the Code form opens: the side bar unfolds folders by itself a moment later. */
export function fromChat() { const c = chat.value; if (!c || code.value.active?.[0] === "@") return ""; const was = seen.get(c.id) || {}, t = now(c), l = c.did.filter((p) => t[p] !== undefined && t[p] !== was[p]); if (asked >= at - 60) return ""; return l.find((p) => p === S.rev.now) || l.find((p) => /\.(py|vue|js|ts)$/.test(p) && !/test/i.test(p)) || l[0] || ""; }   // the file he looked at in Changes, else the first real code file
