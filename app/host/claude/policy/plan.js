// Plan: the AI may run commands and look things up under the rules of Agent, but the code of the project stays as it is. permission-policy.js asks here first.
// Two layers. This one refuses what is seen to change it, with a sentence that says what to do instead: an edit there, a redirect into a file, rm, mv, sed -i,
// a formatter, installing packages, and every git that moves a branch or writes files. No list of commands is complete, so the second one (changes/undo.js,
// putBack) takes back what a command changed there all the same. What Git ignores (build output, caches) is no code: tests and builds run.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), { within, expand, follow, real } = require("./paths"), { starts, base } = require("./shell"), { FORMAT } = require("../../changes/writes"), { gitSafe } = require("../process"), { gitExe } = require("../find");
const HOW = "In Plan the project’s code stays as it is. Work in the temp folder, or in a folder that Git ignores, or write it as a step of your plan. The user can switch to Agent, or press Build it.";
/** Folders that are no code where there is no Git to ask. (changes/ledger.js leaves out the same ones) */
const NOISE = /(^|[\\/])(node_modules|__pycache__|\.venv|venv|dist|build|out|target|\.next|\.cache|coverage)([\\/]|$)/;

const top = (d) => { for (;;) { if (fs.existsSync(path.join(d, ".git"))) return d; const up = path.dirname(d); if (up === d) return ""; d = up; } };
/** Is this file of a repository one that Git ignores? */
function ignored(f) {
  let at = path.dirname(f); while (!fs.existsSync(at) && path.dirname(at) !== at) at = path.dirname(at); const g = top(at); if (!g) return NOISE.test(f); if (f === g) return false;
  // (a folder that isn't there yet: "build/" in .gitignore means only folders, so it is asked about as both)
  for (const t of [f, f + path.sep]) try { execFileSync(gitExe(), ["check-ignore", "-q", "--", t], { cwd: at, env: { ...process.env, ...gitSafe(process.env) }, timeout: 2000, stdio: "ignore", windowsHide: true }); return true; } catch { /* no, or Git can't say: then it is code */ } return false;
}
/** Is it code of the project? Links count for what they lead to. strange: folders he doesn't trust, nothing is run there and Git isn't asked (the policy refuses them itself). */
const code = (f, { roots, strange = [] }) => within(f, roots) && !within(f, strange) && !ignored(real(f));

// ---------- git
const MOVES = /^(add|am|apply|bisect|checkout|cherry-pick|clean|commit|filter-branch|filter-repo|merge|mv|pull|push|rebase|reset|restore|revert|rm|stash|switch|update-index|update-ref|read-tree|checkout-index)$/;
/** Would this git change files, a branch or what is in the repository? a: its words after "git". Returns {at: where, sub} or null. */
function gitMoves(a, at) {
  let i = 0, tree = ""; for (; i < a.length && /^-/.test(a[i]); i++) { const t = a[i], v = /^--(?:git-dir|work-tree)=(.+)/.exec(t)?.[1]; if (v) tree = v; if (t === "-C" && a[i + 1]) at = at === null && !path.isAbsolute(expand(a[i + 1])) ? null : follow(at || "/", expand(a[i + 1])); if (/^--(git-dir|work-tree)$/.test(t)) tree = a[i + 1] || ""; if (/^(-C|-c|--git-dir|--work-tree|--namespace|--exec-path)$/.test(t)) i++; }
  const sub = a[i], l = a.slice(i + 1), has = (re) => l.some((t) => re.test(t)), word = l.find((t) => !/^-/.test(t)); if (tree && (at !== null || path.isAbsolute(expand(tree)))) at = follow(at || "/", expand(tree)); if (!sub || has(/^(--help|--dry-run)$/)) return null; const yes = { at, sub };
  if (/^(add|clean|mv|rm|push)$/.test(sub) && has(/^-[a-zA-Z]*n/)) return null; if (sub === "stash") return /^(list|show)$/.test(word || "") ? null : yes; if (sub === "apply") return has(/^--(check|stat|numstat|summary)$/) && !has(/^--apply$/) ? null : yes; if (sub === "bisect") return /^(log|view|visualize|terms)$/.test(word || "") ? null : yes;
  if (MOVES.test(sub)) return yes; if (sub === "submodule") return word && !/^(status|summary|foreach)$/.test(word) ? yes : null; if (sub === "symbolic-ref") return l.filter((t) => !/^-/.test(t)).length > 1 || has(/^(-d|--delete)$/) ? yes : null;
  if (sub === "branch" || sub === "tag") return has(/^(-[dDmMcCfu]\w*|--(delete|move|copy|force|unset-upstream|edit-description|set-upstream-to.*))$/) || (word && !has(/^(-l|--list|--(no-)?(contains|merged)|--points-at|-v|--verify)(=.*)?$/)) ? yes : null; return null;
}

