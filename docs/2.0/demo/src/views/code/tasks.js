// Ctrl K: the bigger changes it knows without an AI. It reads the code (which function, which class, which numbers) and writes the lines: a check, a limit, a docstring,
// type hints, ValueError, a new name. Works on the sample files and on his own Python and JavaScript. words.js has the small ones. Owner: code-edit
import { base } from "../../core/store.js";
import { STORY } from "../../data/files.js";
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 }, NUMBER = /_ms$|_s$|^(n|count|size|speed|width|height|length|ms|seconds|m_per_min)$|speed$/i;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), pad = (s) => (s || "").match(/^\s*/)[0];
const human = (n) => { const s = n.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/_/g, " ").trim().toLowerCase(); return s ? s[0].toUpperCase() + s.slice(1) : s; };
const DOCS = { PreflowSettings: "The times of the gas step, in milliseconds.", Preflow: "Lets the gas flow before the arc starts.", WeldCycle: "Runs one seam from gas to crater fill.", Phase: "The steps of one weld cycle.", State: "One step of the weld cycle: its name and when it started.", FakeBus: "Writes down what a real cell would get.", enter: "Open the gas valve and remember the time.", update: "Tell which phase comes next.", start: "Start the seam with the gas.", tick: "Go one step on. Runs in every cycle of the controller.", stop: "Switch the arc off, close the gas valve.", gas_valve: "Open or close the gas valve.", arc: "Switch the arc on or off.", wire_speed: "Set the wire feeder, in metres per minute.", write: "Write one signal to the bus.", signals: "A pretended cell for the tests.", read_profile: "Read one height profile, in millimetres.", read: "Read n bytes.", set: "Send one value to the weld module." };
const GUESS = { signals: "Signals", settings: "PreflowSettings", bus: "object", name: "str", path: "str", text: "str", host: "str", key: "str", port: "Port", value: "object", on: "bool", open: "bool", n: "int", i: "int", m_per_min: "float" };
const hint = (n) => GUESS[n] || (/_ms$|count$|size$/.test(n) ? "int" : /^(is|has)_/.test(n) ? "bool" : /_s$|speed$|ratio$/.test(n) ? "float" : "object");
const PY = /^(\s*)(?:async\s+)?(def|class)\s+(\w+)(?:\((.*)\))?(\s*->\s*[^:]+)?\s*:\s*$/, JS = /^(\s*)(?:export\s+)?(?:default\s+)?(?:async\s+)?(?:(function|class)\s+([\w$]+)|(?!(?:if|for|while|switch|catch|return)\b)([\w$]+)(?=\s*\([^)]*\)\s*\{))(?:\s*\((.*?)\))?.*\{\s*$/;

/** w: his words, t: the same in small letters, from/to: lines from 1. Gives {text, say}, {err}, or null when it does not know. */
export function tasks(w, t, { path, text, from, to, sel }) {
  const nl = text.includes("\r\n") ? "\r\n" : "\n", all = text.split(/\r?\n/), L = all.slice(from - 1, to), py = /\.pyi?$/.test(path), js = /\.([mc]?[jt]sx?|vue)$/.test(path), step = py ? "    " : "  ";
  const give = (l, say) => { const r = l.join(nl); return r === text ? { err: "That changes nothing here." } : { text: r, say }; }, put = (at, lines, say) => give([...all.slice(0, at), ...lines, ...all.slice(at)], say);
  // ---- the functions and classes in these lines, or the one around them
  const read = (i) => { const m = (py ? PY : JS).exec(all[i] || ""); return m && { i, ind: m[1], cls: m[2] === "class", n: m[3] || (py ? "" : m[4]), args: (py ? m[4] : m[5]) || "", ret: (py && m[5]) || "" }; };
  const defs = []; for (let i = from - 1; i < to; i++) { const d = read(i); if (d) defs.push(d); }
  const deep = pad(L.find((x) => x.trim()) || "").length, around = (cls) => { for (let i = from - 1; i >= 0; i--) { const d = read(i); if (d && d.ind.length < deep && (cls === undefined || d.cls === cls)) return d; } return null; };
  const d0 = defs[0] || around(), end = (d) => { let e = d.i + 1; for (let i = d.i + 1; i < all.length; i++) { if (!all[i].trim()) continue; if (pad(all[i]).length <= d.ind.length) break; e = i + 1; } return e; };
  const body = (d) => { let i = d.i + 1; if (/^\s*"""/.test(all[i] || "")) { if (!/""".*"""\s*$/.test(all[i])) do i++; while (i < all.length && !/"""\s*$/.test(all[i])); i++; } return i; };
  const nums = (d) => d.args.split(",").map((x) => x.trim()).filter((x) => /:\s*(int|float|number)\b/.test(x) || (!/:/.test(x) && NUMBER.test(x.split("=")[0].trim()))).map((x) => x.split(/[:=]/)[0].trim()).filter(Boolean);
  const fields = (d) => { const o = []; for (let i = d.i + 1; i < end(d); i++) { const m = /^\s+(\w+)\s*:\s*(int|float)\b/.exec(all[i]); if (m) o.push({ n: m[1], i }); else if (/^\s*def /.test(all[i])) break; } return o; };
  const thrown = (k) => (js && k === "ValueError" ? "RangeError" : k);
  // a check in the class or the function that these lines belong to. test(name) = the condition for "no"
  function guard(test, kind, say) {
    if (py) {
      const c = defs.find((x) => x.cls) || (!defs.length && around(true)), f = c ? fields(c) : [], fn = defs.find((x) => !x.cls && nums(x).length) || (!defs.length && around(false)), inFn = fn && nums(fn).length;
      if (f.length && (defs[0]?.cls || !inFn)) {
        const x = f.find((y) => y.i >= from - 1 && y.i < to) || f[0], ind = c.ind + step, post = all.findIndex((l, i) => i > c.i && i < end(c) && /def __post_init__/.test(l)), l = [ind + step + `if ${test("self." + x.n)}:`, ind + step + step + `raise ${kind}("${x.n} ${say}")`];
        if (post < 0) return put(f.at(-1).i + 1, ["", ind + "def __post_init__(self) -> None:", ...l], "Check added"); const i = all.findIndex((y, k) => k > post && k < end(c) && y.includes("self." + x.n) && /<|>/.test(y)); return i > 0 ? { err: `Line ${i + 1} checks that already.` } : put(post + 1, l, "Check added");
      }
      if (!inFn) return { err: "There is no number to check in these lines." }; const x = nums(fn)[0], ind = fn.ind + step, i = all.findIndex((y, k) => k > fn.i && k < end(fn) && new RegExp(`\\bif .*\\b${x}\\b.*[<>]`).test(y)); return i > 0 ? { err: `Line ${i + 1} checks that already.` } : put(body(fn), [ind + `if ${test(x)}:`, ind + step + `raise ${kind}("${x} ${say}")`], "Check added");
    }
    if (!js) return { err: "There is no number to check in these lines." }; const NR = /\b(?:const|let)\s+([\w$]+)\s*=\s*(?:Number|parseInt|parseFloat)\(/, i = all.findIndex((x, k) => k >= Math.max(0, from - 4) && k < to + 3 && NR.test(x));
    if (i >= 0) { const x = NR.exec(all[i])[1], ind = pad(all[i]), res = all.slice(Math.max(0, i - 6), i).some((y) => /\bres\b/.test(y)), key = /req\.body\.([\w$]+)/.exec(all[i])?.[1] || x; if (all.slice(i, i + 3).some((y) => y.includes(test(x)))) return { err: "There is such a check already." }; return put(i + 1, [ind + `if (${test(x)}) {`, ind + step + (res ? `return res.status(422).json({ error: "${key} ${say}" });` : `throw new ${thrown(kind)}("${key} ${say}");`), ind + "}"], "Check added"); }
    const d = defs.find((x) => nums(x).length) || (d0 && nums(d0).length && d0); return d ? put(d.i + 1, [d.ind + step + `if (${test(nums(d)[0])}) {`, d.ind + step + step + `throw new ${thrown(kind)}("${nums(d)[0]} ${say}");`, d.ind + step + "}"], "Check added") : { err: "There is no number to check in these lines." };
  }
  const kind = /\b([A-Z]\w*(?:Error|Exception))\b/.exec(w)?.[1] || "ValueError"; let m;

  // ---- only for the sample files: the gas step waits, the time that is left, two tests
  if (/\bpreflow\.py$/.test(path) && !/test_/.test(path)) {
    if (/remaining|time (that is )?left/.test(t)) { const c = around(true) || defs.find((x) => x.cls) || read(all.findIndex((x) => /^class Preflow\(/.test(x))); return /def remaining_ms/.test(text) ? { err: "remaining_ms is there already." } : c && put(end(c), ["", "    def remaining_ms(self, now_ms: int) -> int:", "        elapsed = now_ms - self.started_ms", "        return max(0, self.settings.gas_preflow_ms - elapsed)"], "remaining_ms added"); }
    if (/\bwaits?\b|long enough|use the (gas )?time/.test(t)) { const i = all.findIndex((x) => /def update\(/.test(x)); if (i < 0) return null; if (/elapsed/.test(all.slice(i, end(read(i))).join())) return { err: "It waits for the gas already." }; const s = STORY["weld-module/weld/preflow.py"].split("\n"), k = s.findIndex((x) => /def update\(/.test(x)); return give([...all.slice(0, i + 1), ...s.slice(k + 1, k + 5), ...all.slice(end(read(i)))], "It waits for the gas now"); }
  }
  if (/test_preflow\.py$/.test(path) && /\btests?\b/.test(t) && /(wait|gas|negative|range|too (long|big|high))/.test(t)) {
    const s = STORY["weld-module/tests/test_preflow.py"].split("\n"), one = /wait|gas/.test(t), name = one ? "test_waits_for_gas" : "test_rejects_out_of_range", k = s.findIndex((x) => x.includes("def " + name)); if (text.includes(name)) return { err: `${name} is there already.` };
    const head = [...(!one && !/import pytest/.test(text) ? ["import pytest", ""] : []), ...text.trimEnd().split("\n")]; if (one && !/import Phase/.test(text)) head.splice(head.findIndex((x) => /^from weld\.preflow/.test(x)) + 1, 0, "from weld.states import Phase"); return give([...head, "", "", ...s.slice(k, one ? k + 5 : k + 3), ""], `${name} added`);
  }
  if (js && /error handling|handle .*(error|answer)|fails?\b|network|status|not ok|no answer/.test(t)) {
    const i = all.findIndex((x, k) => k >= from - 9 && k < to + 8 && /await fetch\(/.test(x)); if (i >= 0) { const v = /(?:const|let)\s+([\w$]+)/.exec(all[i])?.[1] || "res"; let e = i; while (e < all.length - 1 && !/;\s*$/.test(all[e])) e++; return all.slice(e, e + 3).some((x) => x.includes(v + ".ok")) ? { err: "It checks the answer already." } : put(e + 1, [pad(all[i]) + `if (!${v}.ok) throw new Error(\`weld-module answered \${${v}.status}\`);`], "Now it checks the answer"); }
  }
  // ---- a limit: "maximum to three seconds"
  if (!/^change the number/.test(t) && (m = /\b(?:max(?:imum)?|limit|at most|not (?:more|longer) than|longest|up to)\b.*?\b(\d+(?:\.\d+)?|one|two|three|four|five|six|seven|eight|nine|ten)\s*(ms|milliseconds?|s|secs?|seconds?)?\b/.exec(t))) {
    const n = m[1] in NUM ? NUM[m[1]] : +m[1], ms = Math.round(n * (m[2] ? (m[2][0] === "m" ? 1 : 1000) : n <= 60 ? 1000 : 1));
    const swap = (re, v, a = from - 1, b = to) => { const i = all.findIndex((x, k) => k >= a && k < b && re.test(x)); if (i < 0) return null; const l = all[i].replace(re, (_, x) => x + v); return l === all[i] ? { err: `Line ${i + 1} says ${v} already.` } : give([...all.slice(0, i), l, ...all.slice(i + 1)], `Line ${i + 1} says ${v} now`); };
    if (py) return swap(/^(\s*MAX_\w+\s*=\s*)[\d_]+/, ms) || swap(/^(\s*MAX_\w*(?:MS|TIME)\w*\s*=\s*)[\d_]+/, ms, 0, all.length) || guard((x) => (x.startsWith("self.") ? `not 0 <= ${x} <= ${ms}` : `${x} > ${ms}`), "ValueError", `must be 0 to ${ms}`);
    if (/\.vue$/.test(path)) return swap(/^(.*:max=")[\d.]+/, m[2]?.[0] === "m" ? n / 1000 : n) || { err: "There is no limit in these lines." };
    if (js) return swap(/^(.*(?:Ms|[Ff]low|[Tt]ime)\b.*\bmax:\s*)[\d_.]+/, ms) || swap(/^(.*\bmax:\s*)[\d_.]+/, m[2] ? ms : n) || { err: "There is no limit in these lines." };
    return null;
  }
  if (/negative|(below|less than|smaller than|under) (zero|0)/.test(t)) return guard((x) => (js ? `!(${x} >= 0)` : `${x} < 0`), kind, "must not be negative");
  // ---- "make it raise ValueError"
  if (/\b(raises?|throws?)\b/.test(t) || /\b\w+(Error|Exception)\b/.test(w)) {
    const swap = (re, f, say) => { const i = L.findIndex((x) => re.test(x)); return i < 0 ? null : give([...all.slice(0, from - 1 + i), L[i].replace(re, f), ...all.slice(from + i)], say); }, now = L.find((x) => /^\s*raise \w+/.test(x));
    if (py) return now ? (now.includes("raise " + kind) ? { err: `It raises ${kind} already.` } : swap(/raise \w+/, "raise " + kind, `It raises ${kind} now`)) : swap(/return (None|False|-1)\s*$/, () => `raise ${kind}("${d0 ? human(d0.n).toLowerCase() : "this"} is not possible")`, `It raises ${kind} now`) || guard((x) => `${x} < 0`, kind, "must not be negative");
    if (js) return swap(/return res\.status\(\d+\)\.json\(\{ error: ("[^"]*") \}\)/, (_, x) => `throw new ${thrown(kind)}(${x})`, `It throws a ${thrown(kind)} now`) || guard((x) => `!(${x} >= 0)`, kind, "must not be negative");
  }
  // ---- docstrings and type hints
  if (/doc ?strings?|describe (it|this)|document (it|this|these)|\bjsdoc\b/.test(t)) {
    if (!py && !js) return { err: "This kind of file has no docstrings." }; if (!d0) return { err: "There is no function or class in these lines." };
    const cls = around(true), list = (defs.length && (/strings/.test(t) || !defs[0].cls) ? defs : [d0]).filter((d) => (py ? !/^\s*("""|''')/.test(all[d.i + 1] || "") : !/\*\/\s*$/.test(all[d.i - 1] || ""))); if (!list.length) return { err: "There is a docstring already." };
    const say = (d) => (d.n === "__init__" ? `Set up ${cls ? cls.n : "it"}.` : DOCS[d.n] || (/^test_/.test(d.n) ? `It ${human(d.n.slice(5)).toLowerCase()}.` : human(d.n) + ".")), r = [...all]; for (const d of [...list].reverse()) py ? r.splice(d.i + 1, 0, `${d.ind}${step}"""${say(d)}"""`, ...(d.cls ? [""] : [])) : r.splice(d.i, 0, `${d.ind}/** ${say(d)} */`); return give(r, list.length > 1 ? `${list.length} docstrings added` : "Docstring added");
  }
  if (/type ?hints?|\btypes?\b|annotat/.test(t)) {
    if (!py) return { err: "This kind of file has no type hints." }; let n = 0; const fs = defs.length ? defs.filter((d) => !d.cls) : d0 && !d0.cls ? [d0] : [], r = [...all];
    for (const d of fs) {
      const args = d.args.split(/,(?![^[]*\])/).map((x) => x.trim()).filter(Boolean).map((x) => { if (/^(self|cls|\*.*)$/.test(x) || x.includes(":")) return x; const [k, v] = x.split("=").map((y) => y.trim()); n++; return v === undefined ? `${k}: ${hint(k)}` : `${k}: ${hint(k)} = ${v}`; }).join(", ");
      const back = all.slice(d.i + 1, end(d)).map((x) => /^\s*return\s+(.+)$/.exec(x)?.[1]).find(Boolean), type = !back ? "None" : /^(True|False|not )/.test(back) ? "bool" : /^f?["']/.test(back) ? "str" : /^\[/.test(back) ? "list" : /^-?\d+$/.test(back) ? "int" : /^([A-Z]\w+)\(/.exec(back)?.[1] || ""; r[d.i] = all[d.i].replace(/\(.*$/, "") + `(${args})${d.ret || (type ? (n++, ` -> ${type}`) : "")}:`;
    }
    for (let i = from - 1; i < to; i++) { const q = /^(\s*(?:self\.)?[a-z_]\w*)\s*=\s*(.+)$/.exec(all[i]); if (!q || (fs.length && from !== to && !/self\./.test(q[1]))) continue; const v = q[2], ty = /^["']/.test(v) ? "str" : /^-?\d+$/.test(v) ? "int" : /^-?\d*\.\d+$/.test(v) ? "float" : /^(True|False)$/.test(v) ? "bool" : /^\[/.test(v) ? "list" : /^\{/.test(v) ? "dict" : ""; if (ty) { r[i] = `${q[1]}: ${ty} = ${v}`; n++; } }
    if (n && r.some((x) => /: Signals\b/.test(x)) && !/import .*\bSignals\b|class Signals/.test(text)) { const k = r.findLastIndex((x, i) => i < 12 && /^(from|import) /.test(x)); r.splice(k + 1, 0, "from weld.signals import Signals"); }
    return n ? give(r, n > 1 ? `${n} type hints added` : "Type hint added") : { err: "There is no type hint missing here." };
  }
  // ---- small ones
  if (/^(remove|delete|take out) (the )?(empty|blank|double) lines?$/.test(t)) { const r = L.filter((x, i) => x.trim() || (L[i - 1] || "").trim()); return r.length === L.length ? { err: "There are no empty lines to take out." } : give([...all.slice(0, from - 1), ...r, ...all.slice(to)], "Empty lines taken out"); }
  if ((m = /^(?:rename(?: it| this)?\s*(?:to|as)|call (?:it|this))\s+[`"“]?([\w$]+)[`"”]?$/i.exec(w))) { const old = /^[\w$]+$/.test(sel || "") ? sel : defs[0]?.n || /^\s*(?:const |let |var )?\s*(?:self\.)?([\w$]+)\s*(?::[^=]+)?=/.exec(L[0])?.[1]; if (!old) return { err: "Say which name you mean." }; const re = new RegExp(`(?<![\\w$])${esc(old)}(?![\\w$])`, "g"), n = (text.match(re) || []).length; return { text: text.replace(re, () => m[1]), say: `${old} is ${m[1]} now, in ${n} place${n > 1 ? "s" : ""}` }; }
  if (/^rename\b/.test(t) && !/\b(to|as|into)\b/.test(t)) return { err: "Say the new name too." };
  if (/^(add )?(a )?(log|print|debug)( line| message| output| it| this)?$/.test(t) && d0 && !d0.cls && (py || js)) { const x = nums(d0); return put(py ? body(d0) : d0.i + 1, [d0.ind + step + (py ? `print(f"${d0.n}${x.map((y) => ` {${y}=}`).join("")}")` : `console.log("${d0.n}"${x.map((y) => ", " + y).join("")});`)], "Line added"); }
  return null;
}
/** What a function or class looks like, for the answers: {n, cls, args, ret, i, end} or null */
export function shape(path, text, from, to) { const all = text.split(/\r?\n/), re = /\.pyi?$/.test(path) ? PY : JS, py = re === PY; let deep = pad(all.slice(from - 1, to).find((x) => x.trim()) || "").length; for (let i = from - 1; i < to; i++) { const m = re.exec(all[i] || ""); if (m) return { i: i + 1, cls: m[2] === "class", n: m[3] || m[4], args: (py ? m[4] : m[5]) || "", ret: (py && m[5]?.replace(/^\s*->\s*/, "").trim()) || "" }; } for (let i = from - 1; i >= 0; i--) { const m = re.exec(all[i] || ""); if (m && m[1].length < deep) return { i: i + 1, cls: m[2] === "class", n: m[3] || (py ? "" : m[4]), args: (py ? m[4] : m[5]) || "", ret: (py && m[5]?.replace(/^\s*->\s*/, "").trim()) || "", in: true }; } return null; }
