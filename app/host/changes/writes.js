// Did this command write that file, going by its words? Only asked about a command that ran for some seconds: he may have worked in
// the same files meanwhile, in another editor or a terminal, and nobody tells Kural. A formatter, a generator, `git mv` or `sed -i`
// with the file in its words say it themselves. Everything else is "not sure": then undo asks, and a commit leaves the file out until he
// looked at it. In doubt no: a question too many costs a click, a wrong yes costs his work.
const fs = require("fs"), path = require("path"), os = require("os");

/** The words of a command, in simple commands: [{words, to: [files after > and >>]}]. Bodies of <<EOF are text, not commands. */
function parse(text) {
  const t = String(text).replace(/<<-?\s*(['"]?)([\w.-]+)\1([^\n]*)\n[\s\S]*?\n[ \t]*\2(?=\n|$)/g, "$3").replace(/\\\n/g, " "), out = []; let cur = { words: [], to: [] }, w = "", has = false, q = "", redirect = false;
  const word = () => { if (has) { (redirect ? cur.to : cur.words).push(w); redirect = false; } w = ""; has = false; }, end = () => { word(); if (cur.words.length || cur.to.length) out.push(cur); cur = { words: [], to: [] }; };
  for (let i = 0; i < t.length; i++) {
    const c = t[i]; if (q) { if (c === q) q = ""; else if (c === "\\" && q === '"' && /["\\$`]/.test(t[i + 1] || "")) w += t[++i]; else w += c; continue; }
    if (c === "'" || c === '"') { q = c; has = true; } else if (c === "\\") { w += t[++i] || ""; has = true; } else if (c === "#" && !has) { while (i < t.length && t[i] !== "\n") i++; end(); }
    else if (c === ">") { if (/^\d$/.test(w)) { w = ""; has = false; } word(); if (t[i + 1] === ">" || t[i + 1] === "|") i++; if (t[i + 1] === "&") { i++; while (/[\d-]/.test(t[i + 1] || "")) i++; } else redirect = true; }
    else if (c === "&" && t[i + 1] === ">") word(); else if (/[;&|\n(){}]/.test(c) && !(/[{}]/.test(c) && has)) end(); else if (/\s/.test(c)) word(); else { w += c; has = true; }
  }
  end(); return out;
}

const DRY = /^(--check|--dry-run|--dryrun|--list-different|--diff|-l|--verify|--help|--version)$/, FRONT = new Set(["sudo", "env", "time", "nice", "nohup", "command", "exec", "npx", "bunx", "pnpx", "uvx", "pipx", "corepack", "then", "do", "else", "if", "while", "!", "xargs"]);
const has = (...l) => (a) => a.some((x) => l.includes(x)), first = (...l) => (a) => l.includes(a.find((x) => !x.startsWith("-"))), always = () => true;
/** Programs that change the files they are pointed at, or all below here. */
const FORMAT = { prettier: has("--write", "-w"), eslint: has("--fix"), stylelint: has("--fix"), biome: has("--write", "--apply", "--fix"), black: always, isort: always, ruff: (a) => first("format")(a) || has("--fix")(a), autopep8: has("-i", "--in-place"), yapf: has("-i", "--in-place"), gofmt: has("-w"), goimports: has("-w"), rustfmt: always, "clang-format": has("-i"), shfmt: has("-w"), rubocop: has("-a", "-A", "--autocorrect", "--autocorrect-all"), "php-cs-fixer": first("fix"), swiftformat: always, ktlint: has("-F", "--format"), dprint: first("fmt"), "2to3": has("-w") };
/** Programs whose job is to make files; their words don't say which. */
const MAKE = { protoc: always, prisma: always, alembic: first("revision"), sqlc: first("generate"), buf: first("generate"), "graphql-codegen": always, "openapi-generator": always, "openapi-generator-cli": always, "swagger-codegen": always, hygen: always, plop: always, patch: always, unzip: always, tar: (a) => /x/.test((a[0] || "").replace(/^--.*/, "")) || has("--extract")(a), ng: first("generate", "g", "add", "new", "update"), nx: first("generate", "g"), rails: first("generate", "g", "new", "destroy"), go: first("fmt", "generate", "mod", "get", "fix"), cargo: first("fmt", "fix", "add", "remove", "update", "new", "init", "generate"), dotnet: first("format", "new", "add", "remove", "ef"), terraform: first("fmt", "init"), composer: first("require", "remove", "install", "update"), bundle: first("install", "add", "update", "lock"), poetry: first("add", "remove", "lock", "update", "init", "new"), uv: first("add", "remove", "lock", "sync", "init"), "manage.py": first("makemigrations", "startapp") };
const PACK = /^(install|i|add|remove|rm|uninstall|un|update|up|upgrade|ci|init|create|version|dedupe|audit)$/, SCRIPT = /(^|[:_-])(format|fmt|fix|gen|generate|codegen|migrate|migration|scaffold)([:_-]|$)/i;
const GIT = new Set(["mv", "rm", "checkout", "switch", "restore", "reset", "merge", "rebase", "cherry-pick", "revert", "pull", "apply", "am", "stash", "clean", "submodule"]), NAMED = { mv: always, cp: always, rm: always, tee: always, touch: always, truncate: always, ln: always, install: always, rsync: always, rmdir: always, sed: (a) => a.some((x) => /^(-[a-zA-Z]*i|--in-place)/.test(x)), perl: (a) => a.some((x) => /^-[a-zA-Z]*i/.test(x)) };

/** The same command is asked about each file of the others. */
let last = { text: null, l: [] };
/** abs: the changed file. cwd: where the command began. sure: only when its words say this file, or all files here (the file of another agent). way (tests): path, as this system has it.
    On Windows a command of Git's bash says /c/Users for C:\Users; and all letters count the same there, large or small. */
function writes(command, cwd, abs, sure = false, deep = 0, way = path) {
  if (!command || !cwd) return false; let dir = cwd; const win = way.sep === "\\", one = (p) => (win ? p.replaceAll("\\", "/").toLowerCase() : p); abs = one(abs);
  const place = (w) => way.resolve(dir, (win ? w.replace(/^\/([a-z])(?=\/|$)/i, "$1:/") : w).replace(/^~(?=$|\/)/, os.homedir())), at = (w) => one(place(w)), names = (w, all) => {
    const p = at(w); if (/[*?[]/.test(w)) { const re = new RegExp("^" + p.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\[/g, "\\[").replace(/\]/g, "\\]").replace(/\*\*\/?/g, "\0").replace(/\*/g, "[^/]*").replace(/\?/g, "[^/]").replace(/\0/g, ".*") + "(/|$)"); return re.test(abs); }
    return p === abs || (abs.startsWith(`${p}/`) && (all || !/^\.{0,2}\/?$/.test(w)));                     // `cp -r . x` doesn't say much about a file below "."
  };
  for (const { words, to } of (last.text === command ? last : (last = { text: command, l: parse(command) })).l) {
    if (to.some((w) => names(w))) return true; let a = [...words]; while (a.length && (/^\w+=/.test(a[0]) || FRONT.has(a[0]) || (FRONT.has(words[0]) && /^-/.test(a[0])))) a.shift(); let prog = way.basename(a.shift() || "").replace(/\.(exe|cmd)$/, "");
    if (/^python[\d.]*$/.test(prog) && a[0] === "-m") { prog = a[1] || ""; a = a.slice(2); } else if (/^python[\d.]*$/.test(prog) && /manage\.py$/.test(a[0] || "")) { prog = "manage.py"; a = a.slice(1); } else if (/^(poetry|uv|pdm|hatch|bundle|pnpm|yarn|npm)$/.test(prog) && /^(run|exec|dlx|x)$/.test(a[0] || "") && (Object.hasOwn(FORMAT, a[1] || "") || Object.hasOwn(MAKE, a[1] || ""))) { prog = a[1]; a = a.slice(2); }
    if (prog === "cd") { dir = place(a[0] || "~"); continue; } if (/^(ba|z|da)?sh$/.test(prog) && a[0]?.startsWith("-") && /c$/.test(a[0]) && deep < 2) { if (writes(a[1], dir, abs, sure, deep + 1, way)) return true; continue; }
    if (a.some((x) => DRY.test(x)) && !Object.hasOwn(NAMED, prog)) continue; const own = (m) => Object.hasOwn(m, prog) && m[prog](a), files = a.filter((x) => !x.startsWith("-") && (/[*?]/.test(x) || fs.existsSync(place(x)) || at(x) === abs));
    if (own(MAKE)) { if (!sure) return true; continue; } if (/^(npm|pnpm|yarn|bun)$/.test(prog)) { const v = a.find((x) => !x.startsWith("-")); if ((!v && prog === "yarn") || PACK.test(v || "") || SCRIPT.test(v === "run" ? a[a.indexOf("run") + 1] || "" : v || "")) if (!sure) return true; continue; }
    if (own(FORMAT)) { const l = files.length ? files : ["."]; if (l.some((w) => names(w, true))) return true; continue; }
    if (prog === "git") { let i = 0; const here = dir; while (a[i]?.startsWith("-")) { if (a[i] === "-C" && a[i + 1]) dir = place(a[i + 1]); i += /^-[Cc]$/.test(a[i]) ? 2 : 1; } const v = a[i], l = a.slice(i + 1).filter((x) => !x.startsWith("-") && (/[*?]/.test(x) || fs.existsSync(place(x)) || at(x) === abs)), yes = GIT.has(v) && (l.length ? l.some((w) => names(w, true)) : true); dir = here; if (yes) return true; continue; }
    if (sure && /^(cp|ln|install|rsync)$/.test(prog)) a = [a.at(-1) || ""];      // (what it only reads stays as it is)
    if (own(NAMED) && a.some((w) => !w.startsWith("-") && names(w))) return true;
  }
  return false;
}
/** Could its words name a file it changes at all (sure, above)? For who asks about many files at once. */
const HANDS = (w) => { const p = path.basename(w).replace(/\.(exe|cmd)$/, ""); return Object.hasOwn(NAMED, p) || Object.hasOwn(FORMAT, p) || /^(git|(ba|z|da)?sh)$/.test(p); };
const may = (command) => parse(command).some(({ words, to }) => to.length > 0 || words.some(HANDS));
/** Does the command, or a script that it starts, name this file? Only then is a change in Plan surely its own (undo.js, putBack). */
function names(command, cwd, abs) {
  const n = path.basename(abs), own = String(command || "");
  return !!own && (own.includes(n) || parse(own).some(({ words }) => words.some((w) => { try { const f = path.resolve(cwd || "/", w), s = fs.statSync(f); return s.isFile() && s.size < 200000 && fs.readFileSync(f, "utf8").includes(n); } catch { return false; } })));
}
module.exports = { writes, names, may, parse, FORMAT };
