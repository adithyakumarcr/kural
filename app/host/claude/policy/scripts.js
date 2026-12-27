// What a command starts when it names a file: a shell script, a Makefile, an npm script, a Python or Node file. The text comes back for the
// same reader (shell.js), so a line with ssh in go.sh counts as if it stood in the command itself (tester D1).
const fs = require("fs"), path = require("path"), { isSecret } = require("../../core/secrets");
const MAX = 1 << 20, SYSTEM = /^(\/usr|\/bin|\/sbin|\/opt|\/snap|\/nix|\/System|\/Library|[A-Za-z]:\\(Windows|Program Files))(?=[\\/]|$)/;
// Who asks for a verdict can hear what was read for it: Map(file -> its text), and "\0git <folder>" for a repository (../bound.js).
// What came out of a secret file on the way, for hide.js: the files, and machines whose address stood in one {address -> "ROBOT_HOST from .env"}.
const secrets = { files: new Set(), hosts: new Map() };
let heard = null; const note = (k, t) => { heard?.set(k, t); return t; };
function noted(f) { const was = heard, files = (heard = new Map()); try { return { v: f(), files }; } finally { heard = was; } }
/** The text of a file, its first MB. null: there is none. "": a program, not a text. */
const text = (f) => { if (isSecret(f)) secrets.files.add(f); return note(f, first(f)); };
function first(f) {
  let h; try { if (!fs.statSync(f).isFile()) return null; h = fs.openSync(f, "r"); const b = Buffer.alloc(Math.min(MAX, fs.fstatSync(h).size)), n = fs.readSync(h, b, 0, b.length, 0); return b.subarray(0, Math.min(n, 4096)).includes(0) ? "" : b.toString("utf8", 0, n); } catch { return null; } finally { if (h !== undefined) fs.closeSync(h); }
}
const CODE = /^(python[\d.]*|pypy[\d.]*|node|nodejs|deno|bun|tsx|ts-node|perl|ruby|php|lua|osascript|awk|gawk|mawk|nawk|expect|tclsh|Rscript)$/;
/** "sh" | "code": by what starts it, else by its first line and its name. */
function kind(f, t, by) { if (by) return by; const m = /^#!\s*(?:\S*\/)?(?:env\s+(?:-\S+\s+)*)?(\S+)/.exec(t), p = m ? path.basename(m[1]) : ""; return CODE.test(p) || (!m && /\.(py|[cm]?[jt]sx?|pl|rb|php|lua)$/i.test(f)) ? "code" : "sh"; }
/** Where a Python file that changes sys.path looks too: the folders it names, and those beside it. */
function further(dir, t) {
  const sub = (d) => { try { return fs.readdirSync(d, { withFileTypes: true }).filter((e) => e.isDirectory() && !/^(\.|node_modules$|venv$|__pycache__$)/.test(e.name)).slice(0, 40).map((e) => path.join(d, e.name)); } catch { return []; } };
  return [...[...t.matchAll(/^.*\bsys\.path\b.*$/gm)].flatMap(([l]) => [...l.matchAll(/["']([\w./ -]{1,200})["']/g)].map((m) => path.resolve(dir, m[1]))), path.dirname(dir), ...sub(dir), ...sub(path.dirname(dir))].slice(0, 100);
}
/** Files of his own that a code file loads. at: where the program starts: Python looks there too, and `python -m` only there (4D2). */
function loads(f, t, at) {
  const dir = path.dirname(f), out = [], tops = [...new Set([dir, ...(at ? [at, path.join(at, "src")] : []), ...(/\bsys\.path\b/.test(t) ? further(dir, t) : [])])]; if (/[\\/](node_modules|site-packages|dist-packages|\.yarn)[\\/]/.test(f)) return out; const add = (...l) => { const x = l.find((p) => { try { return fs.statSync(p).isFile(); } catch { return false; } }); if (x) out.push(x); };
  for (const m of t.matchAll(/(?:require\(|from\s*|import\s*\(?)\s*["'`](\.{1,2}\/[^"'`]+)/g)) { const p = path.resolve(dir, m[1]); add(p, ...["js", "mjs", "cjs", "ts", "tsx", "jsx"].map((e) => `${p}.${e}`), path.join(p, "index.js"), path.join(p, "index.ts")); }
  for (const m of t.matchAll(/^[ \t]*(?:from[ \t]+([.\w]+)[ \t]+import[ \t]+([^\n#]+)|import[ \t]+([^\n#]+))/gm)) { const up = m[1] || "", dots = /^\.*/.exec(up)[0].length, froms = dots ? [path.resolve(dir, ...Array(dots - 1).fill(".."))] : tops, rest = up.slice(dots).split(".").filter(Boolean), names = (m[2] || m[3]).split(",").map((x) => x.trim().split(/\s+/)[0]).filter((x) => /^[\w.]+$/.test(x)); for (const l of m[1] ? [rest, ...names.map((n) => [...rest, n])] : names.map((n) => n.split("."))) if (l.length) add(...froms.flatMap((d) => [`${path.join(d, ...l)}.py`, path.join(d, ...l, "__init__.py")])); }
  for (const m of t.matchAll(/\b(?:import_module|__import__|run_module|run_path|spec_from_file_location)\s*\([^()\n]{0,80}?["']([\w./-]{1,200})["']/g)) add(...tops.flatMap((d) => [path.resolve(d, m[1]), `${path.join(d, ...m[1].split("."))}.py`]));
  return [...new Set(out)].slice(0, 40);
}
/** The commands `make` would run for these targets: [line]. A target it doesn't know: those of every one. read(name): a file it includes. */
function make(t, targets, given = {}, read = () => "") {
  const vars = { MAKE: "make", ...given }, rules = new Map(), all = []; let now = null, first = "", odd = false;
  const fill = (s, n = 0) => (n > 6 ? s : s.replace(/\$\$|\$[({]([\w.-]+)[)}]|\$\(shell\s+((?:[^()]|\([^()]*\))*)\)/g, (m, v, sh) => (m === "$$" ? "\0" : sh !== undefined ? `$(${sh})` : v in vars ? fill(vars[v], n + 1) : `$${v.replace(/\W/g, "_")}`)));
  const lines = (s, n = 0) => s.replace(/\\\r?\n/g, " ").split(/\r?\n/).flatMap((l) => { const m = n < 3 && /^\s*[-s]?include\s+(.+)$/.exec(l); return m ? ["", ...m[1].trim().split(/\s+/).flatMap((f) => lines(read(f) || "", n + 1)), ""] : [l]; }), some = [];
  for (const l of lines(t)) {
    if (/^\t/.test(l)) { all.push(l); if (now) for (const n of now) rules.get(n).run.push(l); continue; } if (!l.trim() || /^\s*#/.test(l)) continue;
    const v = /^\s*(?:export\s+|override\s+)*([\w.-]+)\s*(?:[:?+!]|::)?=\s*(.*)$/.exec(l); if (v) { if (!(v[1] in given)) vars[v[1]] = v[2]; for (const m of l.matchAll(/\$\(shell\s+((?:[^()]|\([^()]*\))*)\)/g)) all.unshift(m[1]), (rules.start ||= []).push(m[1]); if (/!=/.test(l)) (rules.start ||= []).push(v[2]); continue; }
    const r = /^([^:=]+)::?(?!=)([^;]*)(?:;(.*))?$/.exec(l); if (!r) { now = null; continue; }
    now = fill(r[1]).trim().split(/\s+/); if (now.some((n) => /\$/.test(n))) odd = true; if (now.some((n) => n.includes("%"))) some.push(now); for (const n of now) { if (!first && !/^\./.test(n)) first = n; const x = rules.get(n) || rules.set(n, { run: [], need: [] }).get(n); x.need.push(...fill(r[2]).replace("|", " ").trim().split(/\s+/).filter(Boolean)); if (r[3]) { x.run.push(r[3]); all.push(r[3]); } }
  }
  const out = [], seen = new Set(), go = (n) => { if (seen.has(n)) return; seen.add(n); const r = rules.get(n); if (!r) { for (const l of some) for (const x of l) if (n !== x) go(x); return; } r.need.forEach(go); out.push(...r.run); }; const want = targets.length ? targets : [first]; for (const n of want) { if (!rules.has(n)) odd = true; go(n); }
  return [...(rules.start || []), ...(odd ? all : out)].map((l) => fill(l.trim().replace(/^[@+-]+\s*/, "")).replace(/\0/g, "$"));
}
/** The package.json that counts in this folder: {dir, scripts} or null. */
function pack(at) { for (let d = at; ; d = path.dirname(d)) { const t = text(path.join(d, "package.json")); if (t) { try { const s = JSON.parse(t).scripts; return { dir: d, scripts: s && typeof s === "object" ? s : {} }; } catch { return { dir: d, scripts: {}, bad: t }; } } if (path.dirname(d) === d) return null; } }
/** Too big to read whole, or there and not readable: nobody knows what it does. */
const dim = (f) => { try { const s = fs.statSync(f); return s.isFile() && (s.size > MAX || text(f) === null); } catch { return false; } };
module.exports = { secrets, dim, noted, note, text, kind, loads, make, pack, SYSTEM, CODE };
