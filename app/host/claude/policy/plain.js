// Commands that only read run without a card, also in Plan. Turned round after the review (7, 10, 12, 28, 30, 31, 44): a small list of
// programs AND of their options, every word a plain literal, every path inside the project and no secret file, links followed.
// Whatever is not on the list is no plain read and goes the normal way: rather one card too many.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process");
const { within, expand, real, same } = require("./paths"), { read, starts, base, pattern } = require("./shell"), { isSecret } = require("../../core/secrets"), { gitSafe } = require("../process"), { gitExe } = require("../find");
const NUM = /^[+-]?[\d,-]+[kKmMgGbB]?$/, TEXT = /^[^\0]*$/;
/** f: letters without a value. v: letters with a value {letter: what it may be}. l: long options without a value. lv: with one, as --name=value. Written out in full: a shortened one is not on the list. */
const O = (f = "", v = {}, l = "", lv = {}) => ({ f, v, l: new Set(l.split(" ").filter(Boolean)), lv }), COLOR = { color: /^(auto|never|always)$/ };
const GREP = O("nirIlLcovwxhHsEFPqaz", { A: NUM, B: NUM, C: NUM, m: NUM, e: TEXT }, "ignore-case line-number recursive files-with-matches files-without-match count word-regexp line-regexp extended-regexp fixed-strings perl-regexp only-matching invert-match no-filename with-filename no-messages quiet text color", { include: TEXT, exclude: TEXT, "exclude-dir": TEXT, context: NUM, "after-context": NUM, "before-context": NUM, "max-count": NUM, regexp: TEXT, ...COLOR });
const SUM = O("b"), PAGE = O("qv", { n: NUM, c: NUM }, "quiet", { lines: NUM, bytes: NUM });
// files: what the words after the options are: paths, or "pattern" (the first is one, unless -e gave it), or "text" (no files).
// names: only names are printed, so a secret file's name may stand there. most: so many words at most. own: a rule of its own.
const P = {
  ls: { o: O("laAhtrRSs1FdGipnoUXc", {}, "all almost-all human-readable recursive reverse directory size color group-directories-first full-time", { ...COLOR, sort: TEXT, "time-style": /^[\w+%: -]*$/ }), names: true },
  where: { o: O(), files: "text", own: (w) => process.platform === "win32" && w.slice(1).every((x) => /^[\w.+-]+$/.test(x.t)) }, type: { o: O("atpPf"), files: "text" },
  cat: { o: O("nbAestvTEu", {}, "number number-nonblank show-all squeeze-blank") }, nl: { o: O("", { b: TEXT, w: NUM, s: TEXT, n: TEXT, v: NUM }) }, head: { o: PAGE, num: true }, tail: { o: PAGE, num: true }, wc: { o: O("lwcmL", {}, "lines words bytes chars") },
  stat: { o: O("Lt", { c: TEXT }, "terse", { format: TEXT }), names: true }, du: { o: O("hsackm", { d: NUM }, "human-readable summarize all total", { "max-depth": NUM }), names: true }, df: { o: O("hTk"), names: true }, realpath: { o: O("esm"), names: true }, readlink: { o: O("fem"), names: true },
  ...Object.fromEntries(Object.entries({ pwd: "LP", true: "", sleep: "", whoami: "", uname: "asrvmno", which: "a", printf: "", dirname: "", basename: "a", tr: "cds" }).map(([k, f]) => [k, { o: O(f), files: "text" }])), echo: { any: true }, test: { own: test },
  cut: { o: O("s", { d: TEXT, f: NUM, c: NUM, b: NUM }) }, grep: { o: GREP, files: "pattern" }, egrep: { o: GREP, files: "pattern" }, fgrep: { o: GREP, files: "pattern" },
  rg: { o: O("nilcovwxFSsNHIPu.", { A: NUM, B: NUM, C: NUM, m: NUM, g: TEXT, t: /^\w+$/, T: /^\w+$/, e: TEXT }, "ignore-case line-number files-with-matches count word-regexp fixed-strings only-matching invert-match no-heading no-filename smart-case hidden no-ignore unrestricted", { glob: TEXT, iglob: TEXT, type: /^\w+$/, context: NUM, "max-count": NUM, ...COLOR }), files: "pattern", deep: true, apart: /^(i?glob|type|context|max-count)$/ },
  cmp: { o: O("ls") }, comm: { o: O("123") }, diff: { o: O("urNqbwBiatyp", { U: NUM, C: NUM }, "unified recursive brief ignore-all-space ignore-space-change", { unified: NUM, ...COLOR }) }, md5sum: { o: SUM }, sha1sum: { o: SUM }, sha256sum: { o: SUM }, file: { o: O("bih", {}, "brief mime mime-type") },
  sort: { o: O("nrufbdhVgMis", { k: /^[\d.,bdfghinrMV]+$/, t: TEXT }, "reverse unique numeric-sort human-numeric-sort ignore-case version-sort") }, uniq: { o: O("cdui", { f: NUM, s: NUM, w: NUM }, "count repeated unique"), most: 1 }, tree: { o: O("adfihsDFC", { L: NUM, I: TEXT, P: TEXT }, "dirsfirst noreport"), names: true },
  jq: { o: O("rcnesSMaj", {}, "raw-output compact-output null-input exit-status slurp sort-keys"), files: "pattern", first: (t) => !/\b(env|import|include|input_filename|modulemeta|get_search_list|debug|stderr|halt_error)\b|\$ENV|\$__/.test(t) },
  sed: { o: O("nEr"), files: "pattern", first: (t) => /^\s*(\d+|\$)?(,(\d+|\$))?p(;\s*(\d+|\$)(,(\d+|\$))?p)*;?\s*$/.test(t), need: /^-\w*n/ }, find: { own: find }, git: { own: git }, cd: {},
};
const DIFF = "stat name-only name-status numstat shortstat summary patch no-patch no-color ignore-all-space ignore-space-change word-diff minimal", LOG = "oneline graph all decorate no-merges merges first-parent reverse follow no-decorate abbrev-commit branches tags remotes", FMT = /^(?!.*%G)[^\0]*$/;      // (%G starts gpg)
const DV = { unified: NUM, "diff-filter": /^[a-zA-Z]+$/, stat: NUM, ...COLOR }, LV = { since: TEXT, until: TEXT, after: TEXT, before: TEXT, author: TEXT, grep: TEXT, format: FMT, pretty: FMT, date: TEXT, "max-count": NUM, skip: NUM, decorate: /^\w+$/, abbrev: NUM };
// shows: it prints what files hold (names of the commits' files are asked first)
const G = {
  status: { o: O("sbv", { u: /^(no|normal|all)$/ }, "short branch porcelain ignored long show-stash", { porcelain: /^(v1|v2)$/, "untracked-files": /^(no|normal|all)$/ }), names: true },
  log: { o: O("p", { n: NUM, S: TEXT, G: TEXT, U: NUM }, `${LOG} ${DIFF}`, { ...LV, ...DV }), num: true, shows: (l) => l.some((t) => /^-(p|U)|^--(patch|unified|word-diff)/.test(t)) }, diff: { o: O("pwbM", { U: NUM }, `${DIFF} cached staged check merge-base`, DV), shows: () => true }, show: { o: O("pswb", { U: NUM }, `${DIFF} oneline`, { ...DV, format: FMT, pretty: FMT }), shows: () => true },
  blame: { o: O("wensl", { L: TEXT }) }, "ls-files": { o: O("comdsz", {}, "cached others modified deleted stage exclude-standard error-unmatch"), names: true }, "rev-parse": { o: O("", {}, "show-toplevel abbrev-ref short verify git-dir absolute-git-dir git-common-dir is-inside-work-tree symbolic-full-name show-prefix all", { short: NUM }), names: true },
  describe: { o: O("", {}, "tags always long all dirty", { abbrev: NUM }), names: true }, shortlog: { o: O("sne", {}, "summary numbered email all"), names: true }, "ls-tree": { o: O("rtdz", {}, "name-only full-tree"), names: true }, branch: { o: O("arv", {}, "all remotes list show-current verbose"), most: 0 }, remote: { o: O("v"), most: 0 }, tag: { o: O("l", {}, "list"), most: 0 },
  stash: { word: "list" }, worktree: { word: "list" }, grep: { o: O("nilcowvEFPhHI", { A: NUM, B: NUM, C: NUM, e: TEXT }, "ignore-case line-number files-with-matches count word-regexp fixed-strings extended-regexp"), pattern: true },
};

