// The AI's page beside the chat (docs/2.0/browser.md, 4): S.pages has what the frame says about it (event "preview.state" with page), the chat's item "page" what the AI does with it.
import { S, chat, near } from "./store.js"; import { failed } from "../../../protocol/pages.mjs";
const LIVE = ["works", "waits", "yours"], frame = () => (S.app ? window.kural.frame : null);
/** The page that stands at the right: of the chat he is in, or of the agent he looks into. null: the project's app. */
export const pageHere = () => { const c = near.value || chat.value, p = c && S.pages[c.id]; return p && !S.pv.app0[c.id] ? p : null; };
export const pageOf = (id) => S.pages[id] || null;
/** Event of the frame. The panel opens by itself once in a chat, when he looks at it and nothing else is there. If he closes it, it stays closed. */
export function onPage(a) { const had = S.pages[a.page]; if (a.gone) { delete S.pages[a.page]; return; } S.pages[a.page] = a; if (!had) { delete S.pv.app0[a.page]; if (S.pv.held && a.page === (near.value || chat.value)?.id) S.pv.app0[a.page] = true; /* he works on the app in Design: it stays, and the menu has the page */ } if (a.hand === "ai") offer(a.page); }
export function offer(id) { if (S.pages[id]?.hand !== "ai" || id !== S.chatId || S.page !== "chat" || S.right || S.narrow || S.pv.once[id]) return; S.pv.once[id] = true; S.right = "preview"; }
/** He wants to see it: from its line in the chat, or from the card that asks him to type something there. */
export function see(id) { delete S.pv.app0[id]; S.pv.once[id] = true; if (S.page === "code") S.page = "chat"; S.wide = false; S.right = "preview"; }
/** All that are open, after the page was loaded anew. */
export async function known() { const r = await frame()?.call("preview.pages"); for (const p of r?.list || []) onPage(p); }
export const goOn = () => frame()?.call("preview.do", { what: "goon" });
/** The line under the bar: {t, does?: stop | goon | again | fix, run?, bad?}, or null when nothing is to be said. */
export function lineOf(c, p) {
  if (!c || !p) return null; const run = c.status !== "idle", i = c.items.findLast((x) => x.k === "page"), live = run && i && LIVE.includes(i.state), type = c.items.find((x) => x.k === "ask" && x.page === "type" && !x.done && !x.off);
  if (type) return { t: `${type.t.replace(/ on [^]*$/, "")}. Kural doesn’t see it.`, does: "goon" }; if (run && p.hand === "person") return { t: "You have the page. Kural waits.", does: "goon" }; if (p.error && !p.loading) return { t: failed(p.error), does: "again", bad: true };
  if (c.status === "ask" || (live && i.state === "waits")) return { t: "Waits for your answer in the chat." }; if (live && i.state === "works") return { t: i.steps.at(-1) || "Works in the page", does: "stop", run: true };
  if (p.loading && !p.title) return { t: "Loading", run: true };
  const n = p.app && !run ? (p.errors || []).length : 0; return n ? { t: `${n} ${n > 1 ? "errors" : "error"} in the page`, more: p.errors.join("\n"), does: "fix", n, bad: true } : null;
}
