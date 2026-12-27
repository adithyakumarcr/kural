// His yes counts for what he saw. A card is made from files: the script it starts, the Makefile, package.json, a hook, what they load, for a
// commit on main the index and the branches ("commit -a": the changed files). They are looked at again when he says yes, and once more just before it runs (his copy of the
// files may take a second). When one differs there is a new card (chat.js), as tester D found: the script was changed under the open card.
// What changes later than that meets the guard: a grant counts for the machines of the card (grants.js).
const crypto = require("crypto"), fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { noted, note } = require("./policy/scripts"), { real } = require("./policy/paths"), { gitExe } = require("./find");
const hash = (...l) => { const h = crypto.createHash("sha256"); for (const x of l) h.update(x ?? "-").update("\0"); return h.digest("hex"); }, NONE = hash(null);
/** The whole file: what an edit replaces. Of a very big one only its size and its time. */
function body(f) { try { const s = fs.statSync(f); return !s.isFile() ? "no file" : s.size > 32 << 20 ? `${s.size} ${s.mtimeMs}` : hash(fs.readFileSync(f)); } catch { return "none"; } }
/** Git's own, without what his terminal or a hook says about another repository. */
const own = () => { const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" }; for (const k of Object.keys(env)) if (/^GIT_(DIR|WORK_TREE|INDEX_FILE|PREFIX|COMMON_DIR|OBJECT_DIRECTORY)$/.test(k)) delete env[k]; return env; };
/** What a commit would take, and the branches that the command names. As text of the index: a mere `git status` in his terminal writes the file anew. */
function git(dir, command) {
  const env = own(), ask = (...a) => { try { return execFileSync(gitExe(), [`--git-dir=${dir}`, "-c", "core.fsmonitor=false", ...a], { cwd: dir, env, timeout: 3000, maxBuffer: 64 << 20, stdio: ["ignore", "pipe", "ignore"], windowsHide: true }).toString(); } catch { return "?"; } };
  const refs = ask("for-each-ref", "--format=%(HEAD) %(objectname) %(refname:short)").split("\n").filter((l) => l[0] === "*" || command.includes(l.slice(l.indexOf(" ", 2) + 1) || "\0")); return hash(ask("rev-parse", "HEAD"), refs.join("\n"), ask("ls-files", "-s"));
}
/** "git commit -am", "git add … && git commit": what stands in the folder goes in, not what was in the index (tester 3D7). all: files that Git doesn't know yet, too. */
const TAKES = /\bcommit\b[^\n;&|]*\s-(?:-all\b|[a-zA-Z]*a)/, ADDS = /\b(?:add|stage)\b[^]*\bcommit\b/;
function folder(dir, all) {
  let l = []; try { l = execFileSync(gitExe(), ["-c", "core.fsmonitor=false", "status", "--porcelain", "-z", "--no-renames", "--ignore-submodules=dirty", `--untracked-files=${all ? "all" : "no"}`], { cwd: dir, env: own(), timeout: 3000, maxBuffer: 16 << 20, stdio: ["ignore", "pipe", "ignore"], windowsHide: true }).toString().split("\0").filter(Boolean).map((x) => path.join(dir, x.slice(3))); } catch { return new Map([[dir, "?"]]); }
  let left = 64 << 20; return new Map(l.map((f, i) => { let s = null; try { s = fs.lstatSync(f); } catch { return [f, "none"]; } if (s.isSymbolicLink()) return [f, hash(fs.readlinkSync(f))]; left -= s.size; return [f, i < 500 && left > 0 ? body(f) : `${s.size} ${s.mtimeMs}`]; }));
}
/** judge(): the policy's verdict. file: the one a file tool works on (whole path). edits: it changes that file. */
function look(judge, { command = "", file = "", edits = false } = {}) {
  const { v, files } = noted(judge), seen = new Map(), repos = [], tops = []; for (const [k, t] of files) { if (k.startsWith("\0git ")) repos.push([k.slice(5), t]); else if (k.startsWith("\0top ")) tops.push(k.slice(5)); else seen.set(k, hash(t)); }
  if (v.main) for (const [, d] of repos) for (const h of [path.join(d, "hooks"), path.join(path.dirname(d), ".husky")]) { let l = []; try { l = fs.readdirSync(h); } catch { /* none */ } for (const n of l) if (!/\.sample$/.test(n)) seen.set(path.join(h, n), body(path.join(h, n))); }
  if (v.main) { const said = [command, ...[...files].filter(([k]) => k[0] !== "\0").map(([, t]) => String(t ?? ""))], all = said.some((t) => ADDS.test(t)); if (all || said.some((t) => TAKES.test(t))) for (const d of tops) for (const [f, h] of folder(d, all)) if (!seen.has(f)) seen.set(f, h); }
  return { v, files: seen, git: v.main ? repos.map(([d]) => `${d} ${git(d, command)}`).join("\n") : "", file, at: file ? real(file) : "", body: edits ? body(file) : "" };
}
/** What is different now: {files: [whole paths]}, {git: true}, {}: only the verdict. null: the same. kept: Kural itself may have written the file that is
 *  edited meanwhile (his unsaved text, before the change). */
function differs(a, b, kept) {
  if (a.at !== b.at || (!kept && a.body !== b.body)) return { files: [a.file] }; const l = [...new Set([...a.files.keys(), ...b.files.keys()])].filter((f) => (a.files.get(f) ?? NONE) !== (b.files.get(f) ?? NONE)); if (l.length) return { files: l }; if (a.git !== b.git) return { git: true };
  return !b.v.allow && JSON.stringify(a.v) !== JSON.stringify(b.v) ? {} : null;
}
/** Everything a verdict was read from, as one word. */
const sign = (files) => hash(...[...files].filter(([k]) => k[0] !== "\0").sort((a, b) => (a[0] < b[0] ? -1 : 1)).flat());
/** The verdict of a container with a plain image (policy/images.js), which he said yes to: allowed when everything it was read from is the same as then. */
function again(judge, was) { const { v, files } = noted(judge); for (const [k, t] of files) note(k, t); return v.suite && sign(new Map([...files].filter(([k]) => k[0] !== "\0").map(([k, t]) => [k, hash(t)]))) === was ? { allow: true, ...(v.box ? { was: v } : {}) } : v; }
module.exports = { look, differs, sign, again };
