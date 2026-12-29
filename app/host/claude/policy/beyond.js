// What "Always in this chat" never covers for a command (testers D5, D6): it reads a file that may hold a password, or it writes, moves or links
// something outside the project. The words of the command are read, and the scripts it starts. What it doesn't see: a program that opens such a file
// by itself (its own code decides that), and names that come out of a pipe (… | xargs rm).
const fs = require("fs"), os = require("os"), path = require("path"), { within, expand, follow, real, privateFolder, PRIVATE } = require("./paths"), { starts, base, CODE, SOURCE, pattern, match } = require("./shell"), { showsSecret, only, secretAt, lastSecret } = require("./plain"), { isSecret } = require("../../core/secrets");
const home = (p) => { const h = os.homedir(); return p === h || p.startsWith(h + path.sep) ? `~${p.slice(h.length)}` : p; }, opt = (t) => /^-./.test(t), WILD = /[*?[]/;

// ---------- passwords
// These print nothing of a file they name.
const MUTE = /^(ls|stat|test|\[|\[\[|touch|rm|rmdir|unlink|mkdir|chmod|chown|chgrp|cd|pushd|echo|print|printf|export|declare|local|readonly|unset|alias|basename|dirname|realpath|readlink|du|df|tee|which|type|command|for|case|select|function|return|exit|true|false|:)$/;
const PRINT = /^(cat|tac|nl|head|tail|less|more|bat|grep|egrep|fgrep|rg|ag|sed|awk|gawk|mawk|cut|sort|uniq|strings|xxd|od|hexdump|base64|base32|openssl|cp|install|ln|mv|rsync|scp|curl|wget|tar|zip|7z|diff|jq|yq|dd|paste|tr)$/;
const FIRST = /^(grep|egrep|fgrep|rg|ag|sed|awk|gawk|mawk|jq|yq)$/, LAST = /^(cp|install|rsync|scp)$/, NOT = /^--(exclude|ignore|include|glob|iglob|git-dir|work-tree|exclude-dir|ignore-path|ignore-file)\b/, VALUE = /^(--(exclude|ignore|include|glob|iglob|exclude-dir|ignore-path|git-dir|work-tree|message)|-g|-m|-am)$/;
const SAMPLES = [".env", ".env.local", ".npmrc", ".netrc", "id_rsa", "id_ed25519", "x.pem", "x.key", "credentials.json", "secrets.json"];
// These print a login of his.
const TOKEN = /^(gh auth (token|status .*(-t|--show-token)\b)|glab (config get token|auth status .*(-t|--show-token)\b)|git credential(-\S+)? (fill|get)\b|aws configure export-credentials|gcloud auth (application-default )?print-\S*token|az account get-access-token|kubectl config view .*--raw|(npm|pnpm|yarn) config get \S*(_auth|token|password)|pass (show|-c)|gopass show|op (read|item get)|bw get|gpg2? .*--export-secret|heroku auth:token|vault (read|kv get|print token))\b/i;
/** Behind a wrapper (sudo, xargs, find -exec) any word may be the program: only those that can be one. */
const program = (w, c, sure) => { if (sure || !w.length) return !!w.length; const i = (c?.w.length || 0) - w.length, up = c?.w[i - 1]?.t || "", first = base(c?.w.find((x) => !/^\w+=/.test(x.t))?.t || ""); return !/^[-!(){}*]|=|^\.{1,2}\//.test(w[0].t) && !isSecret(w[0].t) && (first !== "find" || /^-(exec|execdir|ok|okdir)$/.test(up)); };
/** The file with passwords that this text names, or "". inGit: it may only be in an old commit. */
function secretIn(t, at, own, inGit) {
  if (!t || t.length > 4000 || /:\/\//.test(t)) return ""; const abs = follow(at || "/", expand(t));
  if (WILD.test(t)) { const n = path.basename(t), dot = (x) => x[0] !== "." || n[0] === "."; if (isSecret(t)) return t; if (WILD.test(path.dirname(t)) || at === null) { try { const re = pattern(n); return n[0] !== "*" && SAMPLES.some((x) => dot(x) && re.test(x)) ? t : ""; } catch { return ""; } } const hit = match(t, at).find((f) => dot(path.basename(f)) && secretAt(f, own)); return hit ? path.basename(hit) : ""; }
  if (!isSecret(t) && !(at !== null && secretAt(abs, own))) return ""; const there = at !== null && fs.existsSync(abs); return there || inGit || /^\.|\.\w+$/.test(path.basename(t)) || /(^|[\\/])\.\w+[\\/]/.test(t) ? path.basename(t) : "";       // ("secret-scan" is no file)
}
/** What stands behind "=", ":", "@", or right behind a short option. */
const parts = (t) => [t, ...(/[=:@,]/.test(t) ? t.split(/[=:@,]/) : []), ...(/^-\w./.test(t) ? [t.slice(2)] : [])].filter(Boolean);
function wordsOf(p, w, file) {
  const l = w.slice(1), out = []; if (p === "find") { l.forEach((x, i) => { if (/^-(i?name|i?path|wholename)$/.test(x.t) && l[i + 1] && !/^(!|-not)$/.test(l[i - 1]?.t || "") && l[i + 2]?.t !== "-prune") out.push(l[i + 1]); }); return out; }
  if (p === "git") { const s = l.findIndex((x, i) => !opt(x.t) && !/^-[Cc]$/.test(l[i - 1]?.t || "")), sub = l[s]?.t; if (!/^(show|cat-file|blame|archive|format-patch|diff|difftool|bundle|hash-object)$/.test(sub) && !(sub === "log" && l.some((x) => /^-[puU]|^--patch/.test(x.t)))) return out; return l.slice(s + 1); }
  let first = FIRST.test(p) && !l.some((x) => /^-\w*[ef]$|^--(regexp|expression)/.test(x.t)); const last = LAST.test(p) && !l.some((x) => /^(-t|--target-directory)/.test(x.t)) ? l.findLast((x) => !opt(x.t)) : null;
  l.forEach((x, i) => { if (/^([ef]?grep|rg|ag|sed)$/.test(p) && (/^(-\w*e|--regexp|--expression)$/.test(l[i - 1]?.t || "") || /^--(regexp|expression)=/.test(x.t))) return; if (NOT.test(x.t) || VALUE.test(l[i - 1]?.t || "") || x === last) return; if (first && !opt(x.t)) { first = false; return; } if (/\s/.test(x.t) || (SOURCE.test(x.t) && !PRINT.test(p))) return; out.push(x); }); return out;
}
function secret(cmd, cwd, { own, strange }) {
  const g = starts(cmd, cwd, { files: true }), done = new Set(), none = new Set(), hit = (t, at, git) => { const k = `${git ? 1 : 0} ${at} ${t}`; if (none.has(k)) return ""; for (const x of new Set(parts(t))) { const y = secretIn(x, at, own, git); if (y) return y; } none.add(k); return ""; };      // (the same word a thousand times, also within one text, is one look at the disk)
  for (const { w, at, sure, cmd: c, bad, text, opaque, code, inline, file } of g) {
    if (w.length && ((base(w[0].t) === "security" && /^(find-(generic|internet)-password|dump-keychain|export)$/.test(w[1]?.t)) || (base(w[0].t) === "secret-tool" && /^(lookup|search)$/.test(w[1]?.t)))) return "your keychain"; if (w.length && TOKEN.test([base(w[0].t), ...w.slice(1).map((x) => x.t)].join(" ").slice(0, 400))) return "a login of yours";
    if (code !== undefined) { if (!inline) continue; if (/\bdotenv\b/.test(code)) return ".env"; for (const m of code.matchAll(/["'`]([^"'`\s]{1,300})["'`]/g)) if (/[./\\]/.test(m[1])) { const y = secretIn(m[1], at, own); if (y) return y; } continue; }
    if ((bad || opaque) && text && !file) for (const t of new Set(text.split(/[\s'"();|&<>=:@,`{}]+/))) if (isSecret(t) && /^\.[^.]|\.\w+$/.test(path.basename(t)) && !/:\/\//.test(t) && (at === null || !/[\\/]?\.git([\\/]|$)/.test(t))) { const p = base(w[0]?.t || ""); if (!MUTE.test(p) && !(SOURCE.test(t))) return path.basename(t); }
    if (c && !done.has(c)) { done.add(c); for (const r of c.redir) if (r.op === "<") for (const t of g.fill(r.to, at).l) { const y = secretIn(t, at, own); if (y) return y; } }
    if (bad || !program(w, c, sure)) continue; const p = base(w[0].t); if (MUTE.test(p) || (file && !PRINT.test(p))) continue; if (at !== null && !file && (lastSecret(), showsSecret(w, at, own, strange))) { const found = lastSecret(), y = wordsOf(p, w, file).map((x) => hit(x.t, at, true)).find(Boolean); return y || found || "*"; }
    for (const v of wordsOf(p, w, file)) for (const t of g.fill(v, at).l) for (const s of /\{[^{}]*,|\s/.test(v.t) ? t.split(/\s+/) : [t]) { const y = hit(s, at, p === "git"); if (y) return y; }
  }
  return "";
}

// ---------- outside the project
const ALL = /^(touch|mkdir|rmdir|rm|unlink|shred|truncate|tee|mv|ln|mkfifo|mknod|rimraf|mkdirp|trash)$/, MODE = /^(chmod|chown|chgrp)$/, OUT = /^(-o|--output|--out|--outfile|--out-file|--out-dir|--outDir|--output-dir|--output-file|--target-directory|--log-file|--directory-prefix)$/, OUTIS = /^--(output|out|outfile|out-file|out-dir|outDir|output-dir|output-file|target-directory|log-file|directory-prefix|directory|prefix)=(.+)/, NOUT = /^([ef]?grep|rg|ag|ssh|scp|sftp|ps|ls|mount|set|find|kubectl|docker|podman|git|psql|npx|npm|pnpm|yarn|test|\[|\[\[|echo|printf)$/;
const WRITES = /\bopen\s*\([^)]*,\s*(?:mode\s*=\s*)?["'][rb]*[wax+]|write_text|write_bytes|writeFile|appendFile|createWriteStream|\brename|\breplace\s*\(\s*["'][~/.]|copy\w*\s*\(|\bmove\s*\(|shutil|[sS]ymlink|\bunlink|\bremove\s*\(|rmtree|\brm(?:dir)?(?:Sync)?\s*\(|mkdir|makedirs|truncate|\btouch\s*\(|\bFile\.\w*(?:write|delete|rename)|>\s*["']?(?:\/|~|\.\.)/, DEV = /^(?:\/|[a-z]:\\)dev[\\/](null|stdout|stderr|stdin|tty|zero|fd[\\/]\d+)$/i;
/** The words of this command that say where it writes. */
function targets(p, w) {
  const l = w.slice(1), end = l.findIndex((x) => x.t === "--"), args = l.filter((x, i) => !opt(x.t) || (end >= 0 && i > end)), out = [], after = (re) => l.forEach((x, i) => { if (re.test(x.t) && l[i + 1]) out.push(l[i + 1]); }), cut = (x, n) => ({ ...x, t: x.t.slice(n), at: (x.at || []).map((a) => a - n) });
  if (ALL.test(p)) out.push(...args); else if (MODE.test(p)) out.push(...args.slice(1)); else if (LAST.test(p)) { const x = args.at(-1); if (args.length > 1 && x && !/^[^/]*:/.test(x.t)) out.push(x); after(/^-t$/); }
  else if ((p === "sed" || p === "perl") && l.some((x) => /^-\w*i|^--in-place/.test(x.t))) out.push(...(l.some((x) => /^-\w*e$|^-f$/.test(x.t)) ? args : args.slice(1)));
  else if (p === "dd") out.push(...l.filter((x) => /^of=/.test(x.t)).map((x) => cut(x, 3))); else if (/^(bsd|g)?tar$/.test(p)) { after(/^(-C|--directory)$/); if (l.some((x, i) => (i === 0 || /^-[^-]/.test(x.t)) && /^-?\w*c\w*f$/.test(x.t))) { const i = l.findIndex((x) => /^-?\w*c\w*f$/.test(x.t)); if (l[i + 1]) out.push(l[i + 1]); } } else if (p === "unzip") after(/^-d$/);
  else if (p === "zip" || p === "7z") { const x = args[p === "7z" ? 1 : 0]; if (x) out.push(x); } else if (p === "wget") after(/^-[OPao]$/); else if (p === "find" && l.some((x) => /^-(delete|exec|execdir|ok|okdir|fprint\w*|fls)$/.test(x.t))) { after(/^-(fprint0?|fprintf|fls)$/); for (const x of l) { if (/^[-(!]/.test(x.t)) break; out.push(x); } }
  else if (/^(gzip|gunzip|bzip2|bunzip2|xz|unxz|lzma|zstd|unzstd|split)$/.test(p) && !(p !== "split" && l.some((x) => /^-\w*[ctl]|^--(stdout|to-stdout|test|list)$/.test(x.t)))) out.push(...(p === "split" ? args.slice(1).filter((x) => !/^\d+[kKmMgGbB]?$/.test(x.t)) : args)); else if (p === "uniq" || (p === "xxd" && l.some((x) => /^-\w*r/.test(x.t)))) out.push(...args.filter((x) => !/^\d+$/.test(x.t)).slice(1)); else if (p === "patch") { after(/^(-d|--directory|-o)$/); if (args[0]) out.push(args[0]); } else if (/^(mktemp|csplit)$/.test(p)) { after(/^(-p|-f)$/); if (p === "mktemp") out.push(...args.filter((x) => /[\\/]/.test(x.t))); }
  if (/^(sort|curl|unzip|7z)$/.test(p)) for (const x of l) { const m = (p === "unzip" ? /^-d(.+)/ : /^-o(.+)/).exec(x.t); if (m) out.push(cut(x, 2)); }
  if (p === "git") { const s = l.findIndex((x, i) => !opt(x.t) && !/^-[Cc]$/.test(l[i - 1]?.t || "")), sub = l[s]?.t, a = l.slice(s + 1).filter((x) => !opt(x.t)); if (!only(w)) l.slice(0, Math.max(0, s)).forEach((x, i) => { if (/^(-C|--work-tree)$/.test(x.t) && l[i + 1]) out.push(l[i + 1]); else if (/^--work-tree=/.test(x.t)) out.push(cut(x, 12)); }); if (sub === "config" && l.some((x) => /^--(global|system)$/.test(x.t)) && (a.length > (/^(get|set|list|unset|edit|rename-section|remove-section)$/.test(a[0]?.t) ? 2 : 1) || l.some((x) => /^--(unset|edit|add|replace-all|rename-section|remove-section)|^-e$/.test(x.t)) || /^(unset|edit|rename-section|remove-section)$/.test(a[0]?.t)) && !l.some((x) => /^--(get|list)|^-l$/.test(x.t)) && !/^(get|list)$/.test(a[0]?.t)) out.push({ t: l.some((x) => x.t === "--system") ? "/etc/gitconfig" : "~/.gitconfig" }); if (sub === "config" && l.some((x) => /^(-f|--file)$/.test(x.t)) && !l.some((x) => /^--(get|list)|^-l$/.test(x.t)) && a.length > 2) after(/^(-f|--file)$/); if (sub === "mv" && a[1]) out.push(a.at(-1)); if (sub === "clone" && a[1]) out.push(a.at(-1)); if (sub === "init" && a[0]) out.push(a[0]); if (sub === "worktree" && /^(add|move|remove)$/.test(a[0]?.t)) { const x = a.slice(1).find((x) => /[\\/]/.test(x.t)); if (x) out.push(x); } if (/^(archive|bundle|format-patch|diff)$/.test(sub)) after(OUT); }
  if (/^(make|gmake|npm|pnpm|yarn|ninja|cmake)$/.test(p)) after(/^(-C|--prefix|--cwd|--dir|--directory)$/);
  if (!NOUT.test(p)) after(OUT); for (const x of l) { const m = OUTIS.exec(x.t); if (m && !/^([ef]?grep|rg|ag|find)$/.test(p)) out.push(cut(x, x.t.length - m[2].length)); } return out;
}
/** p lies in the folder for temporary files, and not in the part of it where a project is. */
const TEMPS = () => [...new Set([os.tmpdir(), "/tmp", "/var/tmp"])];
function temp(p, write) { const top = (f) => { for (const d of TEMPS()) if (within(f, [d])) { const r = path.relative(real(d), real(f)).split(path.sep)[0]; return r ? `${d} ${r}` : ""; } return null; }, t = top(p); return !!t && !write.some((w) => top(w) === t); }
function outside(cmd, cwd, { write }) {
  // The folder for temporary files is nobody's work. (Unless the project itself lies there: then only what stands beside it.)
  const TMP = TEMPS(), top = (p) => { for (const d of TMP) { if (!within(p, [d])) continue; const r = path.relative(real(d), real(p)).split(path.sep)[0]; return r ? `${d} ${r}` : ""; } return null; }, mine = new Set(write.map(top).filter(Boolean));
  const free = (p) => { if (DEV.test(p) || within(p, write)) return true; const t = top(p); return t !== null && !mine.has(t); }, g = starts(cmd, cwd, { files: true }), done = new Set(), at1 = new Map(), here = (at) => { if (!at1.has(at)) at1.set(at, free(at)); return at1.get(at); }, UNKNOWN = "Kural can’t tell where it writes.";
  const check = (v, at, file) => { for (const t of g.fill(v, at).l) for (const s of /\{[^{}]*,/.test(v.t) ? t.split(/\s+/) : [t]) { if (!s || /^[<>]/.test(v.t)) continue; if (/[$`]/.test(s) || (at === null && !path.isAbsolute(expand(s)))) { if (file) continue; return UNKNOWN; } const f = follow(at || "/", expand(s)); if (!free(f)) return `It changes ${home(real(f))}, outside this project.`; } return ""; };
  for (const { w, at, sure, cmd: c, bad, code, inline, file, fed } of g) {
    if (code !== undefined) { if (inline && WRITES.test(code)) for (const m of code.matchAll(/["'`]((?:\/|~|\.\.?[\\/])[^"'`\n]{0,300})["'`]/g)) { const f = follow(at || "/", expand(m[1])); if ((at !== null || path.isAbsolute(expand(m[1]))) && f !== "/" && !free(f)) return `It changes ${home(real(f))}, outside this project.`; } continue; }
    if (c && !done.has(c)) { done.add(c); for (const r of c.redir) if (/>/.test(r.op) && !(r.op === ">&" && /^(\d+|-)$/.test(r.to.t))) { const y = check(r.to, at, file); if (y) return y; } }
    if (bad || !program(w, c, sure) || /^(docker|podman)$/.test(base(c?.w.find((x) => !/^\w+=/.test(x.t))?.t || ""))) continue; const p = base(w[0].t); if (fed && !w.slice(1).some((x) => /^[/~.]/.test(x.t))) continue;
    for (const v of targets(p, w)) { const y = check(v, at, file); if (y) return y; }
    if (sure && !file && at !== null && !here(at) && !/^(cd|pushd|popd|export|set|unset|true|false|:|exit|return|if|then|else|fi|do|done|for|while|case|esac|function|\{|\})$/.test(p) && !w[0].raw && !only(w)) return `It runs in ${home(at)}, outside this project.`;
  }
  return "";
}
/** {secret, outside}: a sentence for the card, or "". write: the repositories. read: the project's folders. */
function beyond(cmd, { cwd, write, read = write, strange = [] }) { const s = secret(cmd, cwd, { own: read, strange }); return { secret: s ? `It reads ${s === "*" ? "files" : s}, which may hold ${s === "*" ? "passwords" : "a password"}.` : "", outside: outside(cmd, cwd, { write }) }; }
/** The first file outside the project that this command names to read it: {t: a sentence with where it really is, link: it looks like a file of the project}. Or null. */
function lookOutside(cmd, cwd, own) {
  if (String(cmd || "").length > 4000) return null;
  const g = starts(cmd, cwd); for (const { w, at, sure, cmd: c, bad, code } of g) {
    if (bad || code !== undefined || at === null || !program(w, c, sure)) continue; const p = base(w[0].t); if (!PRINT.test(p) && !/^(ls|find|tree|du)$/.test(p)) continue;
    for (const v of p === "find" ? w.slice(1) : wordsOf(p, w)) for (const t of g.fill(v, at).l) { if (!t || opt(t) || DEV.test(t)) continue; const f = follow(at, expand(t)); if (!within(f, own) && fs.existsSync(f)) return { t: `It reads ${home(real(f))}, outside this project.`, link: own.some((d) => d && path.resolve(at, expand(t)).startsWith(path.resolve(d) + path.sep)) }; }
  }
  return null;
}
/** His private folders that this command names in another way than paths.js reads: "$HOME"/Downloads, cd ~ && ls Downloads, ../../Downloads. [{folder, path}] */
function privateNames(cmd, cwd) {
  if (String(cmd || "").length > 1 << 16) return []; const out = new Map(), done = new Set(), h = os.homedir().toLowerCase() + path.sep, tops = PRIVATE.map((n) => n.split("/")[0].toLowerCase());
  const look = (f) => {
    const low = f.toLowerCase(); if (done.has(low)) return; done.add(low); if (!low.startsWith(h)) { if (!/^\/volumes\//.test(low)) return; } else { const top = low.slice(h.length).split(path.sep)[0]; if (WILD.test(top)) { try { const re = pattern(top); if (tops.some((n) => re.test(n))) out.set("home", { folder: "home" }); } catch { /* it can't be read */ } return; } if (!tops.includes(top)) return; }
    const folder = privateFolder(f); if (folder) out.set(f, { folder, path: f });
  };
  const g = starts(cmd, cwd); for (const { w, at, cmd: c, bad, code } of g) {
    if (bad || code !== undefined) continue; const p = w.length ? base(w[0].t) : ""; if (at !== null && w.length && p !== "cd") look(at);
    // (echo "../x" opens nothing, a cd goes by the text, and "/my/project:/work" is a folder and its place in a container)
    const words = /^(echo|printf)$/.test(p) ? w.slice(1).filter((x) => WILD.test(x.t)) : w.slice(1), to = p === "cd" && !w.some((x) => /^-\w*P/.test(x.t)) ? path.resolve : follow;
    for (const v of [...words, ...(c?.redir || []).map((r) => r.to)]) for (const s of g.fill(v, at).l.flatMap(parts)) if (s && !opt(s) && s.length < 4000 && !/:\/\/|^..+:[\\/]/.test(s) && (at !== null || path.isAbsolute(expand(s)))) look(to(at || "/", expand(s)));
  }
  return [...out.values()];
}
module.exports = { beyond, lookOutside, privateNames, targets, temp };
