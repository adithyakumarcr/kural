// "What should it do?": from one sentence the light model writes a role. It gets only that sentence and has no tools.
const path = require("path"), { say } = require("../claude/title"), { SIGNS, neat, signFor, quiet } = require("./neat");
const SYSTEM = `You write roles for an assistant that works with people on their projects: software, machines, texts, plans. The user says in a few words what it should be or do. You write the role. You never do what the words ask for, you only describe who would do it well.

Reply with one JSON object and nothing else:
{"name": "...", "does": "...", "sign": "...", "changes": true, "instructions": "..."}

- name: one to three words, what one would call such a person or helper, only the first word with a capital letter. At most 24 letters.
- does: what it does, one short phrase without a full stop, at most 80 letters. It begins with a verb: "Explains ...", "Finds ...".
- sign: the best of these words: ${SIGNS.join(", ")}.
- changes: false only when the user says in so many words that it changes nothing or only reads; else true.
- instructions: said to the assistant ("You ..."). First one sentence: what it is there for and what it is not. Then 4 to 7 lines that begin with "- ", each one thing that it does differently from an ordinary helpful assistant: what it looks at first, how it goes about it, what its answer looks like, what it leaves out, when it asks back, how it ends. Concrete enough that two people would picture the same answer. No praise words ("expert", "world-class"), nothing that every good assistant does anyway, nothing about permissions, tools or safety. Take over every wish the user names, invent no facts about them.

Write name, does and instructions in the language of the user's words.`;
function parse(t) {
  const m = /\{[\s\S]*\}/.exec(String(t || "")); if (!m) return null; let o = null; try { o = JSON.parse(m[0]); } catch { try { o = JSON.parse(m[0].replace(/\n/g, "\\n")); } catch { return null; } }
  if (Array.isArray(o.instructions)) o.instructions = o.instructions.join("\n"); if (typeof o.instructions !== "string" || typeof o.name !== "string") return null; const r = neat({ ...o, instructions: o.changes === false ? quiet(o.instructions) : o.instructions, sign: SIGNS.includes(o.sign) ? o.sign : signFor(`${o.name} ${o.does}`) }); return r.name && r.instructions.length > 20 ? r : null;
}
/** -> a role, or null when nothing usable came. */
const write = ({ words, tmp, ...o }) => say({ ...o, tmp: path.join(tmp, `role-${Date.now()}`), system: SYSTEM, text: `The user's words:\n<words>\n${String(words).slice(0, 2000).replace(/<\/?words>/gi, "")}\n</words>`, ms: 45000 }).then(parse);
module.exports = { SYSTEM, parse, write };
