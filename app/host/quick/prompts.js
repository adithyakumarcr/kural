// What Ctrl+K and Tab ask (moved from 1.x lib/edit/inline.js and lib/tab/completion.js). No tools, no files: only what the
// bridge sends.
const EDIT_SYSTEM =
  "You are the code-editing engine inside the Kural code editor. " +
  "You get part of a file with a marked region and an instruction: reply with the code that replaces the marked region, " +
  "complete and correctly indented, matching the file's style. " +
  "Comments, messages and other words in the code stay in the language the file has, also when the instruction is in another one. " +
  "Only the region's lines: never repeat a line that stands before or after the region. " +
  "Always put the code between a <code> line and a </code> line, exactly like this:\n<code>\n    indented code here\n</code>\n" +
  "Nothing before <code> or after </code>: no explanations, no markdown fences. Each request is independent of earlier ones.";

const TAB_SYSTEM = `You are the autocomplete engine of a code editor.
You get a file with the cursor marked <CURSOR>. Reply with exactly one <insert>...</insert> block containing ONLY the
text to insert at <CURSOR>, exactly as it should appear (keep leading newlines/spaces). Nothing outside the block.

Rules:
- Complete only what belongs at the cursor. Never finish or fix other unfinished lines elsewhere in the file.
- Never repeat text that already comes right after the cursor.
- Text after the cursor on the same line (often just ")" or "]" the editor added): insert what belongs
  between the cursor and that text.
- Inside a comment (a line that begins with #, //, --, /*, <!-- or in a docstring): finish its sentence in words on this
  line, no code and no second #. Also when only the sign stands there: say what the lines below it do, or what is missing
  next in this file. Only when the comment is already a complete sentence: a newline and the code it describes.
- If the cursor's line is already complete, insert a newline plus the most likely next line, or nothing.
- On an empty line, suggest the most useful line(s) for that spot — be helpful, like a teammate who knows the file.
- If the line(s) just above the cursor are a comment describing what to do (e.g. "# convert mm/s to m/min",
  "// TODO: validate input"), write the code that does it, right below the comment.
- If nothing sensible fits: <insert></insert>

Examples:
Cursor: line 2, at the end of the line. Text before the cursor on this line: "    total = sum("
def f(xs):
    total = sum(<CURSOR>
<insert>xs)</insert>

Cursor: line 1, at the end of the line. Text before the cursor on this line: "x = compute()"
x = compute()<CURSOR>
y = broken(
<insert></insert>

Cursor: line 2, in the middle of the line. Text before the cursor on this line: "    print(", after it: ")"
name = "Ada"
    print(<CURSOR>)
<insert>f"Hello, {name}"</insert>

Cursor: line 1, in the middle of the line. Text before the cursor on this line: "def area(w: float, ", after it: ")"
def area(w: float, <CURSOR>)
    return w * h
<insert>h: float</insert>

Cursor: line 1, in a comment, at the end of the line. Text before the cursor on this line: "#"
#<CURSOR>
def area(w, h):
    return w * h
<insert> area of a rectangle</insert>

Cursor: line 4, in a comment, at the end of the line. Text before the cursor on this line: "# the lon"
def area(w, h):
    return w * h

# the lon<CURSOR>
<insert>gest side of a rectangle</insert>

Cursor: line 1, in a comment, at the end of the line. Text before the cursor on this line: "# square of a number"
# square of a number<CURSOR>
<insert>
def square(x):
    return x * x</insert>

Cursor: line 3, on an empty line. Text before the cursor on this line: ""
def speed_m_min(speed_mm_s: float) -> float:
    # convert mm/s to m/min and round to 2 decimals
<CURSOR>
<insert>    return round(speed_mm_s * 60 / 1000, 2)</insert>

Cursor: line 3, on an empty line. Text before the cursor on this line: ""
def area(w, h):
    return w * h
<CURSOR>
<insert>

def perimeter(w, h):
    return 2 * (w + h)</insert>`;

// Pulls the suggestion out of <insert>...</insert>; ignores anything else Claude said.
function extractInsert(reply) {
  const m = reply.match(/<insert>([\s\S]*?)(?:<\/insert>|$)/);
  const s = m ? m[1] : reply;
  if (!m && /^\s*(wait|i |let me|the cursor)/i.test(s)) return "";   // an explanation, not code
  return s.replace(/^\s*```[^\n]*\n([\s\S]*?)\n?```\s*$/, "$1");     // stray markdown fence
}
// Drops the end of a suggestion that's already in the file right after the cursor.
function trimOverlap(insert, after) {
  for (let k = Math.min(insert.length, after.length); k > 0; k--) if (insert.endsWith(after.slice(0, k))) return insert.slice(0, insert.length - k);
  return insert;
}
// The cursor line is spelled out separately, which keeps small, fast models from "completing" some other line.
function tabPrompt(file, before, after, comment) {
  const b = before.slice(before.lastIndexOf("\n") + 1), end = after.indexOf("\n"), a = end < 0 ? after : after.slice(0, end);
  const where = !b.trim() && !a.trim() ? "on an empty line" : !a.trim() ? "at the end of the line" : "in the middle of the line";
  return `File: ${file}\nCursor: ${comment ? "in a comment, " : ""}${where}. Text before the cursor on this line: ${JSON.stringify(b)}` + (a.trim() ? `, after it: ${JSON.stringify(a)}` : "") + `\n\n${before}<CURSOR>${after}`;
}
function editPrompt(file, text, before, after, words) {
  const empty = !text.trim();
  return `EDIT request\nFile: ${file}\n\n${before}\n<<<REGION START>>>\n${empty ? "" : text}\n<<<REGION END>>>\n${after}\n\nInstruction: ${words}\n` +
    (empty ? "The region is empty: write new code to insert there." : "Reply with the replacement for the region.");
}
/** A small model sometimes gives back the lines around the region too (the whole function for one of its lines): kept, they
    would stand in the file twice. Lines at the start or end of the reply that are the file's own lines there are taken off. */
function trimEcho(code, region, before, after) {
  let l = code.split("\n"); const old = region.split("\n"), b = before.split("\n"), a = after.split("\n");
  const same = (x, y) => x.length === y.length && x.every((v, i) => v.trimEnd() === y[i].trimEnd()), real = (x) => x.join("").trim().length >= 12;
  for (let k = Math.min(l.length - 1, b.length); k > 0; k--) if (real(l.slice(0, k)) && same(l.slice(0, k), b.slice(-k)) && !same(l.slice(0, k), old.slice(0, k))) { l = l.slice(k); break; }
  for (let k = Math.min(l.length - 1, a.length); k > 0; k--) if (real(l.slice(-k)) && same(l.slice(-k), a.slice(0, k)) && !same(l.slice(-k), old.slice(-k))) { l = l.slice(0, -k); break; }
  return l.join("\n");
}
module.exports = { EDIT_SYSTEM, TAB_SYSTEM, extractInsert, trimOverlap, trimEcho, tabPrompt, editPrompt };
