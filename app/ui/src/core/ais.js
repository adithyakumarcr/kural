// The other AIs in the page: their names, and the page for signing in, which opens in his browser once for each address (Settings and a chat may both show it).
import { watch } from "vue"; import { S } from "./store.js"; import { web } from "../views/changes/state.js"; import { effortOf } from "../../../protocol/efforts.mjs";
export const AIS = { claude: { name: "Claude" }, codex: { name: "ChatGPT", about: "Works in your chats, too: choose it in the menu of models. With a paid plan it also makes and changes pictures.", program: "codex" }, agy: { name: "Gemini", about: "Makes and changes pictures, gives a second answer. Works with your Google account.", program: "agy" } };
/** Which AI a chat runs on, by its model. How much of it is used, and the rows for it (a free ChatGPT account has a month only). */
export const aiOf = (model) => (/^codex:/.test(model || "") ? "codex" : "claude"), limitsOf = (id) => (id === "claude" ? S.usage : S.ais?.[id]?.state === "ok" ? S.ais[id].limits : null) || {}, windows = (l) => [["5 hours", l?.session], ["Week", l?.week], ["Month", l?.month]].filter((x) => x[1]);
/** The models of a chat's menu under a heading for each AI he is signed in to, and the older ones it also has (more). One AI: no headings. The name when it isn't in the list (signed out). */
export const groups = () => [{ ai: "claude", models: S.claude.models || [], more: S.claude.more || [] }, { ai: "codex", models: S.ais?.codex?.state === "ok" ? S.ais.codex.models || [] : [], more: S.ais?.codex?.more || [] }].filter((g) => g.models.length);
const entry = (model) => groups().flatMap((g) => [...g.models, ...g.more]).find((m) => m.id === model);
export const nameOf = (model) => entry(model)?.name || (aiOf(model) === "codex" ? model.slice(6).split("-").map((w, i) => (i ? w[0]?.toUpperCase() + w.slice(1) : w.toUpperCase())).join(" ").replace(/^GPT /, "GPT-") : "");
/** The model that really answers: one that is gone (a chat of 1.x, another plan) is not asked, the usual one of its AI is. */
export const answers = (model) => { const g = groups().find((g) => g.ai === aiOf(model)), l = g?.models || []; return l.length && ![...l, ...g.more].some((m) => m.id === model) ? l[0].id : model || ""; };
/** The name of the model a chat or an agent works with, also when it is the usual one (no id). */
export const worksWith = (model) => nameOf(answers(model));
/** The model that answers in a chat, {id, name, efforts, usual}, and how hard it works there: an agent as the chat that leads it, while he chose nothing for it (protocol/efforts.mjs). */
export const modelOf = (c) => entry(answers(c.model)), effortIn = (c, m = modelOf(c)) => effortOf(m, c.effort || S.chats[c.parent]?.effort || "");
/** The model of a new chat while he has chosen none himself: "" is Claude’s usual one. Without Claude, and ready for ChatGPT, it is ChatGPT’s. null: it stays as it is (Claude only fails for now, or is being installed). */
export const usual = () => { const c = S.claude?.state, g = S.ais?.codex; return c === "ok" ? "" : ["missing", "out"].includes(c) && !S.claude.had && g?.state === "ok" && g.models?.length && !(S.faults || []).some((f) => ["claude", "login"].includes(f.id) && f.tone === "grey") ? g.models[0].id : null; };
/** state.faults that belong to a chat of this AI: what stops the other one isn't its business. */
export const concerns = (f, ai) => (f.ai ? f.ai === ai : ai === "claude" || !["claude", "login", "limit", "offline", "slow"].includes(f.id));
for (const id of ["codex", "agy"]) watch(() => S.ais?.[id]?.job?.url, (u) => { if (u && /^https:\/\//.test(u)) web(u); });
