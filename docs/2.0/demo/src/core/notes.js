// Notes on a line, a second look by another AI, two versions of a line: everything where Kural works on what stands in Changes. Owner: changes
import { S, didOf, repoOf, base } from "./store.js";
import * as A from "./actions.js"; import { sayWhy } from "./changes.js"; import { runCheck, CHECK } from "./checks.js"; import { gasBug, gasFix } from "./send.js"; import { hunks } from "./diff.js";
const linesOf = (t) => t.split("\n"), plural = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`, esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// ---------- notes. c.notes = [{path, k: line key, line, s: text of the line, old, t, by?}]
export function addNote(c, n) { (c.notes ||= []).push({ id: A.uid(), ...n }); }
/** a note is done: it stays at its line, with what Kural answered */
function answered(c, n, t, line = null, s = null) { const x = c.notes.find((k) => k.id === n.id); if (!x) return; x.answer = t; if (s !== null) Object.assign(x, { line, s, k: "b" + line, old: false }); }
export const dropNote = (c, n) => { c.notes = c.notes.filter((x) => x.id !== n.id); };
export const canSend = (c) => c.status !== "run" && !S.rev.run?.busy;
/** Sends all notes as one message. Kural works on them one after the other, and the files come back open. */
export function sendNotes(c) {
  const l = (c.notes || []).filter((n) => !n.sent), pid = c.project; if (!l.length || !canSend(c)) return; c.notes = l.map((n) => ({ ...n, sent: true })); if (!S.rev.look?.on) S.rev.look = null; S.rev.commit = ""; A.tick("notes"); if (c.isNew) A.name(c, "Notes on the changes");
  A.mine(c, l.map((n) => `${base(n.path)}, line ${n.line}: ${n.t}`).join("\n")); const files = [...new Set(l.map((n) => n.path))], says = [], open = [], was = c.allow; c.allow = { ...was, ...Object.fromEntries(files.map((p) => [repoOf(p), "edit"])) };   // he wrote the note on this file himself: that is his yes for this repo
  return A.work(c, [A.look(`Read ${plural(l.length, "note")}`, `Reading ${plural(l.length, "note")}`, files, 700),
    ...l.map((n) => [() => { const r = applyNote(n, pid); if (!r) { open.push(n); answered(c, n, "No answer in this demo."); return; } says.push(r.say); return [A.edit(() => Object.fromEntries(r.set)), [() => { anchor(c, n, r, pid); if (r.why) for (const [p] of r.set) sayWhy(p, r.why, pid, c); }, 0]]; }, 300]),
    [(j) => (j.f ? [...new Set(j.f.f.map(([p]) => repoOf(p)))].filter((r) => CHECK[r]).slice(0, 1).map((r) => A.test(r, CHECK[r])) : []), 0],
    [(j) => (says.length ? [A.say(says.join(" ") + (j.failed ? " One test fails now." : ""))] : []), 0],
    [(j) => { c.allow = was; const at = c.notes?.find((n) => l.some((k) => k.id === n.id)); if (j.f) S.rev.at = { path: at?.path || j.f.f[0][0], line: at?.line, n: Math.random() }; if (open.length) c.items.push(open.length === l.length || !says.length ? demoLine(c) : { k: "line", t: `${open.map((n) => `Line ${n.line} of ${base(n.path)}`).join(" and ")} stays as it is. ${demoLine(c).t}` }); }, 0]], { cost: 0.6 });
}
// where the line of a note is after the change: the changed line, or the one that took its place
function anchor(c, n, r, pid) { const L = linesOf(A.ownDiff(c, n.path).to), was = linesOf(r.set.find(([p]) => p === n.path)?.[1] || ""), now = was[r.at ?? n.line - 1] ?? "", i = now ? L.indexOf(now) : -1; answered(c, n, r.say, i >= 0 ? i + 1 : Math.min(n.line, L.length), i >= 0 ? L[i] : L[Math.min(n.line, L.length) - 1] ?? ""); }
const demoLine = (c) => { const t = c.told ? "No answer in this demo." : "This demo has no AI behind it. Things to try shows what works."; c.told = true; return { k: "line", t }; };

// What a note can do here. Real changes on the real text, or null: then nothing is pretended
const LIM = "cell-api/src/limits.js", PRE = "weld-module/weld/preflow.py", VUE = "cell-panel/src/WeldSettings.vue", ENV = "cell-deploy/.env.example";
const quoted = (t) => t.match(/[“"'‘`]([^”"'’`]{1,120})[”"'’`]/)?.[1], named = (t) => quoted(t) || t.match(/\b(?:call it|call this|name it|use|better:?|should be|make it|write|say|rename (?:it |this )?to)\s+([^\s.,!?][^.,!?]{0,60})[.!?]?$/i)?.[1]?.trim();
export function applyNote(n, pid) {
  const F = S.files[pid], f = F[n.path]; if (!f) return null; const L = linesOf(f.text), w = n.t.trim(), i = L[n.line - 1] === n.s ? n.line - 1 : L.indexOf(n.s); if (i < 0) return null; const r = change1(n, F, f, L, i, w, pid); return r && { at: i, ...r };
}
function change1(n, F, f, L, i, w, pid) {
  const s = L[i], put = (t) => L.map((x, j) => (j === i ? t : x)).join("\n"), name = `\`${base(n.path)}\``;
  // a text instead of a number, null, NaN
  if (/routes\/settings\.js$/.test(n.path) && /\b(nan|numbers?|text|string|empty|missing|null|undefined|letters?|words?|invalid)\b/i.test(w) && gasBug(pid)) return { set: [[n.path, gasFix(f.text)]], say: `Right, a text is neither below 0 nor above 5000, so it went through. ${name} answers 422 now.`, why: "Refuses a gas time that is not a number" };
  // the longest gas time, in all three repos
  const num = w.match(/(\d+(?:[.,]\d+)?)\s*(ms|milliseconds?|s|sec|seconds?)?\b/i);
  if (num && /MAX_PREFLOW_MS|gasPreflow/.test(s) && /MAX_PREFLOW_MS =/.test(F[PRE]?.text || "") && !/\b(default|start|step|min|minimum)\b/i.test(w)) {
    let ms = +num[1].replace(",", "."); if (!/^m/i.test(num[2] || "") && (num[2] || ms <= 60)) ms *= 1000; ms = Math.round(ms); if (!(ms >= 100 && ms < 60000)) return null; const set = [], to = (p, fn) => { const t = F[p]?.text; if (t && fn(t) !== t) set.push([p, fn(t)]); };
    to(PRE, (t) => t.replace(/(MAX_PREFLOW_MS = )[\d_]+/, `$1${ms}`)); to(LIM, (t) => t.replace(/(gasPreflow:.*?max: )\d+/, `$1${ms}`)); to("cell-api/src/routes/settings.js", (t) => t.replace(/(gasPreflowMs must be 0 to )\d+/, `$1${ms}`)); to(VUE, (t) => t.replace(/(settings\.gasPreflow"[^\n]*?:max=")[\d.]+/, `$1${ms / 1000}`)); set.sort((a, b) => (b[0] === n.path) - (a[0] === n.path));
    return set.length ? { set, say: `The longest gas time is ${ms / 1000} seconds now, the same in the module, the API and the panel.`, why: `At most ${ms / 1000} seconds` } : null;
  }
  // a line that nobody needs
  if (/^(please )?(remove|delete|drop|take (it|this) out|get rid)\b|not needed|(don.?t|do not) need/i.test(w) && !n.old) {
    const open = (t) => [...t].reduce((a, x) => a + ("([{".includes(x) ? 1 : ")]}".includes(x) ? -1 : 0), 0), deep = (x) => x.match(/^\s*/)[0].length, prev = L.slice(0, i).reverse().find((x) => x.trim()) || "", next = L.slice(i + 1).find((x) => x.trim()) || ""; if (open(s) || /:\s*$/.test(prev) && deep(next) < deep(s) && /\.py$/.test(n.path) || /:\s*$/.test(s) && /\.py$/.test(n.path)) return null; let t = L.filter((_, j) => j !== i).join("\n"); if (/\.json$/.test(n.path)) { t = t.replace(/,(\s*\n\s*})/, "$1"); try { JSON.parse(t); } catch { return null; } } return { set: [[n.path, t]], say: `Line ${i + 1} of ${name} is gone.` };
  }
  // a text in a language file
  const js = /\.json$/.test(n.path) && s.match(/^(\s*"[^"]+"\s*:\s*")((?:[^"\\]|\\.)*)("\s*,?\s*)$/); if (js) { const v = named(w); return v ? { set: [[n.path, put(js[1] + v.replace(/"/g, '\\"') + js[3])]], say: `“${v}” instead of “${js[2]}” in ${name}.` } : null; }
  // a better error message
  if (/raise \w+\("/.test(s) || /error: ["`]/.test(s)) {
    const q = quoted(w); if (q) return { set: [[n.path, put(s.replace(/(raise \w+\(|error: )(["`]).*?\2/, (_, a) => `${a}${JSON.stringify(q)}`))]], say: `The message is “${q}” now.` };
    if (/ValueError\("gas_preflow_ms out of range"\)/.test(s) && /which|what|value|clear|message|better|say|show|help|limit|range|number/i.test(w)) return { set: [[n.path, put(s.replace(/ValueError\(.*\)/, 'ValueError(f"gas_preflow_ms must be 0 to {MAX_PREFLOW_MS}, not {self.gas_preflow_ms}")'))]], say: "The message names the limit and the wrong value now.", why: "The message names the wrong value" };
    const g = s.match(/error: "(\w+) must be (\d+) to (\d+)"/), k = g && (/gas/i.test(g[1]) ? "gasPreflow" : "wireSpeed"); if (g && /limits|hard|constant|number|5000|18|same|twice|template/i.test(w)) return { set: [[n.path, put(s.replace(/"[^"]*"/, "`" + g[1] + " must be ${limits." + k + ".min} to ${limits." + k + ".max}`"))]], say: "The message takes the numbers from `limits.js` now, so they can’t differ." };
  }
  // another name
  const two = w.match(/\brename [`“"']?([A-Za-z_]\w*)[`”"']? (?:to|into) [`“"']?([A-Za-z_]\w*)/i), one = !two && w.match(/\b(?:better name:?|call (?:it|this)|name (?:it|this)|rename (?:it |this )?to)\s+[`“"']?([A-Za-z_]\w*)[`”"']?[.!]?$/i), from = two?.[1] || s.match(/^\s*(?:export\s+)?(?:const|let|var|def|function|class)?\s*([A-Za-z_]\w*)\s*(?:=|\()/)?.[1], to = two?.[2] || one?.[1];
  if (to && from && from !== to && new RegExp(`\\b${esc(from)}\\b`).test(f.text)) { const re = new RegExp(`(?<![\\w$])${esc(from)}(?![\\w$])`, "g"), l = Object.keys(F).filter((p) => repoOf(p) === repoOf(n.path) && re.test(F[p].text) && !(re.lastIndex = 0)); return { set: [n.path, ...l.filter((p) => p !== n.path)].map((p) => [p, F[p].text.replace(re, to)]), say: `\`${from}\` is \`${to}\` now${l.length > 1 ? `, in ${l.length} files` : ""}.` }; }
  // one number in the line, one in the note
  const nums = s.match(/(?<![\w#.])\d+(?:\.\d+)?/g); if (num && nums?.length === 1 && w.match(/\d+(?:[.,]\d+)?/g).length === 1 && nums[0] !== num[1]) return { set: [[n.path, put(s.replace(/(?<![\w#.])\d+(?:\.\d+)?/, num[1].replace(",", ".")))]], say: `${num[1]} instead of ${nums[0]} in line ${i + 1} of ${name}.` };
  return null;
}

// ---------- let another AI look. It writes notes, he decides. Each finding is read from the text, so it is true
const FIND = [
  { p: "cell-api/src/routes/settings.js", re: /if \(ms < limits\.gasPreflow/, t: "A text instead of a number gets through here: it is neither below 0 nor above 5000." },
  { p: PRE, re: /raise ValueError\("gas_preflow_ms out of range"\)/, deep: true, t: "The message should say which value was wrong." },
  { p: "cell-api/src/routes/settings.js", re: /error: "gasPreflowMs must be 0 to \d+"/, deep: true, t: "Take the numbers from limits, so they can’t differ." },
  { re: /^\s*(console\.log|print|debugger)\b/, t: "Was this only for a test? Then remove it." }, { re: /\b(TODO|FIXME)\b/, deep: true, t: "There is still something to do here." },
];
// the same limit in three repos, and one of them is different: from the files as they are now
function apart(c, pid) { const F = S.files[pid], n = (p, re) => +(F[p]?.text.match(re)?.[1].replace(/_/g, "") || 0), a = n(PRE, /MAX_PREFLOW_MS = ([\d_]+)/), b = n(LIM, /gasPreflow:.*?max: (\d+)/), d = n(VUE, /settings\.gasPreflow"[^\n]*?:max="([\d.]+)"/) * 1000; return !a || !b ? null : a !== b ? { p: LIM, re: /gasPreflow:/, t: `The module allows ${a} ms, this says ${b}.` } : d && d !== a ? { p: VUE, re: /settings\.gasPreflow"/, t: `The module allows ${a} ms, the panel goes to ${d} ms.` } : null; }
export async function lookAgain(c, deep = false) {
  const pid = c.project, l = didOf(c); if (!l.length || !canSend(c) || S.rev.look?.on) return; const by = c.model && !/Opus/.test(c.model) ? "Opus 5.6" : "Sonnet 5.6", me = (S.rev.look = { chat: c.id, on: true, by, deep, n: 0 }), look = S.rev.look; A.tick("look");
  await A.sleep(deep ? 5200 : 2600); if (S.rev.look !== look) return; const own = S.projects.find((p) => p.id === pid)?.own; let n = 0;
  const two = apart(c, pid); for (const p of didOf(c)) for (const h of hunks(A.ownDiff(c, p).from, A.ownDiff(c, p).to, 0)) if (h.t === "+") { const x = (two && two.p === p && two.re.test(h.s) ? two : null) || FIND.find((x) => (!x.p || x.p === p) && (deep || !x.deep) && x.re.test(h.s)); if (x && !(c.notes || []).some((k) => k.path === p && k.s === h.s)) { addNote(c, { path: p, k: "b" + h.b, line: h.b, s: h.s, old: false, t: x.t, by }); n++; if (n === 1) S.rev.at = { path: p, n: Math.random(), line: h.b }; } }
  Object.assign(look, { on: false, n, own: own && !n });
}

// ---------- two agents changed the same line. S.split.clash = {path, line, pid, chat, a: {name, text}, b: {name, text}, done}. which: "a" | "b" | "both" | "hand" with his own text
// The checks run when it is solved, that is the work of agents.js
export function solveClash(which, text = "") {
  const x = S.split?.clash, pid = x?.pid || S.projectId, c = x && (S.chats.find((k) => k.id === x.chat) || S.chats.find((k) => k.did?.includes(x.path))), f = x && S.files[pid]?.[x.path]; if (!f || x.done) return;
  const now = which === "hand" ? text : which === "both" ? x.a.text + "\n" + x.b.text : x[which].text, L = f.text.split("\n"), line = x.line; L.splice(line - 1, 1, ...now.replace(/\n$/, "").split("\n")); x.done = which; A.change(x.path, L.join("\n"), c, pid);
  if (which !== "hand") sayWhy(x.path, which === "both" ? `Line ${line} from both agents` : `Line ${line} from ${x[which].name}`, pid, c); A.tick("clash"); if (!c?.split) runCheck(repoOf(x.path), pid);
}
