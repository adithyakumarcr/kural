// Which AI can do what. The one table for it: the card in the chat, what Claude is told and Settings read it here.
//
//             the company's program   makes pictures   changes pictures   answers in words
//   Claude    claude                  no               no                 yes (it works in the chats)
//   ChatGPT   codex                   yes, not free    yes, not free      yes (chats can run on it, too: ../chatgpt)
//   Gemini    agy                     yes              yes                yes
const TABLE = {
  claude: { name: "Claude", by: "Anthropic", program: "claude", pictures: false, words: true },
  codex: { name: "ChatGPT", by: "OpenAI", program: "codex", pictures: true, words: true },
  agy: { name: "Gemini", by: "Google", program: "agy", pictures: true, words: true },
};
const OTHERS = Object.keys(TABLE).filter((k) => k !== "claude");
/** The id of an AI from what Claude (or he) calls it: "ChatGPT", "gpt", "google gemini" -> codex, agy. "" when there is no such AI. */
const idOf = (t) => { t = String(t || "").toLowerCase(); return /gpt|openai|codex/.test(t) ? "codex" : /gemini|google|antigravity|agy/.test(t) ? "agy" : ""; };
/** Can it do this? kind: "picture" | "answer". plan: the one of his account, when it is known: OpenAI's program has no tool for pictures with a free one
 *  (image_generation_available in its source). */
const can = (id, kind, plan = "") => !!TABLE[id]?.[kind === "picture" ? "pictures" : "words"] && !(id === "codex" && kind === "picture" && /^free$/i.test(plan));
const NOT_FREE = "ChatGPT makes pictures here only with a paid plan.";
/** Which AI a chat runs on, from its model: "codex:gpt-6-luna" -> codex, everything else is Claude's. */
const aiOf = (model) => (/^codex:/.test(model || "") ? "codex" : "claude");
module.exports = { TABLE, OTHERS, idOf, can, NOT_FREE, aiOf };
