// From what he said to a file, a function or a project: "free flow" -> preflow.py, "gas valve" -> gas_valve, "gas preflow" -> GasPreflow.
// Only letters and sounds are compared, on this computer. Everything here is pure: rank() gives a score, choose() says what to do with it.

/** "GasPreflow.test.js" -> ["gas", "preflow", "test"], ext "js". Numbers are words of their own. */
const LEAD = /^(?:the|a|my|our|this)\s+(?=\S)/;
const split = (s) => String(s).replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2").replace(/([A-Za-z])(\d)/g, "$1 $2").replace(/(\d)([A-Za-z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
const EXT = { pie: "py", pi: "py", python: "py", "p y": "py", "t s": "ts", "j s": "js", "t s x": "tsx", "j s x": "jsx", typescript: "ts", javascript: "js", view: "vue", jason: "json", markdown: "md", "m d": "md", yammel: "yaml", "y m l": "yml", "c s s": "css", "h t m l": "html", "c p p": "cpp", text: "txt", "s h": "sh", shell: "sh" };
const KNOWN = /^(py|js|mjs|cjs|ts|tsx|jsx|vue|json|md|css|scss|html|htm|c|h|cc|cpp|hpp|cs|rs|go|java|kt|rb|php|sh|bash|yaml|yml|toml|ini|cfg|conf|txt|log|lock|sql|svg|png|xml|csv|lua|swift|svelte|launch|urdf|xacro|ipynb)$/;
const ENDS = /^(yaml|yml|yammel|python|json|jason|markdown|typescript|javascript|vue|view|shell|toml|css|html|cpp|text|py|pie|js|ts|md|sh)$/, like = (e) => (e === "yml" ? "yaml" : e);       // said without the dot: "docker build yaml"
const DIGIT = { zero: "0", one: "1", two: "2", three: "3", four: "4", five: "5", six: "6", seven: "7", eight: "8", nine: "9", ten: "10" };

