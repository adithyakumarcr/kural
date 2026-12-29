// Does a command change main (master, or the branch the repository calls its own)? Then it asks in every mode, and "Always" doesn't
// cover it (rules that don't bend, 3). The branch is read now, from Git's own files: the list of the page can be old, and the command
// itself may switch first. A branch or a folder that is not known (a variable, a new temporary folder) is left to the guard, which sees the
// real one (../guard.js); it asks here only when the guard can't see the call (unseen: a whole path, sudo, a login shell).
const fs = require("fs"), path = require("path"), { starts, base } = require("./shell"), { RUNS } = require("./code"), { expand, follow } = require("./paths"), { note } = require("./scripts");
const text = (...f) => { try { return fs.readFileSync(path.join(...f), "utf8"); } catch { return ""; } }, ref = (t) => /^ref: refs\/heads\/(.+?)\s*$/m.exec(t)?.[1] || "";
/** Where the disk makes no difference between MAIN and main, the branch is the same one. */
const low = (b) => (/^(darwin|win32)$/.test(process.platform) ? b.toLowerCase() : b);
/** {dir: its Git folder, common, on: branch, "" = no branch, def} */
function open(dir) { const common = note(`\0git ${dir}`, path.resolve(dir, text(dir, "commondir").trim() || ".")), away = [text(dir, "rebase-merge/head-name"), text(dir, "rebase-apply/head-name")].map((t) => /refs\/heads\/(.+?)\s*$/.exec(t)?.[1]).find(Boolean); return { dir, common, on: ref(text(dir, "HEAD")) || away || "", def: /refs\/remotes\/origin\/(.+?)\s*$/.exec(text(common, "refs/remotes/origin/HEAD"))?.[1] || "" }; }
/** (bound.js wants the folder too: "git commit -a" takes what stands in it) */
const top = (d, dir) => { note(`\0top ${d}`, dir); return open(dir); };
/** The repository of a folder, or null: not in Git. */
function repo(at) {
  for (let d = at; ; d = path.dirname(d)) {
    const g = path.join(d, ".git"); let s = null; try { s = fs.statSync(g); } catch { /* go up */ }
    if (s) return top(d, s.isDirectory() ? g : path.resolve(d, /^gitdir: (.+?)\s*$/m.exec(text(g))?.[1] || "."));
    if (path.dirname(d) === d) return null;
  }
}
const FREE = new Set("add am-i annotate apply archive bisect blame bundle cat-file check-attr check-ignore checkout-index clean clone config count-objects credential describe diff diff-files diff-index diff-tree difftool fetch for-each-ref format-patch fsck gc grep hash-object help init lfs log ls-files ls-remote ls-tree maintenance merge-base merge-file merge-tree mergetool mv name-rev notes range-diff read-tree reflog remote repack rerere restore rev-list rev-parse rm shortlog show show-branch show-ref sparse-checkout stash status submodule switch checkout tag var verify-commit verify-tag version whatchanged worktree write-tree commit-tree prune pack-refs".split(" "));
const MOVES = new Set(["commit", "merge", "rebase", "reset", "cherry-pick", "revert", "pull", "am"]), WITH = /^(-C|-c|--git-dir|--work-tree|--namespace|--exec-path|--config-env)$/;
const SUBS = "commit|merge|rebase|reset|cherry-pick|revert|pull|push|update-ref", CODE = new RegExp(`["'\`\\s/]git["'\`]?[\\s,][^\\n;]{0,160}?\\b(${SUBS})\\b[^\\n;]{0,80}`), PLAIN = new RegExp(`/git\\s[^\\n;]{0,160}?\\b(${SUBS})\\b`);
/** For the text of a program that starts others: is this folder on main, or does it send to it? */
const touchesMain = (at, m) => { const r = at && repo(at), b = r?.on; return !!r && (b === "main" || b === "master" || b === "trunk" || b === r.def || (/^(push|update-ref)$/.test(m[1]) && /\b(main|master|trunk)\b/.test(m[0]))); };
/** gh and glab: do these words merge, or change main, on the server? They may have options in front ("gh pr -R acme/cell merge 3"), and "api" can do everything. is(branch): that is main there, or none was named. */
const VAL = /^(-[RXfFHqtp]|--(repo|method|field|raw-field|header|input|jq|template|preview|cache|hostname))$/;
function onServer(l, is) {
  const words = [], fields = {}; let how = "", body = false; for (let i = 0; i < l.length; i++) {
    const m = /^(--[\w-]+)=([\s\S]*)$/.exec(l[i]) || /^(-[RXfFHqtp])([\s\S]+)$/.exec(l[i]), o = m ? m[1] : l[i]; if (!/^-./.test(o)) { words.push(o); continue; } const v = m ? m[2].replace(/^=/, "") : VAL.test(o) ? l[++i] || "" : "";
    if (/^(-X|--method)$/.test(o)) how = v.toUpperCase(); else if (/^(-[fF]|--(raw-)?field)$/.test(o)) { body = true; const n = v.indexOf("="); if (n > 0) fields[v.slice(0, n)] = v.slice(n + 1); } else if (o === "--input") body = true;
  }
  const [a, b] = words, api = words[1] || ""; if (/^(pr|mr)$/.test(a)) return b === "merge" || b === "accept" ? "It merges on the server." : ""; if (a !== "api" || (how || (body ? "POST" : "GET")) === "GET") return ""; const path = (() => { try { return decodeURIComponent(api); } catch { return api; } })().split("?")[0], short = (t) => String(t || "").replace(/^refs\//, "").replace(/^heads\//, "");
  if (/^\/?graphql$/.test(path)) return /\b(mergePullRequest|enablePullRequestAutoMerge|mergeBranch)\b/.test(fields.query) ? "It merges on the server." : /\b(createCommitOnBranch|updateRefs?|deleteRef)\b/.test(fields.query) ? "It may change the main branch on the server." : "";
  if (/\/(pulls|merge_requests)\/[^/]+\/merge$|\/merges$|\/merge-upstream$/.test(path)) return "It merges on the server."; const ref = /\/git\/refs\/(heads\/.+)$/.exec(path)?.[1] || (/\/git\/refs$/.test(path) && /^refs\/heads\//.test(fields.ref || "") ? fields.ref : ""), files = /\/contents(\/|$)|\/repository\/(files\/|commits$)/.test(path), to = ref || (files ? fields.branch || /[?&]branch=([^&]+)/.exec(api)?.[1] || "" : null);
  return to !== null && is(short(to)) ? `It changes ${short(to) || "the main branch"} on the server.` : "";
}
/** What "git push" without a branch sends when the settings say it: remote.<name>.push, from the repository's own file or from -c. */
const pushes = (conf, set, to) => [...[...conf.matchAll(/^\s*\[remote "([^"]+)"\]([^[]*)/gm)].filter((m) => !to || m[1] === to).flatMap((m) => [...m[2].matchAll(/^\s*push\s*=\s*"?([^\s"]+)/gim)].map((x) => x[1])), ...set.flatMap((t) => /^remote\..+\.push=(.+)$/i.exec(t)?.[1] || [])].map((t) => ({ t, raw: false }));
/** Does a refspec with a star reach this branch on the server? */
const star = (t, b) => { const to = t.replace(/^\+/, "").split(":").pop(), [a, ...z] = (/^refs\//.test(to) ? to : `refs/heads/${to}`).split("*"), n = `refs/heads/${b}`; return n.length >= a.length + z.join("*").length && n.startsWith(a) && n.endsWith(z.join("*")); };
// They make the commit of a release, and some send it.
const RELEASES = /^(standard-version|commit-and-tag-version|release-it|semantic-release|lerna|bumpversion|bump2version|bump-my-version)$/;
/** Why it changes main, or "". Reads the scripts it starts too. */
function changesMain(cmd, cwd) {
  const on = new Map(); let why = ""; if (String(cmd).length > 1 << 18) return why;        // (far.js asks)
  const it = starts(cmd, cwd, { files: true }), told = (x, at) => { if (!x.raw || !/[$`]/.test(x.t)) return x; const l = it.fill(x, at).l.filter((t) => !/[$`]/.test(t)), t = l.find((t) => /(^|[:/+])(main|master|trunk)$/.test(t)) ?? l[0]; return t === undefined ? x : { ...x, t, raw: false }; };       // B=main; git push origin $B
  for (const y of it) {
    const w = y.w.map((x) => told(x, y.at)), { at, bad, text: all, sure, opaque, code } = y;
    if (code !== undefined) { const m = (RUNS.test(code) || (/^(perl|ruby|php)/.test(y.prog || "") && code.includes("`"))) && CODE.exec(code); if (m && touchesMain(cwd, m)) why ||= "It may change the main branch."; continue; }
    if (opaque || bad) { const m = PLAIN.exec(all || "") || (y.unseen && CODE.exec(` ${all}`)); if (m && touchesMain(cwd, m)) why ||= "It may change the main branch."; if (opaque || !w.length) continue; }
    if (!w.length) continue; const p = base(w[0].t); if (p === "gh" || p === "glab") { const r = at && repo(at), t = onServer(w.slice(1).map((x) => x.t), (b) => !b || /^(main|master|trunk)$/i.test(b) || b === r?.def); if (t) return t; continue; } if (/^git-(filter-repo|filter-branch)$/.test(p)) return "It rewrites the history."; if (RELEASES.test(p) || (/^(npm|pnpm|yarn)$/.test(p) && w[1]?.t === "version" && w.slice(2).some((x) => !/^-/.test(x.t)) && !w.some((x) => x.t === "--no-git-tag-version"))) { const l = w.slice(1).map((x) => x.t), r = at && !l.some((t) => /^(--dry-run|--help|-h|--version|-v|-d)$/.test(t)) && (p !== "lerna" || /^(version|publish)$/.test(l[0])) ? repo(at) : null, b = r && (on.has(r.dir) ? on.get(r.dir) : r.on); if (b && (/^(main|master|trunk)$/.test(b) || b === r.def)) why ||= `It changes ${b}.`; continue; } if (p !== "git") continue; const blind = !!y.unseen || /[\\/]/.test(w[0].t);
    let i = 1, dir = at, own; while (w[i] && /^-/.test(w[i].t)) { const o = w[i].t; if (o === "-C") dir = w[i + 1]?.raw || dir === null ? null : follow(dir, expand(w[i + 1]?.t || ".")); else if (/^--git-dir/.test(o)) { const v = o.includes("=") ? { ...w[i], t: o.slice(10) } : w[i + 1]; own = !v || v.raw ? null : expand(v.t); } i += WITH.test(o) ? 2 : 1; } if (own) own = dir === null && !path.isAbsolute(own) ? null : path.resolve(dir || "/", own);
    const sub = w[i]?.t || "", l = w.slice(i + 1), t = l.map((x) => x.t), cut = t.indexOf("--"), opts = (cut < 0 ? t : t.slice(0, cut)).filter((x) => /^-./.test(x)), args = (cut < 0 ? l : l.slice(0, cut)).filter((x) => !/^-./.test(x.t)), has = (re) => opts.some((o) => re.test(o)); if (!sub) continue; if (!sure && !/^[a-z-]+$/.test(sub)) continue;
    const r = own !== undefined ? (own === null ? undefined : fs.existsSync(path.join(own, "HEAD")) ? open(own) : null) : dir === null ? undefined : repo(dir), key = r?.dir || String(dir), is = (b) => !!b && (/^(main|master|trunk)$/.test(low(b)) || low(b) === low(r?.def || "")), short = (b) => b.replace(/^\+/, "").replace(/^(refs\/)?heads\//, ""), here = on.has(key) ? on.get(key) : r === undefined ? null : r ? r.on : "";        // null: not known
    const onMain = here === null ? blind : is(here), name = here && is(here) ? here : r?.def || "main", hit = (s) => { why ||= s; }, that = here === null ? "It may change the main branch." : `It changes ${name}.`;
    if (r === null && !on.has(key)) { if (/^(init|clone)$/.test(sub)) on.set(key, null); else if (!on.has(key) && sub !== "push") continue; }
    if (sub === "switch" || sub === "checkout") {
      const made = opts.findIndex((o) => /^-[bBcC]$|^--(create|force-create|orphan)$/.test(o)); if (made >= 0) { const b = args[0]; if (/^-[BC]$|force-create/.test(opts[made]) && (!b || (b.raw && blind) || is(short(b.t)))) hit(`It moves ${b && !b.raw ? short(b.t) : "main"}.`); on.set(key, !b || b.raw ? null : b.t); }
      else if (args.length && (sub === "switch" || (cut < 0 && args.length === 1))) { const b = args[0]; if (b.raw || b.t === "-") on.set(key, null); else if (has(/^(-d|--detach)$/)) on.set(key, ""); else if (sub === "switch" || !r || fs.existsSync(path.join(r.common, "refs/heads", b.t)) || is(b.t) || text(r.common, "packed-refs").includes(` refs/heads/${b.t}\n`)) on.set(key, b.t); else if (!/^\.|\//.test(b.t) && !fs.existsSync(path.resolve(dir, b.t))) on.set(key, /^[\da-f]{7,40}$|[~^@]/.test(b.t) ? "" : b.t); }
      continue;
    }
    if (sub === "symbolic-ref") { if (args.length > 1) { on.set(key, args[1].raw ? null : short(args[1].t)); } continue; }
    if (MOVES.has(sub)) {
      if (has(/^--(abort|quit|dry-run|show-current-patch)$/)) continue; if (sub === "reset" && !args.some((x) => !/^(HEAD|@)$/.test(x.t))) continue;
      const onto = sub === "rebase" ? args.filter((x) => !/^(-x|--exec|--onto|-s|--strategy|-X|--strategy-option|-C)$/.test(l[l.indexOf(x) - 1]?.t || "")) : []; if (onto.length > 1) { const b = onto.at(-1); if ((b.raw && blind) || is(short(b.t))) hit(`It changes ${b.raw ? "a branch" : b.t}.`); on.set(key, b.raw ? null : b.t); continue; } if (onMain) hit(that); else if (sub === "pull" && args.slice(1).some((x) => x.t.includes(":") && ((x.raw && blind) || is(short(x.t.split(":").pop()))))) hit(`It changes ${name}.`); continue;
    }
    if (sub === "send-pack" && has(/^--stateless-rpc$/)) continue; if (sub === "push" || sub === "send-pack") {        // (its parent, git push, has asked)
      if (has(/^--(all|mirror|branches)$/)) { hit("It sends every branch, main too."); continue; } const conf = r ? text(r.common, "config") : "", set = w.slice(1, i).flatMap((x, k) => (/^-c$/.test(x.t) ? [w[k + 2]?.t || ""] : [])), given = args.slice(1).filter((x) => x.t !== "tag"), refs = given.length ? given : pushes(conf, set, args[0]?.t), all = (t) => [...new Set(["main", "master", "trunk", r?.def])].some((b) => b && star(t, b));
      if ((!given.length && /^\s*\[push\][^[]*?^\s*default\s*=\s*"?matching/im.test(conf)) || (!given.length && set.some((t) => /^push\.default=matching$/i.test(t))) || refs.some((x) => /^\+?:$/.test(x.t) || (x.t.includes("*") && all(x.t)))) { hit("It sends every branch, main too."); continue; }
      if (!refs.length) { const  up = here && new RegExp(`\\[branch "${here.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"\\][^[]*?merge = refs/heads/(\\S+)`).exec(conf)?.[1]; if ((args[0]?.raw && blind) || onMain || (up && is(up))) hit(here === null ? "It may send main to the server." : `It sends ${onMain ? name : up || "main"} to the server.`); continue; }
      for (const x of refs) { const to = short(x.t.split(":").pop()); if ((x.raw && blind) || is(to) || ((to === "HEAD" || to === "@") && onMain)) hit(x.raw ? "It may send main to the server." : has(/^(-d|--delete)$/) || /^\+?:/.test(x.t) ? `It deletes ${to} on the server.` : `It sends ${to === "HEAD" || to === "@" ? name : to} to the server.`); } continue;
    }
    if (sub === "fetch") { for (const x of args.slice(1)) if (x.t.includes(":") && ((x.raw && blind) || is(short(x.t.split(":").pop())))) hit(`It changes ${name}.`); continue; }
    if (sub === "branch") { if (has(/^-[a-zA-Z]*[fdDmMcC]|^--(force|delete|move|copy)$/) && (args.some((x) => (x.raw && blind) || is(short(x.t))) || (has(/^-[mM]$|^--move$/) && args.length < 2 && onMain))) hit(`It changes ${args.map((x) => short(x.t)).find(is) || name}.`); continue; }
    if (sub === "worktree") { const n = t.indexOf("-B"); if (n >= 0 && ((l[n + 1]?.raw && blind) || is(t[n + 1]))) hit(`It moves ${t[n + 1]}.`); continue; }
    if (sub === "update-ref") { if (has(/^--stdin$/) || (blind && args.some((x) => x.raw)) || is(short(args[0]?.t || "")) || (args[0]?.t === "HEAD" && onMain)) hit(that); continue; }
    if (/^(filter-branch|filter-repo|fast-import|replace)$/.test(sub) || (sub === "lfs" && args[0]?.t === "migrate")) { hit("It rewrites the history."); continue; }
    if ((w[i].raw ? blind : !FREE.has(sub)) && onMain) hit(`Kural doesn't know \`git ${sub}\`, and this is ${name}.`);        // an alias can be anything
  }
  return why;
}
module.exports = { changesMain, repo, open };