// ---------- packages
const JS = /^(install|i|add|ci|remove|rm|un|uninstall|update|up|upgrade|dedupe|init|create|version|link|import)$/, PACK = {
  npm: JS, pnpm: JS, yarn: JS, bun: JS, pip: /^(install|uninstall)$/, pip3: /^(install|uninstall)$/, pipenv: /^(install|uninstall|update|lock|sync)$/, poetry: /^(add|remove|install|update|lock|init|sync)$/, uv: /^(add|remove|sync|lock|init|pip)$/, pdm: /^(add|remove|install|update|lock|init|sync)$/, conda: /^(install|remove|update)$/,
  composer: /^(require|remove|install|update|init)$/, bundle: /^(install|add|remove|update|lock|init)$/, cargo: /^(add|remove|update|fix|fmt|init)$/, go: /^(fmt|fix|get|generate|mod)$/, dotnet: /^(format|new|add|remove)$/, terraform: /^fmt$/, pod: /^(install|update|init)$/, flutter: /^(create|upgrade)$/, dart: /^(format|fix)$/, mix: /^(format|deps\.get)$/,
}, FAR = /^(-g|--global|--location=global)$/, DRY = /^(--check|--dry-run|--dryrun|--list-different|--diff|--help|--version)$/;
const WHERE = /^(-C|--target|--prefix|--cwd|--dir|--directory|--project|--manifest-path)$/, FIXES = /(^|[:_-])(format|fmt|fix)([:_-]|$)/i, fixes = (n) => FIXES.test(n) && !/(^|[:_-])(check|test|tests|verify|ci)([:_-]|$)/i.test(n);

/** A formatter, or something that installs. Returns where it works, or null. */
function works(p, a, at) {
  if (a.some((t) => DRY.test(t)) || a.some((t) => FAR.test(t))) return null; const k = a.findIndex((t) => WHERE.test(t)), v = k >= 0 ? a[k + 1] : a.map((t) => /^--(?:target|prefix|cwd|dir|directory|project)=(.+)/.exec(t)?.[1]).find(Boolean), to = v && (at !== null || path.isAbsolute(expand(v))) ? follow(at || "/", expand(v)) : at, l = a.filter((t, i) => !(k >= 0 && (i === k || i === k + 1))), sub = l.find((t) => !/^[-+]/.test(t)) || "";
  if (Object.hasOwn(FORMAT, p) && FORMAT[p](a)) { const f = a.filter((t) => !/^-/.test(t) && at !== null && fs.existsSync(follow(at, expand(t)))); return { files: f.length ? f.map((t) => follow(at, expand(t))) : at === null ? [] : [at], what: "It formats files" }; }
  if (!Object.hasOwn(PACK, p) || to === null) return null; if (/^(npm|pnpm|yarn|bun)$/.test(p)) { const run = sub === "run" ? l[l.indexOf("run") + 1] || "" : sub; if (!sub ? p === "yarn" && !a.length : sub === "run" ? fixes(run) : JS.test(sub) || fixes(sub)) return { files: [to], what: fixes(run) && !JS.test(sub) ? "It changes files" : "It installs or changes packages" }; return null; }
  if (p === "go" && sub === "mod" && !/^(tidy|edit|init|vendor)$/.test(l[l.indexOf("mod") + 1] || "")) return null; if (p === "uv" && sub === "pip" && !/^(install|uninstall|sync)$/.test(l[l.indexOf("pip") + 1] || "")) return null; return PACK[p].test(sub) ? { files: [to], what: /^(fmt|format|fix|generate)$/.test(sub) ? "It changes files" : "It installs or changes packages" } : null;
}

