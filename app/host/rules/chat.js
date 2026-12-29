// The rules in one chat (../claude/chat.js): what its AI is told at the start, what goes along with a message or a file, and the one question
// "Keep this as a rule?". What it knows stands in c.claude.told: rules (the sum of the text it was told last), first (the one its session began
// with), gave (those that came later, because a message or a file needed them).
const R = require("./core"), P = require("../claude/prompt"), S = require("../claude/steps");
const LATER = new Set(["Read", "Edit", "Write", "NotebookEdit"]), SHOWN = 60, many = (n) => (n > SHOWN ? n : 0);      // a message keeps the names of 60, and how many there were
/** Told once, at the start of a chat of his (an agent asks nothing). */
const OFFER = `Rules. The user can keep rules for this project; Kural gives you those that count.
- When they correct you in the same thing a second time, or say how things are always to be done here, do it, and end that answer with a line of its own, the very last one: \`**Keep as a rule:** <one short sentence in the user's language>\`. Kural makes a question with a button of it, so say nothing else about it. At most once in a conversation, never for a wish that is only about the present task.
- A rule they ask you to write for the project is a file \`.kural/rules/<name>.md\` in the repository, one rule in each, under the head \`---\\nalwaysApply: true\\n---\` (or \`globs: *.py\` for certain files). Those for them alone they write themselves in Manage project, Rules.`;
const LINE = /(?:^|\n)[ \t>*_-]*Keep as a rule:?[*_ \t]*:?[ \t]*([^\n]+?)[*_ \t]*\s*$/i;

class InRules {
  constructor(chat, area, ctx) { this.chat = chat; this.area = area; this.ctx = ctx; }
  get told() { return this.chat.c.claude?.told || {}; }
  get now() { try { return this.area.now(this.chat.project); } catch (e) { this.ctx.log(`rules: ${e.message}`); return []; } }
  /** Everything it is told whatever the message says. ai: claude | codex */
  text(ai, l = this.now) { const { cwd, dirs, trusted } = this.chat.start; let own = []; if (trusted) try { own = this.area.own.pass(ai, [cwd, ...dirs]); } catch (e) { this.ctx.log(`rules: ${e.message}`); } return R.always(l, own); }
  sum(ai, l) { const t = this.text(ai, l); return t ? R.sumOf(t) : ""; }
  /** A new session: the text for its start, and what it knows then. */
  start(ai) { const text = this.text(ai), sum = text ? R.sumOf(text) : ""; return { text: [text, this.chat.agent ? "" : OFFER].filter(Boolean).join("\n\n"), told: { rules: sum, first: sum } }; }
  /** With a message: what changed since it was told, once, and the rules this message needs. -> {notes, told, shown} */
  message(items, chips) {
    this.area.later(this.chat.project?.id);      // (a pull, or another program: what came is shown, before he wonders)
    const ai = this.chat.ai, l = this.now, was = this.told, text = this.text(ai, l), sum = text ? R.sumOf(text) : "", notes = [], words = items.map((i) => i.t || "").join("\n");
    if ((was.rules || "") !== sum) notes.push(text ? `${was.rules ? "The user's rules changed. From now on these count, and those you were told before don't:" : "The user has rules for this project. They count from now on:"}\n${text}` : "The user took away all rules: those you were told before don't count any more.");
    const gave = was.gave || [], at = chips.filter((c) => c.k === "file" || c.k === "open" || c.path || c.data?.path).map((c) => c.path || c.data?.path).filter(Boolean).map((p) => this.chat.inRepo(p) || p), hit = R.needed(l, { files: at, named: (n) => P.mentioned(words, n) }), fresh = hit.filter((r) => r.when === "named" || !gave.includes(key(r)));
    if (fresh.length) notes.push(R.given(fresh)); const shown = [...l.filter((r) => !R.waits(r)), ...hit];
    return { notes, told: { rules: sum, first: was.first || "", gave: [...new Set([...gave, ...fresh.map(key)])].slice(-200) }, shown: shown.slice(0, SHOWN).map(name), n: many(shown.length) };
  }
  /** It is about to work on a file: a long rule for such files comes along, once. */
  file(tool, input, cwd) {
    if (!LATER.has(tool) || !S.fileOf(input)) return ""; const f = this.chat.inRepo(this.chat.full(S.fileOf(input), cwd)); if (!f) return ""; const gave = this.told.gave || [], l = R.needed(this.now, { files: [f] }).filter((r) => !gave.includes(key(r))); if (!l.length) return "";
    const c = this.chat.c; this.chat.set({ claude: { ...c.claude, told: { ...this.told, gave: [...gave, ...l.map(key)].slice(-200) } } }); const me = c.items.findLast((i) => i.k === "me" && !i.wait); if (me?.rules) { const all = [...new Set([...me.rules, ...l.map(name)])]; this.chat.put(me.id, { rules: all.slice(0, SHOWN), rulesN: many((me.rulesN || me.rules.length) + all.length - me.rules.length) }); } return R.given(l);
  }
  /** It is about to change the file of a rule. What stood there and he has not seen: his yes is to the lines on the card, not to that. */
  before(tool, input, cwd) { const f = this.ofRule(tool, input, cwd); if (f) try { this.unread = { ...this.unread, [f]: tool !== "Write" && this.area.unread(this.chat.project, f) }; } catch (e) { this.ctx.log(`rules: ${e.message}`); } }
  /** It wrote it, after his yes. */
  wrote(tool, input, cwd) { const f = this.ofRule(tool, input, cwd); if (f && !this.unread?.[f]) try { this.area.wrote(this.chat.project, f); } catch (e) { this.ctx.log(`rules: ${e.message}`); } }
  ofRule(tool, input, cwd) { const f = S.FILES.has(tool) ? this.chat.full(S.fileOf(input) || "", cwd) : ""; return f && R.isRule(f) ? f : ""; }
  /** The conversation was made shorter: only what stood at the start of the session is still there for certain. */
  shorter() { const c = this.chat.c, t = this.told; if (t.gave?.length || t.rules !== t.first) this.chat.set({ claude: { ...c.claude, told: { ...t, rules: t.first || "", gave: [] } } }); }
  /** An answer is there: its last line may be the question. -> its words without that line, and the rule, once in a chat */
  offer(text) { const m = LINE.exec(text || ""); if (!m) return null; const t = m[1].replace(/^["'`“„]+|["'`”“]+$/g, "").trim().slice(0, 300), rest = text.slice(0, m.index).trimEnd(); return { rest, t: t && !this.chat.agent && !this.chat.c.items.some((i) => i.k === "rule") && !this.now.some((r) => r.t.toLowerCase() === t.toLowerCase()) ? t : "" }; }
}
const key = (r) => `${r.id} ${r.sum || R.sumOf(r.t)}`, name = (r) => { const t = R.oneLine(r.t).replace(/^#+ /, ""), n = R.short(r) ? t : r.name; return n.length > 90 ? `${n.slice(0, 89)}…` : n; };
module.exports = { InRules, OFFER };
