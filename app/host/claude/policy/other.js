// Another AI (host/ai): may Claude ask it? permission-policy.js asks here first. free: it is asked at once, in every mode, when it is signed in and has room (ai/in-chat.js
// looks at that, and shows a card for what he has to do first). It gets only the text and copies of the files that are named. A file that may hold a password, or that lies
// outside the project and that he did not attach, needs his yes on a card each time, in Auto too; there is no "always" for it. why: the sentence for that card.
const fs = require("fs"), path = require("path"), os = require("os"), { within, real } = require("./paths"), { secretAt } = require("./plain"), { idOf, can } = require("../../ai/table"), TOOL = "mcp__kural__ask_other_ai";
/** roots: the folders and files it may read without a question. files: [whole paths], what a yes sends. */
function onOther(tool, input = {}, { cwd = "/", roots = [] } = {}) {
  if (tool !== TOOL) return null; const no = (message) => ({ deny: true, message }), ai = idOf(input.ai), kind = input.kind === "picture" ? "picture" : "answer"; if (!ai) return no("ai must be ChatGPT or Gemini."); if (!can(ai, kind)) return no("It can't do that.");
  if (typeof input.task !== "string" || !input.task.trim()) return no("There was no task."); if (input.task.length > 20000) return no("The task is too long: at most 20000 letters."); const l = input.files ?? []; if (!Array.isArray(l) || l.length > 8 || l.some((f) => typeof f !== "string" || !f)) return no("files must be a list of at most 8 paths."); const files = [], why = [];
  for (const f of l) {
    const p = path.resolve(cwd, f.replace(/^~(?=$|[\\/])/, os.homedir())); const name = path.basename(p);
    let s = null; try { s = fs.statSync(p); } catch { /* not there */ } if (!s?.isFile()) return no(`${f} is not a file.`); if (s.size > 20 << 20) return no(`${f} is too big: at most 20 MB.`); files.push(real(p)); if (!within(p, roots)) why.push(`${name} is outside this project.`); if (secretAt(p, roots)) why.push(`${name} may hold a password.`);
  }
  return { ask: true, other: true, ai, kind, files, ...(why.length ? { why: why.join(" "), ...(/ password\./.test(why.join(" ")) ? { secret: true } : {}) } : { free: true }) };
}
module.exports = { onOther, OTHER: TOOL };
