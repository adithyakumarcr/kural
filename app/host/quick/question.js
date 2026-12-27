// Ctrl+K's Quick Question (from 1.x; like Cursor's): a question about the selected code, answered right in
// Ctrl+K's box by Haiku, without tools: it only answers.
const MAX_REGION = 12000;     // the selected code (or the line you're on)
const MAX_AROUND = 3000;      // the code before and after it, each
const MAX_QUESTION = 8000;    // what was asked earlier in the box comes with it (bridge/edit/talk.js)

const SYSTEM_PROMPT = "You answer a quick question about code the user selected in their editor. Be brief: a few " +
  "sentences, or a small code snippet when it helps. Don't repeat the selected code back. You have no tools and change " +
  "nothing: answer from the code you are given and what you know. Plain Markdown, no headings.";

const clip = (s, n) => { s = String(s == null ? "" : s); return s.length > n ? `${s.slice(0, n)}…` : s; };
const tail = (s, n) => { s = String(s == null ? "" : s); return s.length > n ? `…${s.slice(-n)}` : s; };

// file: its path in the project · lang: VS Code's language id · region: the selected lines (or the line you're on) ·
// before/after: the code around it · selected: false when nothing was selected.
function buildPrompt({ file, lang, region, before, after, selected = true, question }) {
  return [
    `File: ${file}${lang ? ` (${lang})` : ""}`,
    before ? `<before>\n${tail(before, MAX_AROUND)}\n</before>` : "",
    selected ? `<selection>\nThe code the user selected:\n${clip(region, MAX_REGION)}\n</selection>`
      : `<cursor_line>\nNothing is selected; the line the user is on:\n${clip(region, MAX_REGION)}\n</cursor_line>`,
    after ? `<after>\n${clip(after, MAX_AROUND)}\n</after>` : "",
    `Question about the ${selected ? "selection" : "code here"}:\n${clip(question, MAX_QUESTION)}`,
  ].filter(Boolean).join("\n\n");
}

// The model's reply, ready to show: trimmed; nothing → null.
function tidy(reply) {
  if (reply == null) return null;
  const s = String(reply).replace(/^\s*<answer>\s*|\s*<\/answer>\s*$/g, "").trim();
  return s || null;
}

module.exports = { SYSTEM_PROMPT, buildPrompt, tidy, MAX_QUESTION };