P.dir = P.ls;      // (GNU's, also in Git Bash)
/** The words after the program: {opts, args, e: -e was given}, or null when an option is not on the list. In the way getopt reads them. */
function options(w, o, num, apart) {
  const opts = [], args = []; let e = false;
  for (let i = 0; i < w.length; i++) {
    const t = w[i].t; if (t === "--") { args.push(...w.slice(i + 1)); break; } if (!/^-./.test(t)) { args.push(w[i]); continue; } opts.push(t);
    if (t.startsWith("--")) { let [, n, v] = /^--([^=]*)(?:=([\s\S]*))?$/.exec(t); if (v === undefined && apart?.test(n)) v = w[++i]?.t; if (v === undefined ? !o.l.has(n) : !Object.hasOwn(o.lv, n) || !o.lv[n].test(v)) return null; if (n === "regexp") e = true; continue; }
    if (num && /^-\d+$/.test(t)) continue;
    for (let k = 1; k < t.length; k++) { const c = t[k]; if (o.f.includes(c)) continue; if (!Object.hasOwn(o.v, c)) return null; const v = t.slice(k + 1) || w[++i]?.t; if (v === undefined || !o.v[c].test(v)) return null; if (c === "e") e = true; break; }
  }
  return { opts, args, e };
}
/** Secret by its name, or by what a link leads to. roots: the project's folders (a folder above them doesn't count). */
function secretAt(p, roots = []) { if (isSecret(p)) return true; const r = real(p); for (const x of roots) { const rel = path.relative(real(x), r); if (rel && !rel.startsWith("..") && !path.isAbsolute(rel)) return isSecret(rel); } return isSecret(r); }
/** Is a secret file somewhere in this folder? Also true when there is too much to look through. skip(name, is a folder, where it is): the program doesn't go there. */
let last = "";        // the name of the last one that was found, for the card
function holdsSecret(dir, roots, skip) {
  let n = 0; last = ""; const is = (name) => isSecret(name) && !!(last = name); const go = (d, all) => { let l; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { return false; } return l.some((e) => {
    const sub = e.isDirectory(); if (skip(e.name, sub, path.join(d, e.name))) return false; if (++n > 30000) return true; if (e.name === ".git" && !all) return keyed(path.join(d, e.name)); if (!sub) return is(e.name) || all; return go(path.join(d, e.name), all || isSecret(e.name)); }); };
  try { return fs.statSync(dir).isDirectory() ? go(dir, secretAt(dir, roots)) : secretAt(dir, roots); } catch { return false; }
}
/** Every working copy has a .git: it only counts when a password or a token stands in its settings. */
const keyed = (git) => { try { return fs.statSync(git).isDirectory() && /:\/\/[^/\s]*@|extraheader|passw|token|secret/i.test(fs.readFileSync(path.join(git, "config"), "utf8")); } catch { return false; } };
const FIND = Object.fromEntries([..."name iname path ipath wholename regex iregex type maxdepth mindepth size mtime mmin atime ctime perm user group newer printf".split(" ").map((k) => [`-${k}`, 1]), ..."not a o and or empty print print0 prune executable readable ls true false xdev mount depth".split(" ").map((k) => [`-${k}`, 0]), ["!", 0], ["(", 0], [")", 0]]);
function find(w, ok) { let i = 1; for (; i < w.length && !/^[-(!]/.test(w[i].t); i++) if (!ok(w[i].t, true)) return false; for (; i < w.length; i++) { const n = Object.hasOwn(FIND, w[i].t) ? FIND[w[i].t] : -1; if (n < 0 || (n && !w[i + 1])) return false; if (w[i].t === "-newer" && !ok(w[i + 1].t, true)) return false; i += n; } return true; }
function test(w, ok) { return w.slice(1).every((x) => /^(-[fdesnzLrwx]|=|==|!=|!|-eq|-ne|-gt|-lt|-ge|-le)$/.test(x.t) || (!/^-/.test(x.t) && ok(x.t, true))); }

/** Is this folder in a real working copy? A folder with HEAD, objects and refs in it is a repository of its own, with settings that can start programs. */
function working(at) { for (let d = real(at); ; d = path.dirname(d)) { const has = (n) => fs.existsSync(path.join(d, n)); if (path.basename(d) === ".git" || (has("HEAD") && has("objects") && has("refs"))) return false; if (has(".git")) return true; if (path.dirname(d) === d) return false; } }
const ask = (at, args) => { try { return execFileSync(gitExe(), args, { cwd: at, env: { ...process.env, ...gitSafe(process.env), GIT_OPTIONAL_LOCKS: "0", GIT_NO_LAZY_FETCH: "1", GIT_TERMINAL_PROMPT: "0" }, timeout: 2000, maxBuffer: 8 << 20, stdio: ["ignore", "pipe", "ignore"], windowsHide: true }).toString(); } catch { return null; } };
/** git's own options that change nothing: --no-pager, -C folder. {i: where the command stands, at} */
function before(w, at) { let i = 1; for (;;) { if (w[i]?.t === "--no-pager") i++; else if (w[i]?.t === "-C" && w[i + 1]) { at = path.resolve(at, expand(w[i + 1].t)); i += 2; } else return { i, at }; } }
const DRAWS = /^(-p|-s|-w|-b|-M|-U.*|--(stat.*|name-only|name-status|numstat|shortstat|summary|patch|no-patch|check|word-diff|minimal|unified.*|format.*|pretty.*|oneline|graph|(no-)?decorate.*|color.*|no-color|abbrev.*))$/;
function git(w, ok, start, strange, lax) {
  const { i, at } = before(w, start), sub = w[i]?.t, g = Object.hasOwn(G, sub) ? G[sub] : null, rest = w.slice(i + 1); if (!g || !ok(at, true) || !working(at) || strange.some((d) => within(at, [d]))) return false; if (g.word) return rest.length === 1 && rest[0].t === g.word;
  const a = options(rest, g.o, g.num); if (!a || (g.most !== undefined && a.args.length > g.most)) return false; let files = a.args;
  if (g.pattern) { if (!a.e) files = files.slice(1); if (!files.every((x) => fs.existsSync(path.resolve(at, x.t)))) return false; const l = ask(at, ["ls-files", "-z", "--", ...files.map((x) => x.t)]); if (l === null || (!lax && l.split("\0").some((p) => p && isSecret(p)))) return false; }
  for (const x of files) { if (!ok(x.t, g.names, at)) return false; const m = /^[^:]*:(.+)$/.exec(x.t); if (m && !g.names && !lax && secretAt(path.resolve(at, m[1]))) return false; } if (!g.shows?.(a.opts)) return true;
  // It prints what files hold, old ones too. Git itself says which files that would be, before it runs.
  if (sub === "diff" && a.args.flatMap((x) => x.t.split(/\.{2,3}/)).some((t) => /^[\da-f]{4,64}$/i.test(t) && !fs.existsSync(path.resolve(at, t)) && ask(at, ["rev-parse", "-q", "--verify", `${t}^{commit}`]) === null)) return false;        // (the number of a content: it can be the one of .env)
  if (sub === "show") { if (a.args.some((x) => x.t.includes(":"))) return a.args.length === 1; for (const x of a.args) if (!fs.existsSync(path.resolve(at, x.t)) && ask(at, ["rev-parse", "-q", "--verify", `${x.t}^{commit}`]) === null) return false; }
  const cut = rest.findIndex((x) => x.t === "--"), head = (cut < 0 ? rest : rest.slice(0, cut)).map((x) => x.t), keep = []; for (let k = 0; k < head.length; k++) { if (/^-[nSG]$/.test(head[k])) keep.push(head[k], head[++k]); else if (head[k] === "-U") k++; else if (!DRAWS.test(head[k])) keep.push(head[k]); }
  const opts = keep.filter((t, k) => /^-./.test(t) || /^-[nSG]$/.test(keep[k - 1] || "")), revs = keep.filter((t, k) => !(/^-./.test(t) || /^-[nSG]$/.test(keep[k - 1] || "")));
  const names = ask(at, [sub, ...(sub === "diff" ? [] : ["--format="]), ...opts, "--name-only", "--no-renames", "-z", ...revs, ...(cut < 0 ? [] : rest.slice(cut).map((x) => x.t))]); return names !== null && (lax || !names.split(/[\0\n]/).some((p) => p && isSecret(p)));
}

/** The short options that were given, without the values that are glued to one of them. */
const letters = (opts, o) => { const out = new Set(); for (const t of opts) if (/^-[^-]/.test(t)) for (const c of t.slice(1)) { out.add(c); if (Object.hasOwn(o.v, c)) break; } return out; };
/** Which files a recursive grep leaves out: --include, --exclude, --exclude-dir. */
function leaves(opts) {
  const of = (n) => opts.filter((t) => t.startsWith(`--${n}=`)).map((t) => { try { return pattern(t.slice(n.length + 3)); } catch { return n === "include" ? /^/ : /^\b$/; } }), take = of("include"), drop = of("exclude"), dirs = of("exclude-dir");
  return (n, dir) => (dir ? dirs.some((r) => r.test(n)) : drop.some((r) => r.test(n)) || (!!take.length && !take.some((r) => r.test(n))));
}
/** One command, its words literal: does it only read? roots: where it may look. own: the project's folders. lax: files with passwords are no obstacle. */
function reads(w, at, { roots, own = roots, strange, lax }) {
  const p = w[0].t, r = Object.hasOwn(P, p) ? P[p] : null; if (!r || p === "cd") return false; if (r.any) return true;
  const ok = (t, names, from = at) => { const f = path.resolve(from, expand(t)); return t.length < 4000 && f !== path.parse(f).root && within(f, roots) && (names || lax || (!isSecret(t) && !secretAt(f, own))); };
  if (r.own) return !!r.own(w, ok, at, strange, lax);
  const a = options(w.slice(1), r.o, r.num, r.apart); if (!a || (r.need && !a.opts.some((t) => r.need.test(t)))) return false; if (r.files === "text") return true; let l = a.args; const on = letters(a.opts, r.o), quiet = (GREPS.test(p) || p === "rg") && ["l", "L", "c", "q"].some((c) => on.has(c)) && r.o.f.includes([...on].find((c) => "lLcq".includes(c)));       // only names, or a number
  if (r.files === "pattern" && !a.e) { if (!l.length || (r.first && !r.first(l[0].t))) return false; l = l.slice(1); } if (r.most !== undefined && l.length > r.most) return false; if (!l.every((y) => ok(y.t, r.names || quiet))) return false;
  return lax || quiet || !((r.deep || ((GREPS.test(p) || p === "diff") && (on.has("r") || a.opts.includes("--recursive")))) && (l.length ? l.map((y) => path.resolve(at, expand(y.t))) : [at]).some((d) => holdsSecret(d, own, p === "rg" ? skips(w, hidden(a.opts), at) : p === "diff" ? () => false : leaves(a.opts))));
}
const GREPS = /^[ef]?grep$/;
/** rg looks into hidden files too: --hidden, "-.", or -u twice. */
const hidden = (opts) => { const l = opts.filter((t) => /^-[^-]/.test(t)).join(""); return opts.includes("--hidden") || l.includes(".") || (l.match(/u/g) || []).length + opts.filter((t) => t === "--unrestricted").length > 1; };
/** What rg leaves out. The last -g that fits decides, and one without "!" brings hidden names back: `rg -g '*' key` prints .env. A glob with a folder in it counts from where rg runs. */
function skips(w, all, at) {
  const G = /^-[nilcovwxFSsHIPNu.]*g([\s\S]*)$/, each = (t) => { const m = /^(.*?)\{([^{}]*)\}(.*)$/s.exec(t); return m ? m[2].split(",").flatMap((x) => each(`${m[1]}${x}${m[3]}`)) : [t]; };
  const re = (t) => { const g = t.replace(/^\//, "").replace(/\/$/, ""), p = g.replace(/(\*\*\/)+/g, "**/"); if (p.split("*").length > 9) throw new Error("too many"); return `${/^\/|\/./.test(t) ? "" : "(?:.*/)?"}${p.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*\*\/|\*+|\?/g, (m) => (m === "**/" ? "(?:.*/)?" : m === "?" ? "[^/]" : m === "*" ? "[^/]*" : ".*"))}`; };
  const l = w.flatMap((x, i) => { const m = /^--(i?glob)(?:=([\s\S]*))?$/.exec(x.t), g = !m && G.exec(x.t), t = m ? m[2] ?? w[i + 1]?.t : g ? g[1] || w[i + 1]?.t : ""; return t ? [{ no: t[0] === "!", t: t.replace(/^!/, ""), any: m?.[1] === "iglob" }] : []; });
  for (const g of l) try { g.re = new RegExp(`^(?:${each(g.t).map(re).join("|")})$`, g.any ? "i" : ""); } catch { /* it can't be read: then it leaves nothing out */ } const some = l.some((g) => !g.no);
  return (n, dir, p) => { const rel = path.relative(at, p).split(path.sep).join("/"); let v = 0; for (const g of l) if (g.no ? g.re?.test(rel) : !g.re || rel.startsWith("..") || g.re.test(rel)) v = g.no ? -1 : 1; return v < 0 || (!v && ((!all && n[0] === ".") || (!dir && some))); };
}
/** It only reads, and what it prints holds a file with passwords. */
const showsSecret = (w, at, own, strange = []) => !w.some((x) => x.raw) && !reads(w, at, { roots: ["/", path.parse(at).root], own, strange }) && reads(w, at, { roots: ["/", path.parse(at).root], own, strange, lax: true });

/** Only reads, everything it names is inside `roots`, and no secret file is printed. strange: folders whose authors he does not trust; Git obeys their settings. */
function plainRead(cmd, { cwd, roots, strange = [] }) {
  const { bad, list } = read(cmd); if (bad || !list.length || !within(cwd, roots)) return false; let at = cwd;
  for (const x of list) {
    if (x.k !== "cmd" || x.docs.length || !x.w.length || x.end === "&") return false; if (x.redir.some((r) => r.to.raw || !((r.op === ">&" && /^[12]$/.test(r.to.t)) || (/^&?>>?$/.test(r.op) && r.to.t === "/dev/null")))) return false; if (x.w.some((y) => y.raw)) return false;
    const w = x.w; if (w[0].t === "cd") { if (w.length !== 2 || /^-/.test(w[1].t)) return false; at = path.resolve(at, expand(w[1].t)); if (!within(at, roots)) return false; continue; }
    if (!reads(w, at, { roots, strange })) return false;
  }
  return true;
}

// ---------- does it touch a repository he locked?
/** This one command only reads, wherever it looks. (Reading a locked repository is always fine.) */
function only(w) {
  if (w.some((x) => x.subs?.length) || !Object.hasOwn(P, w[0].t)) return false; const r = P[w[0].t], yes = () => true; if (r.any || w[0].t === "cd") return true; if (w[0].t === "find") return find(w, yes); if (w[0].t === "test") return true; let o = r, l = w.slice(1);
  if (w[0].t === "git") { const { i } = before(w, "/"); o = Object.hasOwn(G, w[i]?.t) ? G[w[i].t] : null; l = w.slice(i + 1); if (!o) return false; if (o.word) return l.length === 1 && l[0].t === o.word; }
  const a = options(l, o.o, o.num, o.apart); return !!a && (o.most === undefined || a.args.length <= o.most) && (!o.need || a.opts.some((t) => o.need.test(t))) && (!o.first || (!!a.args.length && o.first(a.args[0].t)));
}
const glob = (t) => new RegExp(`^${t.split(/(\*+|\?|\[[^\]]*\]|\{[^}]*\})/).map((x) => (/^[*{]/.test(x) ? ".*" : /^[?[]/.test(x) ? "." : x.replace(/[.+^${}()|[\]\\]/g, "\\$&"))).join("")}`);
const WIDE = /^(find|fd|rsync|tar|unzip|git|xargs|chmod|chown|rm|mv|patch|prettier|eslint|black|ruff)$/;        // these go through every folder below the one they run in
/** Would this command do more than read in `dir`? It runs there, or names something in it or a folder around it. What can't be told counts. */
function touches(cmd, { cwd, dir }) {
  const inside = (p) => within(p, [dir]), name = same(path.basename(dir)), home = real(dir), has = (t) => same(t).split(/[/\\]/).includes(name);
  if (process.platform === "win32") cmd = String(cmd).replace(/\b(cmd(?:\.exe)?)\s+\/\/?[ck](?=\s)/gi, "$1");        // (its /c is no folder)
  for (const { w, at, cmd: c, bad, text } of starts(cmd, cwd)) {
    // (a word may be one path with a space or a quote in it, or a text with paths in it: both are looked at)
    const names = (t) => {
      if (!t || t.length > 4000) return false; if (/[\s'"();]/.test(t) && [...new Set([...t.split(/[\s'"();=,]+/), ...[...t.matchAll(/(["'`])([^"'`\n]+)\1/g)].map((m) => m[2])])].some((x) => x && x !== t && (/[/\\]/.test(x) || same(x) === name) && names(x))) return true; if (/[$`]/.test(t)) return has(t);
      if (at === null && !path.isAbsolute(expand(t))) return has(t) || /[*?[{]/.test(t); const f = path.resolve(at || "/", expand(t)); if (!/[*?[{]/.test(f)) return inside(f);
      const seg = f.split(path.sep); return [home, dir].some((d) => { const n = d.split(path.sep).length; return (seg.length >= n ? glob(seg.slice(0, n).join(path.sep)) : glob(f)).test(d); });
    };
    if (bad && text !== undefined) { if (same(text).includes(name)) return true; continue; }
    const out = (c?.redir || []).filter((r) => />/.test(r.op) && r.op !== ">&" && r.to.t !== "/dev/null").map((r) => r.to.t); if (out.some(names)) return true; if (!w.length || /^(cd|pushd|popd)$/.test(base(w[0].t)) || only(w)) continue; if (at === null || inside(at)) return true;
    const parts = [...new Set(w.slice(1).flatMap((x) => [x.t, ...(/^-\w./.test(x.t) ? [x.t.slice(2)] : []), ...(/[=:,]/.test(x.t) ? x.t.split(/[=:,]/) : [])]).filter(Boolean))]; if (parts.some(names)) return true;
    // a folder around it: "rm -rf ..", "find .. -delete", "make -C ..", and programs that go through everything where they run
    const above = (p) => within(dir, [p]); if (parts.some((t) => /^\.{1,2}$|[/\\]|^~/.test(t) && !/[*?[{$`]/.test(t) && above(path.resolve(at, expand(t)))) || (above(at) && WIDE.test(base(w[0].t)))) return true;
  }
  return false;
}
module.exports = { plainRead, showsSecret, only, touches, secretAt, lastSecret: () => { const t = last; last = ""; return t; } };