// ---------- the programs whose words say which files they change
const HANDS = /^(touch|mkdir|rmdir|rm|unlink|shred|truncate|tee|mv|ln|rimraf|trash|chmod|chown|chgrp|cp|install|rsync|sed|perl|dd|unzip|zip|gzip|gunzip|bzip2|bunzip2|xz|unxz|zstd|unzstd|split|patch|find|sort|curl|wget)$/, TAR = /^(bsd|g)?tar$/;
/** The words of w that are files it changes. */
function hands(p, w, targets) {
  if (/^(touch|truncate)$/.test(p)) return w.slice(1).filter((x, i, l) => !/^-/.test(x.t) && !/^-[dtrs]$/.test(l[i - 1]?.t || "")); if (p === "rsync" && w.some((x) => /^-\w*n|^--dry-run$/.test(x.t))) return [];
  if (p === "find") return w.some((x) => x.t === "-delete") ? targets(p, w) : w.filter((x, i) => /^-(fprint0?|fprintf|fls)$/.test(w[i - 1]?.t || "")); if (p === "patch") { const l = targets(p, w); return l.length ? l : [{ t: "." }]; }
  if (TAR.test(p) || p === "unzip") {
    const first = (w[1]?.t || "").replace(/^-/, ""), out = p === "unzip" ? !w.some((x) => /^-\w*[lptvZ]/.test(x.t)) : w.some((x) => /^--(extract|get)$/.test(x.t)) || w.some((x, i) => (i === 1 || /^-[^-]/.test(x.t)) && /^-?[a-zA-Z]*x/.test(x.t)); const to = targets(p, w); if (out) return to.length ? to : [{ t: "." }]; return p !== "unzip" && /^[a-zA-Z]*c/.test(first) ? to.filter((x) => w[w.indexOf(x) - 1]?.t !== "-C" && w[w.indexOf(x) - 1]?.t !== "--directory") : [];
  }
  return targets(p, w);
}

