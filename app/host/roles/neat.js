// A role as Kural keeps it, whoever wrote it: he, the light model, a file of a project or Kural 1.3.
const SIGNS = ["person", "telescope", "search", "eye", "law", "mortar", "shield", "beaker", "pencil", "book", "bulb", "bug", "tools", "gear", "robot", "circuit", "database", "graph", "terminal", "globe", "paint", "megaphone", "comment", "people", "checklist", "compass", "target", "calendar", "package", "bolt", "heart", "smiley"];
const COLORS = 6, MAX = { name: 30, does: 120, instructions: 8000 };
/** Letters nobody sees (Unicode's tags, direction marks, zero width) could say to the AI what he can't read in the box he says yes to. The joiners stay: scripts and signs need them. */
const seen = (t) => String(t ?? "").replace(/[\u200b\u200e\u200f\u202a-\u202e\u2060-\u206f\ufeff\ufff9-\ufffb\u{e0000}-\u{e0fff}]/gu, "");
const line = (t, n) => { const s = seen(t).replace(/[\u0000-\u001f\u007f\s]+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1).trim()}…` : s; };
/** No other fields, no other values. A role says how to work, never what may be done. */
function neat(r = {}) {
  const n = { name: line(r.name, MAX.name), sign: SIGNS.includes(r.sign) ? r.sign : "person", color: Number.isInteger(r.color) && r.color >= 1 && r.color <= COLORS ? r.color : 1, does: line(r.does, MAX.does), instructions: seen(r.instructions).replace(/\r\n?/g, "\n").replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, "").trim().slice(0, MAX.instructions) };
  if (typeof r.model === "string" && /^[\w.[\]:-]{1,80}$/.test(r.model)) n.model = r.model; return n;
}
/** Up to alpha.6 a role could say what it may do and how long it thinks. Neither is read any more; "Changes nothing" stays as words. */
const QUIET = "Change nothing: only read and report.";
const quiet = (t) => (String(t || "").includes(QUIET) ? t : `${String(t || "").slice(0, MAX.instructions - QUIET.length - 2).trim()}\n\n${QUIET}`.trim());
const unmoded = ({ mode, effort, ...r }) => (mode === "plan" ? { ...r, instructions: quiet(r.instructions) } : r);
const same = (a, b) => String(a || "").trim().toLowerCase() === String(b || "").trim().toLowerCase();
/** `name`, or "name 2" when somebody has it already. */
function free(name, taken) { let n = name; for (let i = 2; taken.some((t) => same(t, n)); i++) n = `${name.slice(0, MAX.name - 3).trim()} ${i}`; return n; }
/** A sign for a role that came without one, from its words. */
const HINTS = [["bug", /\bbug|debug|fault/], ["shield", /secur|audit|safe/], ["beaker", /\btest|\bqa\b/], ["law", /review|critic|lawyer|legal|judge/], ["mortar", /teach|learn|tutor|coach|explain/], ["pencil", /writ|text|copy|editor|docs?\b/], ["paint", /design|\bui\b|\bux\b|colou?r|layout/], ["database", /data|sql/], ["graph", /analys|statist|market|sales|financ|tax/], ["robot", /robot|machine|plc/], ["circuit", /electr|hardware|embedded/], ["people", /manager|team|\bpm\b/], ["telescope", /explor|research/], ["globe", /translat|language/], ["bulb", /idea|brainstorm|creativ/], ["tools", /engineer|build|develop|program/]];
const signFor = (t) => HINTS.find(([, re]) => re.test(String(t).toLowerCase()))?.[0] || "person";
/** Made up on the spot, from a few words: "a tax lawyer" -> Tax lawyer. null: that says nothing. */
function madeUp(words) {
  const w = line(words, 400), bare = w.replace(/^(?:an?|the|as|one)\s+/i, "").replace(/[.\s]+$/, ""); if (!/\p{L}{2}/u.test(bare)) return null; const short = bare.split(/[,;:.(]| (?:who|that|which) /)[0].trim() || bare; let name = short;
  // too long for a name: whole words, and none at the end that hangs in the air
  if (name.length > MAX.name) { const cut = name.slice(0, MAX.name + 1).replace(/\s+\S*$/, "").replace(/(?:\s+(?:an?|the|of|for|from|with|and|or|in|on|to|at|by|about|my|our|their))+$/i, ""); name = line(cut, MAX.name); }
  let h = 0; for (const c of name.toLowerCase()) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return { id: "", ...neat({ name: name[0].toUpperCase() + name.slice(1), sign: signFor(w), color: 1 + (h % COLORS), does: "", instructions: `Your role in one line: ${w}.\nWork and answer as somebody who has done this for many years: with the questions, the care and the words of that trade. Put first what such a person would see first. Say plainly where your knowledge ends and a real one must be asked.` }) };
}
module.exports = { SIGNS, COLORS, MAX, QUIET, quiet, unmoded, neat, same, free, signFor, madeUp };
