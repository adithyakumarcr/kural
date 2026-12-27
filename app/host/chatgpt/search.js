// The search of a ChatGPT chat (Grep), in a thread of its own: a search for a wild pattern can be stopped, and Kural itself never waits for it.
// Links are not followed: they may lead out of the folder that was allowed.
const fs = require("fs"), path = require("path"), { Worker, isMainThread, parentPort, workerData } = require("worker_threads"), { isSecret } = require("../core/secrets");
// letters that go to the AI, letters of one line; a file named by itself may be large (a log he added), in a search of a folder it may not
const MOST = 30000, LONG = 500, ONE = 400 << 20;

/** "**\/*.{js,ts}" as a regular expression over "a/b.js". A pattern without "/" means the name of a file, at any depth. */
function glob(p) {
  let r = "", deep = 0; p = p.replace(/^\.\//, "");
  for (let i = 0; i < p.length; i++) {
    const c = p[i]; if (c === "*") { if (p[i + 1] === "*") { i++; if (p[i + 1] === "/") { i++; r += "(?:[^/]+/)*"; } else r += ".*"; } else r += "[^/]*"; } else if (c === "?") r += "[^/]"; else if (c === "{" && p.indexOf("}", i) > 0) { deep++; r += "(?:"; } else if (c === "}" && deep) { deep--; r += ")"; } else if (c === "," && deep) r += "|";
    else if (c === "[" && p.indexOf("]", i + 2) > 0) { const j = p.indexOf("]", i + 2); r += `[${p.slice(i + 1, j).replace(/^!/, "^").replace(/[\\[\]]/g, "\\$&")}]`; i = j; } else r += c.replace(/[.+^$()|[\]\\{}]/g, "\\$&");
  }
  while (deep--) r += ")"; return new RegExp(p.includes("/") ? `^/?${r}$` : `(?:^|/)${r}$`, process.platform === "linux" ? "" : "i");
}
/** Several patterns, as Claude Code's Grep takes them: "*.js !dist/**" (spaces or commas between them, not inside {}). */
function globs(t) { const l = String(t || "").match(/(?:\{[^}]*\}|[^\s,{])+/g) || [], yes = l.filter((x) => x[0] !== "!").map(glob), no = l.filter((x) => x[0] === "!").map((x) => glob(x.slice(1))); return (f) => (!yes.length || yes.some((r) => r.test(f))) && !no.some((r) => r.test(f)); }

function look({ root, files, one, pattern, flags, glob: g, mode, before, after, max, numbers }) {
  const re = new RegExp(pattern, flags.replace("g", "")), all = new RegExp(pattern, flags.includes("g") ? flags : `${flags}g`), fits = globs(g), out = []; let size = 0, n = 0, more = false; const put = (t) => { if (n >= max || size + t.length > MOST) { more = true; return false; } out.push(t); n++; size += t.length + 1; return true; };
  for (const f of files) {
    if (more) break; if (!one && (!fits(f) || isSecret(f))) continue; const p = one ? root : path.join(root, f); let t; try { const s = fs.lstatSync(p); if ((!one && s.isSymbolicLink()) || !(one ? fs.statSync(p) : s).isFile()) continue; if ((one ? fs.statSync(p) : s).size > (one ? ONE : 5 << 20)) { if (one) throw new Error(`${p} is too large to search here. Look at parts of it with a command.`); continue; } const b = fs.readFileSync(p); if (b.subarray(0, 8000).includes(0)) continue; t = b.toString("utf8"); } catch (e) { if (one) throw e; continue; }
    if (mode === "files_with_matches") { if (re.test(t)) put(p); continue; } const whole = flags.includes("s"), l = t.split(/\r?\n/), hit = new Set(); let count = 0;
    if (whole) { const at = []; let k = 0; for (const x of l) { at.push(k); k += x.length + 1; } const u = l.join("\n"), line = (i) => { let a = 0, z = at.length - 1; while (a < z) { const m = (a + z + 1) >> 1; if (at[m] <= i) a = m; else z = m - 1; } return a; }; for (const m of u.matchAll(all)) { count++; for (let i = line(m.index); i <= line(m.index + Math.max(0, m[0].length - 1)); i++) hit.add(i); } } else l.forEach((x, i) => { if (re.test(x)) { hit.add(i); count++; } });
    if (!hit.size) continue; if (mode === "count") { put(`${p}:${count}`); continue; } let last = -2;
    const show = new Set(); for (const i of hit) for (let j = Math.max(0, i - before); j <= Math.min(l.length - 1, i + after); j++) show.add(j); for (const i of [...show].sort((a, b) => a - b)) { if (before + after && last >= 0 && i > last + 1) put("--"); last = i; const s = hit.has(i) ? ":" : "-"; if (!put(`${p}${s}${numbers ? `${i + 1}${s}` : ""}${l[i].slice(0, LONG)}`)) break; }
  }
  return { out, more };
}
if (!isMainThread && workerData?.kural === "search") { let r; try { r = look(workerData); } catch (e) { r = { error: e.message }; } parentPort.postMessage(r); }

/** {out: [lines], more} The thread ends when it takes too long, or when he stops. */
const search = (o, signal, ms = 20000) => new Promise((ok, bad) => { const w = new Worker(__filename, { workerData: { ...o, kural: "search" } }), end = (f, v) => { clearTimeout(t); signal?.removeEventListener("abort", stop); w.terminate(); f(v); }, stop = () => end(bad, new Error("Stopped.")), t = setTimeout(() => end(bad, new Error("The search took too long. Search in a smaller folder, or for something simpler.")), ms); signal?.addEventListener("abort", stop); w.on("message", (r) => (r.error ? end(bad, new Error(r.error)) : end(ok, r))); w.on("error", (e) => end(bad, e)); });
module.exports = { search, glob, globs };
