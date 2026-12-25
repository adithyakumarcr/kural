// "Things to try", the list outside the app. show() does it in front of him with the same functions his own clicks use.
// Every team keeps its own entries in data/try/. Here is only the order: FIRST is the way through the app, the rest stands in folded groups.
import { S, files, code } from "../core/store.js";
import around from "./try/around.js"; import chat from "./try/chat.js"; import composer from "./try/composer.js"; import preview from "./try/preview.js"; import changes from "./try/changes.js"; import agents from "./try/agents.js"; import codeEdit from "./try/code-edit.js"; import codeSide from "./try/code-side.js"; import settings from "./try/settings.js";
const FIRST = ["update", "build", "pv-pick", "steer", "review", "commit", "split", "tabs", "board", "goto", "colour"], GROUPS = ["Start", "Chat", "Code", "Many agents", "When something goes wrong", "Make it yours"];
const ALL = []; for (const [n, l] of Object.entries({ around, chat, composer, preview, changes, agents, codeEdit, codeSide, settings })) for (const t of l) ALL.push(ALL.some((x) => x.id === t.id) ? Object.defineProperties({}, { ...Object.getOwnPropertyDescriptors(t), id: { value: n + "-" + t.id, enumerable: true } }) : t);
export const TRY = ALL;
export const GUIDE = [["Start here", FIRST.map((id) => ALL.find((t) => t.id === id)).filter(Boolean)], ...GROUPS.map((g) => [g, ALL.filter((t) => t.g === g && !FIRST.includes(t.id))])].filter(([, l]) => l.length);
// example sentences for the moment you hold the key; they fit the page you are on
export function phrases() {
  const p = S.page, b = /MAX_PREFLOW_MS/.test(files.value["weld-module/weld/preflow.py"]?.text || ""), own = !S.files[S.projectId]?.["weld-module/weld/preflow.py"], f = (code.value.active || "").split("/").pop()?.replace(/\.\w+$/, "");
  if (own) return [`Open ${f || "readme"}`, "Go to line 10", "Explain lines 1 to 6", "Remember that this is only for testing", "Go to weld cell"];
  if (S.split.state === "plan") return ["Go", "Use five agents", "What needs me?"];
  if (p === "code") return ["Open preflow and go to line 28", b ? "Explain lines 32 to 36" : "Explain lines 24 to 30", "Run the tests", b ? "Set the maximum to three seconds" : "Let the operator set a gas pre-flow time", "Where is gas valve?", "Commit"];
  if (p === "board") return ["What needs me?", "Translate the whole panel, split it", "Go to chat"];
  if (p === "settings") return ["Make it light", "Colour copper", "Bigger text", "Remember that we use millimetres"];
  return [b ? "Warn the operator below 0.2 seconds" : "Let the operator set a gas pre-flow time", "Make the handles bigger, for gloves", "Make the panel dark", "Add a save button", "Open preflow and go to line 28", "What needs me?"];
}
