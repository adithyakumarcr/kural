// The other AIs in the page: their names, and the page for signing in, which opens in his browser once for each address (Settings and a chat may both show it).
import { watch } from "vue"; import { S } from "./store.js"; import { web } from "../views/changes/state.js";
export const AIS = { claude: { name: "Claude" }, codex: { name: "ChatGPT", about: "Works in your chats, too: choose it in the menu of models. With a paid plan it also makes and changes pictures.", program: "codex" }, agy: { name: "Gemini", about: "Makes and changes pictures, gives a second answer. Works with your Google account.", program: "agy" } };
/** Which AI a chat runs on, by its model. How much of it is used, and the rows for it (a free ChatGPT account has a month only). */
export const aiOf = (model) => (/^codex:/.test(model || "") ? "codex" : "claude"), limitsOf = (id) => (id === "claude" ? S.usage : S.ais?.[id]?.state === "ok" ? S.ais[id].limits : null) || {}, windows = (l) => [["5 hours", l?.session], ["Week", l?.week], ["Month", l?.month]].filter((x) => x[1]);
/** The models of a chat's menu under a heading for each AI he is signed in to. One AI: no headings. The name when it isn't in the list (signed out). */
export const groups = () => [{ ai: "claude", models: S.claude.models || [] }, { ai: "codex", models: S.ais?.codex?.state === "ok" ? S.ais.codex.models || [] : [] }].filter((g) => g.models.length);
export const nameOf = (model) => groups().flatMap((g) => g.models).find((m) => m.id === model)?.name || (aiOf(model) === "codex" ? model.slice(6).split("-").map((w, i) => (i ? w[0]?.toUpperCase() + w.slice(1) : w.toUpperCase())).join(" ").replace(/^GPT /, "GPT-") : "");
/** state.faults that belong to a chat of this AI: what stops the other one isn't its business. */
export const concerns = (f, ai) => (f.ai ? f.ai === ai : ai === "claude" || !["claude", "login", "limit", "offline", "slow"].includes(f.id));
for (const id of ["codex", "agy"]) watch(() => S.ais?.[id]?.job?.url, (u) => { if (u && /^https:\/\//.test(u)) web(u); });