/** What a command is seen to change in the project's code: a sentence, or "". targets: beyond.js says which words are files. */
function commandChanges(cmd, cwd, o, targets) {
  const g = starts(cmd, cwd), done = new Set(), name = (f) => { const r = o.roots.map((d) => path.relative(real(d), real(f))).filter((t) => !t.startsWith("..") && !path.isAbsolute(t)).sort((x, y) => x.length - y.length)[0]; return r ? r.split(path.sep).join("/") : "the project"; };
  const hit = (v, at) => { for (const t of (v.subs ? g.fill(v, at).l : [v.t])) { if (!t || t === "-" || /[$`]/.test(t) || (at === null && !path.isAbsolute(expand(t)))) continue; const f = follow(at || "/", expand(t)); if (!/^\/dev\//.test(f) && code(f, o)) return `It changes ${name(f)}.`; } return ""; };
  for (const { w, at, cmd: c, bad, code: script, box, away, app, sure } of g) {
    if (script !== undefined || box || away) continue;
    if (c && !done.has(c)) { done.add(c); for (const r of c.redir) if (/>/.test(r.op) && !(r.op === ">&" && /^(\d+|-)$/.test(r.to.t))) { const y = hit(r.to, at); if (y) return y; } }
    if (bad || app || !sure /* only a word that may start something */ || !w.length || w[0].raw) continue; let p = base(w[0].t), l = w; if (/^python[\d.]*$/.test(p) && w[1]?.t === "-m" && w[2]) { l = w.slice(2); p = l[0].t; } const a = l.slice(1).map((x) => x.t);
    if (p === "git") { const m = gitMoves(a, at); if (m && (m.at === null || (within(m.at, o.roots) && !within(m.at, o.strange || []) && !ignored(real(m.at))))) return `git ${m.sub} changes the repository.`; if (/^clone$/.test(a[0] || "") && at !== null) { const x = a.slice(1).filter((t) => !/^-/.test(t)), y = hit({ t: x[1] || path.basename(x[0] || "x").replace(/\.git$/, "") }, at); if (y) return y; } continue; }
    const pip = expand(l[0].t), r = works(p, a, /^pip3?$/.test(p) && path.isAbsolute(pip) ? path.dirname(pip) : at); if (r) { if (r.files.some((f) => code(f, o))) return `${r.what} in the project.`; continue; }
    if (HANDS.test(p) || TAR.test(p)) for (const v of hands(p, l, targets)) { const y = hit(v, at); if (y) return y; }
  }
  return "";
}
const EDITS = new Set(["Edit", "Write", "NotebookEdit"]);
/** Why this call isn't done in Plan, as a sentence for the AI, or "". o: {cwd, roots: the repositories, strange} */
function changesCode(tool, input, { cwd, targets, ...o }) {
  let why = ""; if (EDITS.has(tool)) { const f = input.file_path || input.notebook_path; if (!f || code(path.resolve(cwd, expand(f)), o)) why = "It changes a file of the project."; }
  else if (tool === "Bash") why = commandChanges(String(input.command || ""), input.cwd || cwd, o, targets); return why && `${why} ${HOW}`;
}
/** For the guard in front of git (../guard.js): the same rule for a git that a script starts. roots: the repositories. */
const gitChanges = (args, cwd, roots, gitDir = "") => { const m = gitMoves([...(gitDir ? [`--git-dir=${gitDir}`] : []), ...args], cwd); return m && m.at && within(m.at, roots) && !ignored(real(m.at)) ? `git ${m.sub} changes the repository. ${HOW}` : ""; };
/** Does this command name something outside the project (or work there)? In Agent such a command has a card of its own; in Plan, where the others run without one, this one keeps it.
 *  roots: what may be read. free(path): the folder for temporary files. What isn't there can't be read, and the programs of the computer are nobody's files. */
const PROGRAMS = process.platform === "win32" ? /^[a-z]:[\\/](windows|program files( \(x86\))?|programdata)([\\/]|$)/i : /^\/(usr|opt|bin|sbin|lib|lib64|nix|snap|dev|Library|System|Applications)(\/|$)/;
function goesOut(cmd, cwd, roots, free) {
  const g = starts(cmd, cwd), out = (f) => !within(f, roots) && !free(f) && !PROGRAMS.test(f) && !PROGRAMS.test(real(f)), seen = (t, at) => { if (!t || /[$`]/.test(t)) return false; if (/^~[^/\\]/.test(t)) return true; const x = expand(t); if (at === null && !path.isAbsolute(x)) return false; const f = follow(at || "/", x); return fs.existsSync(f) && out(f); };
  return g.some(({ w, at, cmd: c, code: script, box, away }) => script === undefined && !box && !away && w && ((at && w.length && out(at)) || [...w.slice(1), ...(c ? c.redir.map((r) => r.to) : [])].some((x) => (x.subs ? g.fill(x, at).l : [x.t]).some((t) => [t, /^--?[\w-]+=(.+)/.exec(t)?.[1], /^-[a-zA-Z](.{2,})/.exec(t)?.[1]].some((y) => y && seen(y, at))))));
}
/** Does this command post, publish or send something? It changes no code, but it is out of the house then: in Plan it keeps the card it has in Agent. What goes to this computer is free. (A script that posts by itself isn't seen.) */
const HERE = /^(?:https?:\/\/)?(?:localhost|127\.\d+\.\d+\.\d+|\[::1\]|[\w-]+\.localhost)(?::\d+)?(?:[/?#]|$)/i, PUTS = /^(create|comment|edit|close|reopen|review|merge|delete|upload|run|rerun|sync|ready|lock|unlock|approve|note|update|transfer|fork|rename|set|add|remove|enable|disable|cancel|pin|develop)$/;
function sends(cmd, cwd) {
  return starts(cmd, cwd).some(({ w, code: script, sure }) => {
    if (script !== undefined || !sure || !w?.length || w[0].raw) return false; const p = base(w[0].t), a = w.slice(1).map((x) => x.t), l = a.filter((t) => !/^-/.test(t)), has = (re) => a.some((t) => re.test(t));
    if (p === "curl" || p === "wget") {
      const m = a.map((t, i) => /^(?:-X|--request=|--method=)(.+)/.exec(t)?.[1] || (/^(-X|--request|--method)$/.test(t) ? a[i + 1] : "")).find(Boolean), puts = m ? !/^(GET|HEAD|OPTIONS)$/i.test(m) : p === "curl" ? !has(/^(-G|--get)$/) && has(/^(-[a-zA-Z]*[dFT]|-[dFT].+|--(data|form|json|upload-file)\b.*)$/) : has(/^--(post|body)-/);
      return puts && !(l.some((t) => HERE.test(t)) && !l.some((t) => /^\w+:\/\//.test(t) && !HERE.test(t)));
    }
    if (p === "gh" || p === "glab") return l[0] === "api" ? has(/^(-f|-F|--field|--raw-field|--input)(=|$)/) || a.some((t, i) => /^(-X|--method)$/.test(t) && !/^GET$/i.test(a[i + 1] || "")) || has(/^(-X|--method=)(?!GET$).+/i) : PUTS.test(l[1] || "");
    if (p === "git") return (l[0] === "subtree" && l[1] === "push") || l[0] === "send-email" || (l[0] === "svn" && l[1] === "dcommit"); if (/^(npm|pnpm|yarn|bun|cargo|poetry|uv|flit|hatch|dart|flutter|vsce)$/.test(p)) return l.includes("publish") && !has(/^--dry-run$/);
    return (p === "twine" && l[0] === "upload") || (/^(docker|podman|gem|helm|nuget)$/.test(p) && l.includes("push")) || /^(mail|mailx|mutt|sendmail|msmtp|swaks)$/.test(p);
  });
}
module.exports = { changesCode, gitChanges, goesOut, sends };
