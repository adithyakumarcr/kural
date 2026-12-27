// "tell": something he should know. Shown by the system when he isn't looking at that chat.
import { S, inSight } from "./store.js";

const WORD = { done: "finished", ask: "needs you", bad: "stopped" };
export function shouldTell(pref, { focused, onScreen, board }) {
  if (pref === "off") return false;
  if (pref === "always") return !focused || (!onScreen && !board);   // the Board shows every chat: a notice would say it twice
  return !focused;
}
const up = new Set();   // chats with a notice of the system that may still stand
export function notify({ chat, project, kind, t }) {
  if (!S.app) return;
  const lead = S.chats[chat]?.parent; if (lead) { if (kind !== "ask") return; chat = lead; }      // of agents only a question, and in the name of the chat that leads them
  const seen = inSight(), onScreen = !!chat && (seen.includes(chat) || (kind === "ask" && seen.some((id) => S.chats[id]?.parent === chat && S.chats[id].status === "ask")));
  if (!shouldTell(S.prefs.notify, { focused: S.win.focused, onScreen, board: S.page === "board" })) return;
  const p = S.projects.find((x) => x.id === (project || S.chats[chat]?.project)), c = S.chats[chat];
  if (chat) up.add(chat);
  window.kural.frame.call("os.notify", { id: "chat-" + (chat || project || kind), title: [p?.name, c?.title].filter(Boolean).join(": ") || "Kural", body: t || WORD[kind] || "", ...(chat ? { chat } : {}), ...(p ? { project: p.id } : {}) });
}
export const clearNotice = (chat) => up.delete(chat) && window.kural.frame.call("os.clear", { id: "chat-" + chat });