/** What he said about a name: its words and, when he said one, the ending ("app dot t s" -> ["app"], "ts"). */
function spoken(text) {
  let t = String(text).toLowerCase().replace(/[“”"'’`]/g, "").trim().replace(LEAD, ""), ext = ""; const m = /^(.*?\S)\s*(?:\.|\bdot\b|\bpoint\b)\s*([a-z]+(?:[ .-][a-z]\b\.?)*)$/.exec(t);
  if (m) { const e = m[2].replace(/[ .-]+/g, " ").trim(), k = EXT[e] || e.replace(/ /g, ""); if (KNOWN.test(k)) { ext = k; t = m[1]; } }
  const last = !ext && /^(.+?) (\S+)$/.exec(t); if (last && ENDS.test(last[2])) return { words: digits(t), ext, soft: { words: digits(last[1]), ext: EXT[last[2]] || last[2] } };
  return { words: digits(t), ext };
}
const digits = (t) => split(t.replace(/\b(dot|underscore|dash|hyphen|slash|point)\b/g, " ")).map((w) => DIGIT[w] || w);
/** How a word sounds, roughly: "preflow" and "pre flow" alike, "f" = "ph", "k" = "c" = "q", soft vowels gone. */
const sound = (s) => s.replace(/ph/g, "f").replace(/gh(?=t|$)/g, "").replace(/^kn/, "n").replace(/^wr/, "r").replace(/c(?=[eiy])/g, "s").replace(/ck|q|c/g, "k").replace(/x/g, "ks").replace(/z/g, "s").replace(/[bfv]/g, "p").replace(/d/g, "t").replace(/g(?=[eiy])/g, "j").replace(/wh/g, "w").replace(/(.)\1+/g, "$1").replace(/(?!^)[aeiouyhw]+/g, "").replace(/^[aeiou]/, "a");
/** Letters to change, add, take away or swap. */
function steps(a, b) {
  let p2 = [], p = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) { const r = [i]; for (let j = 1; j <= b.length; j++) { r[j] = Math.min(p[j] + 1, r[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) r[j] = Math.min(r[j], p2[j - 2] + 1); } p2 = p; p = r; }
  return p[b.length];
}
const alike = (a, b) => (a || b ? 1 - steps(a, b) / Math.max(a.length, b.length) : 0);

const stem = (w) => (w.length > 3 ? w.replace(/(?<!s)s$/, "") : w);
const COUNT = new Int16Array(128);
/** Letters two words share, of the longer one: they can't be more alike than that. Fast, so that 100,000 files are no wait. */
function shared(a, b) { let n = 0; for (let i = 0; i < a.length; i++) COUNT[a.charCodeAt(i) & 127]++; for (let i = 0; i < b.length; i++) if (COUNT[b.charCodeAt(i) & 127]-- > 0) n++; COUNT.fill(0); return n / Math.max(a.length, b.length); }

/** 0 to 1: how well his words fit a name's words. 1: the same letters. */
function fit(said, name) {
  const a = said.join(""), b = name.join(""); if (!a || !b) return 0; if (a === b) return 1;
  // whole words of the name, in his order: "valve" for gas_valve, "gas" and "valve" for gas_valve_open
  let k = 0; for (const w of name) if (k < said.length && w === said[k]) k++; let best = k === said.length ? 0.93 - 0.06 * Math.min(4, name.length - said.length) : 0;
  // the same words in another order: "where the gas valve opens" for open_gas_valve
  if (!best && said.length > 1 && said.length <= name.length) { const left = name.map(stem); if (said.every((w) => { const i = left.indexOf(stem(w)); if (i >= 0) left[i] = ""; return i >= 0; })) best = 0.86 - 0.06 * Math.min(3, name.length - said.length); }
  if (!best && a.length >= 4 && b.includes(a)) best = 0.8 - 0.25 * (1 - a.length / b.length);
  if (shared(a, b) * 0.62 + 0.33 < Math.max(0.55, best)) return best; const s = alike(a, b), q = alike(sound(a), sound(b)); return Math.max(best, a.length < 4 ? (s >= 0.99 ? s : 0) : Math.min(0.92, s * 0.62 + q * 0.33));
}
/** cands: [{t: the name, more?: 0-0.06 for what is open, recent or his own, ext?, ...}]. The best first, each with its score. */
function rank(text, cands) {
  const { words, ext, soft } = spoken(text), out = [];
  for (const c of cands) {
    const base = c.words || split(c.t), cut = c.ext && base.length > 1 ? base.slice(0, -1) : base; let s = fit(words, cut); if (c.ext && base.length > 1) s = Math.max(s, fit(words, base) * 0.99);
    if (ext && c.ext !== undefined) s = like(c.ext) === like(ext) ? Math.min(1, s + 0.04) : s * 0.75; if (soft && c.ext && like(c.ext) === like(soft.ext)) s = Math.max(s, Math.min(1, fit(soft.words, cut) + 0.04)); if (s >= 0.55) out.push({ ...c, score: s + (c.more || 0) });
  }
  return out.sort((a, b) => b.score - a.score);
}
/** Names with something of what he said in them, the most first: candidates for Claude's quick model, no answer. */
const EMPTY = new Set("the and that this with for from into open show file find take please thing where line want see look you can are was".split(" "));
function near(text, cands, most = 25) {
  const w = digits(text).filter((x) => x.length > 2 && !EMPTY.has(x)), all = [...w, ...w.slice(1).map((x, i) => w[i] + x)], out = [];
  for (const c of cands) { let s = 0; for (const x of all) { let b = 0; for (const n of c.words) if (n.length > 2 && (n === x || shared(x, n) >= 0.7)) b = Math.max(b, n === x ? 1 : Math.max(alike(x, n), alike(sound(x), sound(n)) * 0.9)); if (b >= 0.7) s += b; } if (s) out.push({ c, s: s - c.words.length / 100 }); }
  return out.sort((a, b) => b.s - a.s).slice(0, most).map((x) => x.c);
}
const SURE = 0.72, NEAR = 0.07;
/** {one} when it is clear, {many: at most five} when several fit, {} when nothing does. Never a guess: a close second is asked about. */
function choose(l) {
  if (!l.length || l[0].score < SURE) return {}; const near = l.filter((x) => l[0].score - x.score < NEAR); return near.length === 1 ? { one: l[0] } : { many: near.slice(0, 5) };
}
/** Files he may name, as he says them ("gas valve"): what Whisper is told to expect. Those beside the open one first, then those nearest to the project's root. */
function expect(files, now = "", most = 25) {
  const dir = (p) => p.slice(0, p.lastIndexOf("/") + 1), here = dir(now), out = new Set();
  for (const p of files.filter((x) => !/(^|\/)\.(?!github)|\.(lock|log|svg|png|jpe?g|gif|ico|map|csv)$|(^|\/)(node_modules|dist|build|vendor)\//.test(x)).map((x) => ({ x, d: dir(x) === here ? 0 : x.split("/").length })).sort((a, b) => a.d - b.d)) { const t = split(p.x.split("/").pop().replace(/\.\w+$/, "")).join(" "); if (t.length > 2 && !/^(init|index|package|changelog|licen[sc]e)$/.test(t)) out.add(t); if (out.size >= most) break; }
  return [...out];
}
module.exports = { expect, split, spoken, sound, fit, rank, near, choose };
