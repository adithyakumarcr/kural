// Another AI (host/ai): may Claude ask it? permission-policy.js asks here first. The answer is a card every time, in every mode, Auto too: words and
// files leave the computer for another company. There is no "always". A secret file and a file he did not give are refused, also on a card.
const fs = require("fs"), path = require("path"), os = require("os"), { within, real } = require("./paths"), { secretAt } = require("./plain"), { idOf, can } = require("../../ai/table"), TOOL = "mcp__kural__ask_other_ai";
/** roots: the folders and files it may read without a question. files: [whole paths], what a yes sends. */
function onOther(tool, input = {}, { cwd = "/", roots = [] } = {}) {
  if (tool !== TOOL) return null; const no = (message) => ({ deny: true, message }), ai = idOf(input.ai), kind = input.kind === "picture" ? "picture" : "answer"; if (!ai) return no("ai must be ChatGPT or Gemini."); if (!can(ai, kind)) return no("It can't do that.");
  if (typeof input.task !== "string" || !input.task.trim()) return no("There was no task."); if (input.task.length > 20000) return no("The task is too long: at most 20000 letters."); const l = input.files ?? []; if (!Array.isArray(l) || l.length > 8 || l.some((f) => typeof f !== "string" || !f)) return no("files must be a list of at most 8 paths."); const files = [];
  for (const f of l) {
    const p = path.resolve(cwd, f.replace(/^~(?=$|[\\/])/, os.homedir())); if (secretAt(p, roots)) return no(`${f} may hold a password or a key. Kural never sends such a file to another AI.`); if (!within(p, roots)) return no(`${f} is outside this project. The user can attach it with +.`);
    let s = null; try { s = fs.statSync(p); } catch { /* not there */ } if (!s?.isFile()) return no(`${f} is not a file.`); if (s.size > 20 << 20) return no(`${f} is too big: at most 20 MB.`); files.push(real(p));
  }
  return { ask: true, other: true, ai, kind, files };
}
module.exports = { onOther, OTHER: TOOL };
