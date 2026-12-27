// What the box asked before, told to the next question and to the edit, so "do what you suggested" works.
const MAX_QUESTION = 2000, MAX_ANSWER = 1500, MAX_EARLIER = 6;
const clip = (s, n) => { s = String(s ?? ""); return s.length > n ? `${s.slice(0, n)}…` : s; };

function talkNote(talk) {
  const l = (talk || []).filter((t) => t && t.q && t.a).slice(-MAX_EARLIER);
  if (!l.length) return "";
  return "Before this instruction the user asked about this code (their questions and the answers they got):\n" +
    l.map((t) => `Question: ${clip(t.q, MAX_QUESTION)}\nAnswer: ${clip(t.a, MAX_ANSWER)}`).join("\n\n") + "\n\n";
}
module.exports = { talkNote };
