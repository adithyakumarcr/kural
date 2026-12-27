// Reads a shell command as text, for the permission policy. One reader for every rule: plain.js (does it only read?), far.js (does it
// work on another computer?), main.js (does it change main?). It never guesses in silence: what it can't be sure of is marked.
const fs = require("fs"), path = require("path"), { expand, unix } = require("./paths"), F = require("./scripts"), { tool, DECODES } = require("./inner");

/** Where a "(" that opens before i closes. Knows quotes, comments, here-documents (a commit message with "don't" in one) and the patterns of case. -1: nowhere. */
function closes(s, i, deep = 0) {
  if (deep > 60) return -1;
  const wait = [], math = s[i] === "(", cases = []; let n = 1, start = true;
  for (; i < s.length; i++) {
    const c = s[i], first = start; start = /[\s;&|(]/.test(c); if (c === "\\") i++;
    else if (c === "'") { i = s.indexOf("'", i + 1); if (i < 0) return -1; }
    else if (c === '"') { for (i++; s[i] !== '"'; i++) { if (i >= s.length) return -1; if (s[i] === "\\") i++; else if (s[i] === "$" && s[i + 1] === "(") { i = closes(s, i + 2, deep + 1); if (i < 0) return -1; } } }
    else if (c === "#" && first && !math) { while (i + 1 < s.length && s[i + 1] !== "\n") i++; }
    else if (c === "<" && s[i + 1] === "<" && !math) { if (s[i + 2] === "<") { i += 2; continue; } const m = /^<<-?[ \t]*(?:'([^'\n]*)'|"([^"\n]*)"|\\?([^\s;&|()<>'"]+))/.exec(s.slice(i, i + 200)); if (m) { wait.push(m[1] ?? m[2] ?? m[3]); i += m[0].length - 1; } }
    else if (c === "\n" && wait.length) { for (const end of wait.splice(0)) for (;;) { if (i >= s.length) return -1; const e = s.indexOf("\n", i + 1), row = s.slice(i + 1, e < 0 ? s.length : e); if (e < 0 && row !== end) return -1; i = e < 0 ? s.length : e; if (row.replace(/^\t+/, "") === end) break; } }
    else if (first && c === "c" && /^case\s[^;\n]*?\sin(?=\s)/.test(s.slice(i, i + 200))) cases.push({ n, pat: true }); else if (first && c === "e" && /^esac\b/.test(s.slice(i, i + 5))) cases.pop(); else if (c === ";" && /^;(?:;&?|&)/.test(s.slice(i, i + 2)) && cases.at(-1)?.n === n) cases.at(-1).pat = true;
    else if (c === "(") { if (!(cases.at(-1)?.pat && cases.at(-1).n === n)) n++; } else if (c === ")") { if (cases.at(-1)?.pat && cases.at(-1).n === n) cases.at(-1).pat = false; else if (!--n) return i; }
  }
  return -1;
}
/** \x73, \163, \n as $'…' and printf read them. */
const ansi = (t) => t.replace(/\\(x[\da-f]{1,2}|u[\da-f]{1,4}|U[\da-f]{1,8}|0?[0-7]{1,3}|[\s\S])/gi, (m, c) => (/^[xu]./i.test(c) ? String.fromCodePoint(Math.min(parseInt(c.slice(1), 16), 0x10ffff)) : /^[0-7]/.test(c) ? String.fromCharCode(parseInt(c, 8)) : { n: "\n", t: "\t", r: "\r" }[c] ?? c));
/** {bad: a quote or bracket never closes, list: [{k: "("} | {k: ")"} | {k: "cmd", w: [word], redir: [{op, to: word}], docs: [text of a here-document], end: what follows}]}
 *  word: {t: its text without quotes, raw: the shell puts something else there ($, `, a wildcard, {a,b}, ~name), subs: [commands inside $() ` ` <()], at: [where in t each of them stands]} */
function read(cmd) {
  const s = String(cmd ?? ""), list = [], wait = []; let i = 0, bad = false, cur = null, now = null, redir = "";
  const to = () => (now ||= { k: "cmd", w: [], redir: [], docs: [], end: "" }), w = () => (cur ||= { t: "", raw: false, subs: [], at: [] }), put = (c) => { w().t += c; };
  const word = () => { if (!cur) return; if (redir) { to().redir.push({ op: redir, to: cur }); if (redir === "<<" || redir === "<<-") wait.push({ end: cur.t, to: now }); redir = ""; } else to().w.push(cur); cur = null; };
  const part = (end) => { word(); if (redir) { bad = true; redir = ""; } if (now) { now.end = end; list.push(now); } else if (list.at(-1)?.k === ")" && !list.at(-1).end) list.at(-1).end = end; now = null; };
  const inner = (at, sign) => { let e = closes(s, at); if (e > 0 && s[at] === "(" && s[e - 1] === ")" && closes(s, at + 1) === e - 1) { w().raw = true; cur.at.push(cur.t.length); cur.subs.push((s.slice(at + 1, e - 1).match(/\$\([^()]*\)|`[^`]*`/g) || []).map((x) => x.replace(/^\$\(|^`|[)`]$/g, "")).join("; ")); cur.t += sign; i = e + 1; return; }      // $((1 << 2)): a number
    if (e < 0) { bad = true; w().subs.push(s.slice(at)); i = s.length; } else { w().subs.push(s.slice(at, e)); i = e + 1; } cur.raw = true; cur.at.push(cur.t.length); cur.t += sign; };
  const tick = () => { let e = i + 1; while (e < s.length && s[e] !== "`") e += s[e] === "\\" ? 2 : 1; if (e >= s.length) bad = true; w().subs.push(s.slice(i + 1, e).replace(/\\([`$\\])/g, "$1")); cur.raw = true; cur.at.push(cur.t.length); cur.t += "`"; i = e + 1; };
  // The patterns of case, up to their ")": nothing in them starts.
  let cases = 0, tries = 0; const skipPattern = () => { while (/[\s]/.test(s[i] || "") || s[i] === "#") { if (s[i] === "#") while (i < s.length && s[i] !== "\n") i++; else i++; } if (/^esac\b/.test(s.slice(i, i + 5)) || i >= s.length) return; if (s[i] === "(") i++; const e = closes(s, i); if (e < 0) { bad = true; i = s.length; return; } const p = s.slice(i, e); if (/\$\(|`/.test(p)) { w().raw = true; cur.at.push(0); cur.subs.push(p); cur.t = "$"; to().w.push({ t: ":", raw: false, subs: [], at: [] }); part(";"); } i = e + 1; };
  while (i < s.length) {
    if (/\s/.test(s[i]) && cur?.t === "in") word(); if (cur === null && !redir && now?.w.length > 2 && now.w.length < 20 && now.w.at(-1).t === "in" && now.w.at(-3).t === "case" && now.w.slice(0, -3).every((x) => FIRST.has(x.t))) { part("in"); cases++; skipPattern(); continue; }
    const c = s[i], d = s[i + 1];
    if (c === "$" && d === "'") { let e = i + 2; while (e < s.length && s[e] !== "'") e += s[e] === "\\" ? 2 : 1; put(ansi(s.slice(i + 2, e))); if (e >= s.length) { bad = true; break; } i = e + 1; continue; } if (c === "$" && d === '"') { i++; continue; }
    if (c === "'") { const e = s.indexOf("'", i + 1); put(s.slice(i + 1, e < 0 ? s.length : e)); if (e < 0) { bad = true; break; } i = e + 1; continue; }
    if (c === '"') { put(""); i++; while (i < s.length && s[i] !== '"') { if (s[i] === "\\" && /["\\$`\n]/.test(s[i + 1] || "")) { if (s[i + 1] !== "\n") put(s[i + 1]); i += 2; } else if (s[i] === "$" && s[i + 1] === "(") inner(i + 2, "$"); else if (s[i] === "`") tick(); else { if (s[i] === "$") cur.raw = true; put(s[i++]); } } if (i >= s.length) bad = true; i++; continue; }
    if (c === "\\") { if (d !== "\n") put(d || ""); i += 2; continue; }
    if (c === " " || c === "\t" || c === "\r") { word(); i++; continue; }
    if (c === "#" && !cur) { while (i < s.length && s[i] !== "\n") i++; continue; }
    if (c === "\n") {
      part("\n"); i++;
      for (const h of wait.splice(0)) { const l = []; for (;;) { if (i >= s.length) { bad = true; break; } const e = s.indexOf("\n", i), row = s.slice(i, e < 0 ? s.length : e); i = e < 0 ? s.length : e + 1; if (row.replace(/^\t+/, "") === h.end) break; l.push(row); } h.to.docs.push(l.join("\n")); }
      continue;
    }
    if (c === "$" && d === "(") { inner(i + 2, "$"); continue; } if (c === "`") { tick(); continue; }
    if ((c === "<" || c === ">") && d === "(") { inner(i + 2, c); continue; }
    const r = /^(?:&>>?|>>|>\||>&|<<<|<<-|<<|<&|<>|<|>)/.exec(s.slice(i, i + 3)); if (r) { if (cur && /^\d+$/.test(cur.t) && !cur.raw) cur = null; word(); if (redir) bad = true; to(); redir = r[0]; i += r[0].length; continue; }
    if (c === ";" || c === "&" || c === "|") { if (cases && c === ";" && (d === ";" || d === "&")) { part(";;"); i += s[i + 2] === "&" && d === ";" ? 3 : 2; skipPattern(); continue; } const op = d === c || (c === "|" && d === "&") ? c + d : c; part(op); i += op.length; continue; }
    if (c === "(" && cur && !redir && /^[A-Za-z_]\w*\+?=$/.test(cur.t)) { const e = closes(s, i + 1); if (e > 0) { const l = read(s.slice(i + 1, e)).list.flatMap((x) => x.w || []); for (const [k, x] of l.entries()) { if (k) cur.t += " "; cur.at.push(...x.at.map((a) => a + cur.t.length)); cur.subs.push(...x.subs); cur.raw ||= x.raw; cur.t += x.t; } i = e + 1; continue; } }        // a=(ssh robot)
    if (c === "(" && d === "(" && !cur && !redir && tries < 50 && (!now || now.w.every((x) => FIRST.has(x.t) || x.t === "for"))) { const e = closes(s, i + 1); if (e > 0 && closes(s, i + 2) === e - 1) { const t = s.slice(i + 2, e - 1); to().w.push({ t: "((", raw: false, subs: (t.match(/\$\([^()]*\)/g) || []).map((x) => x.slice(2, -1)), at: [] }); i = e + 1; continue; } tries++; }       // (( x << 2 ))
    if (cases && !cur && s.startsWith("esac", i) && !/\w/.test(s[i + 4] || "") && (!now || !now.w.length)) cases--;
    if (c === "(" || c === ")") { part(c); list.push({ k: c }); i++; continue; }
    if (c === "[" && !cur && /^\[\[?(?=\s)/.test(s.slice(i, i + 3))) { put(d === "[" ? "[[" : "["); i += d === "[" ? 2 : 1; continue; }
    if (/[$*?[{]/.test(c) || (c === "~" && !cur && !/^~(?=$|[/\s;&|)<>])/.test(s.slice(i, i + 2))) || (c === "=" && !cur)) { put(c); cur.raw = true; i++; continue; }      // ("=ls" is a path in zsh)
    put(c); i++;
  }
  part(""); if (wait.length) bad = true; return { bad, list };
}

const SHELL = /^(?:ba|z|da|k|a|fi|mk|t?c)?sh$|^rbash$/, base = (t) => path.basename(String(t || "")).replace(/\.exe$/i, "").toLowerCase(), VAR = /^[A-Za-z_]\w*\+?=/;
const FIRST = new Set(["do", "then", "else", "elif", "if", "while", "until", "!", "{", "}", "time", "coproc", "fi", "done", "esac", "-"]);
// Programs that start another one. Behind them the command can stand anywhere, after options with and without a value.
const WRAP = new Set("sudo doas pkexec su runuser env nice ionice chrt taskset nohup setsid setpriv timeout gtimeout stdbuf time exec command builtin noglob nocorrect repeat xargs watch eval parallel flock chroot unshare nsenter script strace ltrace gdb screen tmux systemd-run dbus-run-session proxychains proxychains4 torsocks caffeinate arch entr find fd busybox toybox trap unbuffer start cmd powershell pwsh docker podman nerdctl nix-shell docker-compose podman-compose nix npx bunx uvx uv poetry pipenv pdm hatch conda mamba bundle direnv dotenv mise asdf concurrently flatpak flatpak-spawn snap at batch crontab launchctl gnome-terminal konsole xterm kitty alacritty wezterm xfce4-terminal terminator tilix foot ptyxis kgx x-terminal-emulator ld.so ld-linux-x86-64.so.2 dash-c".split(" "));
const DOCKER = /^(docker|podman|nerdctl|docker-compose|podman-compose)$/;
const LATER = new Set(["at", "batch", "crontab"]), OWN = new Set(["alias", "export", "declare", "typeset", "local", "readonly"]);
// Those with one clear place for the command: their short options that take a value, and how many words stand in front of it.
const DIRECT = { sudo: ["CDghpRrTtUu"], doas: ["Cu"], pkexec: [""], runuser: ["gGuwsc"], env: ["uCS"], nice: ["n"], ionice: ["cnpPu"], chrt: ["TPDp", 1], taskset: ["", 1], nohup: [""], setsid: [""], setpriv: [""], timeout: ["ks", 1], gtimeout: ["ks", 1], stdbuf: ["ioe"], time: ["fo"], exec: ["a"], command: [""], builtin: [""], noglob: [""], nocorrect: [""], repeat: ["", 1], xargs: ["adEILnPs"], parallel: ["jaSCNLnI"], flock: ["wEc", 1], chroot: ["", 1], unshare: [""], nsenter: ["tSG"], strace: ["abeEIoOpPsSuUX"], ltrace: ["aAeElnopsuwx"], "systemd-run": ["HMpuE"], "dbus-run-session": [""], proxychains: ["f"], proxychains4: ["f"], torsocks: [""], "flatpak-spawn": [""], caffeinate: ["tw"], arch: [""], entr: [""], unbuffer: [""], busybox: [""], toybox: [""], watch: ["nq"], npx: ["cpw"], bunx: [""], uvx: ["p"] };
const LONG = /^--(user|group|host|prompt|chdir|chroot|role|type|close-from|command-timeout|other-user|signal|kill-after|adjustment|class|classdata|max-args|max-procs|max-lines|max-chars|delimiter|arg-file|eof|interval|unset|setenv|property|unit|uid|gid|slice|working-directory|description|from|with|with-requirements|with-editable|package|python|project|directory|env-file|extra|jobs|input|output|error|timeout|conflict-exit-code|name|prefix|reuid|regid|groups|target|command|split-string)$/, SUB = /^(uv|poetry|pipenv|pdm|hatch|conda|mamba|bundle|direnv|mise|asdf)$/;
// They start it with a PATH of their own, so the guard (../guard.js) doesn't see it.
const ROOT = /^(sudo|doas|pkexec|su|runuser|chroot|nsenter|flatpak|flatpak-spawn|snap|systemd-run|crontab|launchctl|gnome-terminal|konsole|xterm|kitty|alacritty|wezterm|xfce4-terminal|terminator|tilix|foot|ptyxis|kgx|x-terminal-emulator)$/;
// They hand it to a program that runs already, or that somebody else starts: nothing of this chat goes with it, the barrier (../barrier.c) neither.
const AWAY = /^(flatpak|flatpak-spawn|snap|systemd-run|launchctl|tmux|screen|at|batch|crontab|gnome-terminal|konsole|xterm|kitty|alacritty|wezterm|xfce4-terminal|terminator|tilix|foot|ptyxis|kgx|x-terminal-emulator)$/;
// Options of docker run, exec and compose without a value. Every other one takes the next word.
const FLAG = /^--(?:rm|init|privileged|read-only|publish-all|oom-kill-disable|no-healthcheck|sig-proxy|disable-content-trust|quiet|tty|interactive|detach|no-tty|build|no-deps|service-ports|use-aliases|quiet-pull|quiet-build|remove-orphans|no-stdin|replace|rmi|tls|tlsverify|debug|verbose|remote|all-resources|compatibility|dry-run|latest)$/i;
const plain = (t) => ({ t, raw: false, subs: [], at: [] });
/** flatpak run org.mozilla.firefox http://… , snap run --shell x -c '…': the words of what starts there (the program by the app's last name), or null: nothing starts. */
function app(p, w) {
  let i = 1; while (w[i] && /^-/.test(w[i].t)) i++; if (w[i]?.t !== "run") return null; let own = null;
  for (i++; w[i] && /^-/.test(w[i].t); i++) { const t = w[i].t; if (p === "snap" && t === "--shell") own = plain("sh"); else if (/^--command(=|$)/.test(t)) own = t.includes("=") ? { ...w[i], t: t.slice(10), at: w[i].at.map((a) => a - 10) } : w[++i]; else if (/^--(branch|arch|cwd|env|unset-env|runtime|runtime-version|filesystem|device|socket|share|commit|instance-id-fd)$/.test(t)) i++; }
  return w[i] ? [own || (w[i].raw ? w[i] : plain(p === "snap" ? w[i].t.split(".")[0] : w[i].t.split("//")[0].split(".").pop().toLowerCase())), ...w.slice(i + 1)] : null;
}
/** docker's words: {sub, at: where the subcommand stands, front: the words before it, inner: "up" of "compose up", opts: the words behind it that are no command, cmd: [words] that run in a container, or null} */
function docker(p, w) {
  const next = (i, flags) => { for (; i < w.length; i++) { const t = w[i].t; if (t === "--") return i + 1; if (!/^-./.test(t)) return i; if (/^--/.test(t)) { if (/^--entrypoint(=|$)/.test(t)) entry = t.includes("=") ? [{ ...w[i], t: t.slice(13), at: w[i].at.map((a) => a - 13) }] : w.slice(i + 1, i + 2); if (!t.includes("=") && !FLAG.test(t)) i++; continue; } for (let k = 1; k < t.length; k++) if (!flags.includes(t[k])) { if (k === t.length - 1) i++; break; } } return i; };
  let entry = [], own = /-compose$/.test(p), at = own ? 0 : next(1, "Dr"), i = at; if (own || w[i]?.t === "compose") i = next(i + 1, ""); else if (w[i]?.t === "container") i++; const sub = w[i]?.t || "", out = { sub: w[at]?.t || "", at, front: w.slice(1, at), inner: sub, opts: w.slice(i + 1), cmd: null }; if (!/^(run|exec|create)$/.test(sub)) return out;
  const j = next(i + 1, "itdqPTl"); out.opts = w.slice(i + 1, j); out.cmd = [...entry, ...w.slice(j + 1)].filter((v) => v.t); return out;
}
/** Where the commands behind a wrapper stand: [[from, to]]. null: anywhere, one can't say. */
function behind(p, w) {
  const t = w.map((v) => v.t); if (/^(find|fd)$/.test(p)) { const l = []; t.forEach((x, i) => { if (/^(-exec|-execdir|-ok|-okdir|-x|-X|--exec|--exec-batch)$/.test(x)) { const e = t.findIndex((y, k) => k > i && (y === ";" || y === "+")); l.push([i + 1, e < 0 ? t.length : e]); } }); return l; }
  let i = 1; if (SUB.test(p)) { i = t.findIndex((x, k) => k && /^(run|exec|x)$/.test(x)) + 1; if (!i) return []; } else if (!Object.hasOwn(DIRECT, p)) return null; let [takes, left = 0] = DIRECT[p] || ["npC", p === "direnv" ? 1 : 0];
  for (; i < t.length; i++) { const x = t[i]; if (x === "--" || x === "-" || VAR.test(x)) continue; if (/^--/.test(x)) { if (LONG.test(x) && p !== "flatpak-spawn" && !(p === "systemd-run" && x === "--user")) i++; continue; } if (/^-/.test(x)) { for (let k = 1; k < x.length; k++) if (takes.includes(x[k])) { if (k === x.length - 1) i++; break; } continue; } if (left-- > 0) continue; return [[i, t.length]]; }
  return [];
}
// A variable, or a setting of Git, whose value is a command that something starts.
const RUNS = /^(?:GIT_SSH_COMMAND|GIT_SSH|GIT_PROXY_COMMAND|GIT_EXTERNAL_DIFF|GIT_(?:SEQUENCE_)?EDITOR|GIT_ASKPASS|SSH_ASKPASS|RSYNC_RSH|RSYNC_CONNECT_PROG|CVS_RSH|EDITOR|VISUAL|\w*PAGER|BROWSER|LESSOPEN|PROMPT_COMMAND|SHELL|MAKESHELL)=/;
const SET = /^(?:--config=)?(core\.(?:sshcommand|pager|editor|fsmonitor|askpass|gitproxy)|alias\.[\w-]+|diff\.external|sequence\.editor|gpg\.program|gpg\..+\.program|pager\.[\w-]+|credential\.(?:.*\.)?helper|(?:filter|diff|merge|difftool|mergetool|browser|man)\..+\.(?:clean|smudge|process|command|textconv|driver|cmd)|remote\..+\.(?:uploadpack|receivepack)|protocol\.ext\.allow)(?:=([\s\S]*))?$/i;
const HIDES = /^(base64|base32|basenc|uudecode|xxd|od|hexdump|openssl|gpg|rev|tac|tr|sed|awk|gawk|perl|python[\d.]*|node|ruby|gunzip|gzip|zcat|bunzip2|bzcat|xz|xzcat|unxz|zstd|zstdcat|tar|cut|paste|jq|iconv|dd)$/, PASS = /^(cat|tee|head|tail|sort|uniq|grep|egrep|fgrep|nl|shuf|envsubst|tac|sponge|pv)$/;

/** a{b,c} -> [ab, ac] */
function braces(t, n = 0) { const m = n < 5 && /^([^{]*)\{([^{}]*,[^{}]*)\}([\s\S]*)$/.exec(t); return m ? m[2].split(",").flatMap((x) => braces(m[1] + x + m[3], n + 1)).slice(0, 40) : [t]; }
const pattern = (t) => { if (t.split("*").length > 9) throw new Error("too many"); return new RegExp(`^${t.replace(/[.+^${}()|\\]/g, "\\$&").replace(/\*+/g, ".*").replace(/\?/g, ".")}$`); };
/** Files a wildcard names, in its last part. */
function match(t, at) { const f = path.resolve(at || "/", expand(t)), d = path.dirname(f); if (/[*?[]/.test(d)) return []; try { const re = pattern(path.basename(f)); return fs.readdirSync(d).filter((n) => re.test(n)).slice(0, 60).map((n) => path.join(d, n)); } catch { return []; } }

/** One reading of one command. files: scripts it starts are read too. Knows what variables may hold, aliases, and files the command itself writes. */
class Reader {
  constructor(cmd, files) { this.full = String(cmd ?? ""); this.files = files; this.n = 0; this.vars = new Map(); this.alias = new Map(); this.wrote = new Map(); this.seen = new Set(); this.here = null; }
  learn(name, l) { const s = this.vars.get(name) || this.vars.set(name, new Set()).get(name); for (const v of l) if (s.size < 12 && !s.has(v)) { s.add(v); this.memo = null; } }
  /** A value that names other variables. (Kept: variables made of variables made of variables took minutes.) */
  deep(t, at, deep) { const k = `${deep} ${at} ${t}`, m = (this.memo ||= new Map()); if (!m.has(k)) { const r = this.fill({ t, raw: true, subs: [], at: [] }, at, deep).l[0]; (this.memo ||= m).set(k, r); return r; } return m.get(k); }
  /** What a word may be when the shell is through with it: {l: [text], sure: nothing else is possible, hidden: made by a program that changes text} */
  fill(w, at, deep = 0) {
    if (!w.raw) return { l: [w.t], sure: true }; let l = [""], sure = deep < 6, hidden = false; const add = (more) => { l = l.flatMap((a) => more.map((b) => a + b)).slice(0, 16); };
    const subs = new Map(w.at.map((a, k) => [a, k]));
    for (let i = 0; i < w.t.length;) {
      let e = i; while (e < w.t.length && w.t[e] !== "$" && !subs.has(e)) e++; if (e > i) { add([w.t.slice(i, e)]); i = e; continue; }
      const s = subs.has(i) ? subs.get(i) : -1; if (s >= 0) { const o = deep < 6 ? this.said(w.subs[s], at, deep + 1) : { l: [], sure: false }; if (w.t[i] === "<" || w.t[i] === ">") { sure = false; add(["/dev/fd/9"]); } else { if (!o.sure) sure = false; hidden ||= o.hidden; add(o.l.length ? o.l : ["$"]); } i++; continue; }
      const m = /^\$(?:\{([A-Za-z_]\w*)([^}]*)\}|([A-Za-z_]\w*))/.exec(w.t.slice(i, i + 2000)); if (!m) { if (w.t[i] === "$") sure = false; add([w.t[i++]]); continue; }
      const n = m[1] || m[3], v = [...(this.vars.get(n) || [])]; if (n === "HOME") v.push(unix(expand("~"))); if (n === "PWD" && at) v.push(unix(at)); const or = /^:?[-=]([\s\S]*)$/.exec(m[2] || ""); if (or) v.push(or[1].replace(/^["']|["']$/g, "")); else if (m[2]) sure = false; if (!v.length) sure = false; add(v.length ? v.map((x) => (x.includes("$") && deep < 6 ? this.deep(x, at, deep + 1) : x)) : [m[0]]); i += m[0].length;
    }
    l = [...new Set(l.flatMap((t) => (/\{[^{}]*,/.test(t) ? [braces(t).join(" ")] : [t])))]; if (l.some((t) => /[*?[]/.test(t))) sure = false; return { l, sure, hidden };
  }
  /** What a command prints, as far as one can read it. */
  said(cmd, at, deep = 0) {
    const { bad, list } = read(cmd), out = { l: [], sure: !bad, hidden: false }; let from = null, d = at; this.know(list, at, deep);
    for (const x of list) { if (x.k !== "cmd") continue; const n = this.skip(x.w), w = x.w.slice(n), p = w[0] ? base(w[0].t) : ""; if (p === "cd") { d = this.to(w, d, deep); continue; } const o = this.prints(x, w, p, d, from, deep); if (x.end === "|" || x.end === "|&") { from = o; continue; } from = null; if (!w.length || p === "true" || p === ":" ) continue; out.l.push(...o.l); if (!o.sure) out.sure = false; out.hidden ||= o.hidden; }
    if (out.l.length > 1) out.sure = false; out.l = [...new Set([...out.l, ...(out.l.length > 1 ? [out.l.join("\n")] : [])])].slice(0, 12); return out;
  }
  prints(x, w, p, at, from, deep) {
    const was = from?.hidden || false, no = { l: [], sure: false, hidden: was }, docs = [...x.docs, ...x.redir.filter((r) => r.op === "<<<").flatMap((r) => this.fill(r.to, at, deep + 1).l)], a = w.slice(1);
    if (p === "echo" || p === "print" || p === "printf") {
      const l = a.map((v) => this.fill(v, at, deep + 1)), t = l.map((v) => v.l[0] ?? ""), sure = l.every((v) => v.sure && v.l.length === 1), hidden = l.find((v) => v.hidden)?.hidden || false; let s = t.join(" "); if (p !== "printf") return { l: [...new Set([s.replace(/^(?:-[neE]+ )+/, ""), ansi(s.replace(/^(?:-[neE]+ )+/, "")), ...l.flatMap((v) => v.l.slice(1))])], sure, hidden };
      const f = ansi((t[0] === "--" ? t.slice(1) : t)[0] || ""), rest = (t[0] === "--" ? t.slice(2) : t.slice(1)); if (!/%[-\d.]*[sbcqd]/.test(f)) return { l: [f], sure, hidden }; const q = [...rest]; s = ""; do s += f.replace(/%%|%[-\d.]*([sbcqd])/g, (m, c) => (c ? (c === "b" ? ansi(q.shift() ?? "") : c === "c" ? (q.shift() ?? "")[0] ?? "" : q.shift() ?? "") : "%")); while (q.length && s.length < 1e5); return { l: [s], sure, hidden };
    }
    if (p === "crontab" && a.some((v) => v.t === "-l")) return { ...no, own: true }; if (p === "pwd") return { l: at ? [unix(at)] : [], sure: !!at }; if (p === "dirname" && /^\$(0|\{BASH_SOURCE|\{0)/.test(a.at(-1)?.t || "")) return { l: this.here ? [this.here] : [], sure: !!this.here }; if (p === "dirname") return { l: this.fill(a.at(-1) || { t: "" }, at, deep + 1).l.map((t) => path.dirname(t)), sure: false };
    if (p === "git" && a.map((v) => v.t).join(" ") === "rev-parse --show-toplevel" && at) { for (let d = at; ; d = path.dirname(d)) { if (fs.existsSync(path.join(d, ".git"))) return { l: [d], sure: true }; if (path.dirname(d) === d) return no; } }
    if (p === "mktemp" && a.every((v) => /^-[dqu]+$/.test(v.t))) return { l: [path.join(require("os").tmpdir(), "tmp.new")], sure: false }; if ((p === "which" || (p === "command" && /^-[vV]$/.test(a[0]?.t))) && a.length) return { l: [a.at(-1).t], sure: true };
    if (PASS.test(p)) { const f = a.filter((v) => !/^-./.test(v.t)).flatMap((v) => this.fill(v, at, deep + 1).l).flatMap((t) => (/^(\/dev\/(stdin|fd\/\d+)|-)$/.test(t) ? [] : [this.get(path.resolve(at || "/", expand(t)))])).filter((t) => t != null), l = [...docs, ...(from?.l || []), ...f]; return { l, sure: !!l.length && p === "cat" && from?.sure !== false, hidden: was, own: !f.length && !!(from?.own || from?.sure) }; }
    if (HIDES.test(p)) return { l: [...docs, ...(from?.l || [])], sure: false, hidden: `${was || ""} ${p}` }; return { l: docs, sure: false, hidden: was };        // (hidden: the names of the programs that did it)
  }
  /** What a file holds: what this command wrote there, else what is on the disk. */
  get(f) { if (this.wrote.has(f)) return this.wrote.get(f).join("\n"); return this.files ? F.text(f) : null; }
  skip(w) { let n = 0; for (;;) { const t = w[n]?.t; if (t === undefined) return n; if (t === "function" && w[n + 1]) n += 2; else if (t === "coproc" && w[n + 2]?.t === "{") n += 2; else if (VAR.test(t) || (t === "-p" && w[n - 1]?.t === "time") || (!w[n].raw && FIRST.has(t)) || t === "{") n++; else return n; } }
  /** Variables, aliases, and loops, of the whole text first: a function may use what is set below it. */
  know(list, at, deep) {
    for (const x of list) { if (x.k !== "cmd") continue; const n = this.skip(x.w), p = x.w[n]?.t; const set = (v) => { const i = v.t.indexOf("="), k = v.t.slice(0, i).replace(/\+$/, ""), f = this.fill({ ...v, t: v.t.slice(i + 1), at: v.at.map((a) => a - i - 1) }, at, deep + 1); this.learn(k, f.l); return f; };
      for (const v of x.w.slice(0, n)) if (VAR.test(v.t)) set(v); if (OWN.has(p)) for (const v of x.w.slice(n + 1)) { if (p === "alias" && /^[^=\s]+=/.test(v.t)) this.alias.set(v.t.slice(0, v.t.indexOf("=")), v.t.slice(v.t.indexOf("=") + 1)); else if (VAR.test(v.t)) set(v); }
      if ((p === "for" || p === "select") && x.w[n + 2]?.t === "in") for (const v of x.w.slice(n + 3)) this.learn(x.w[n + 1].t, this.fill(v, at, deep + 1).l.flatMap((t) => t.split(/\s+/))); if (/^(read|mapfile|readarray|getopts|printf)$/.test(p)) for (const v of x.w.slice(n + 1)) if (/^[A-Za-z_]\w*$/.test(v.t) && (p !== "printf" || x.w[n + 1].t === "-v")) this.learn(v.t, p !== "read" || !x.redir.some((r) => r.op === "<<<") ? ["$"] : x.redir.filter((r) => r.op === "<<<").flatMap((r) => this.fill(r.to, at, deep + 1).l.flatMap((t) => [t, ...t.split(/\s+/)]))); }
  }
  to(w, at, deep) { const v = w.slice(1).find((v) => !/^-[LPe]+$/.test(v.t) && v.t !== "--"); if (!v) return expand("~"); const f = this.fill(v, at, deep + 1); if (!f.sure || f.l.length !== 1 || f.l[0] === "-" || (at === null && !path.isAbsolute(expand(f.l[0])))) return null; return path.resolve(at || "/", expand(f.l[0])); }

  *walk(cmd, at, deep, more = {}) {
    if (deep > 9 || ++this.n > 1500) { if (!this.over) { this.over = true; yield { w: [], at: null, sure: false, bad: true, text: `${cmd}\n${this.full}` }; } return; }
    const { bad, list } = read(cmd), up = [], words = [], sum = []; let from = null; this.know(list, at, deep);        // sum: what the commands in the open brackets print, together
    const all = () => { const g = sum.pop() || []; return { l: g.some((o) => o.l.length) ? [g.map((o) => o.l[0] ?? "").join("\n"), ...g.flatMap((o) => o.l.slice(1))] : [], sure: g.every((o) => o.sure), hidden: g.find((o) => o.hidden)?.hidden || false, own: g.every((o) => o.sure || o.own) }; }, next = (o, end) => { from = end === "|" || end === "|&" ? o : null; if (!from && o) sum.at(-1)?.push(o); };
    for (const x of list) {
      if (x.k === "(") { up.push(at); sum.push([]); continue; } if (x.k === ")") { if (up.length) { at = up.pop(); const o = all(); if (x.end) next(o, x.end); else from = o; } continue; }        // (no end: "(…) 2>/dev/null | …")
      for (const v of [...x.w, ...x.redir.map((r) => r.to)]) for (const sub of v.subs) yield* this.walk(sub, at, deep + 1, more);
      for (const v of x.w) if (RUNS.test(v.t)) for (const t of this.fill({ ...v, t: v.t.slice(v.t.indexOf("=") + 1), at: v.at.map((a) => a - v.t.indexOf("=") - 1) }, at).l) yield* this.walk(t, at, deep + 1, more);
      const w = x.w.slice(this.skip(x.w)), p = w[0] ? base(w[0].t) : ""; words.push(...x.w); if (w.length || x.redir.length || x.w.length) yield { w, at, sure: true, cmd: x, bad, ...more };
      const inp = { l: [...x.docs, ...x.redir.filter((r) => r.op === "<<<").flatMap((r) => { const f = this.fill(r.to, at); if (f.hidden) from = { l: [], hidden: f.hidden }; return f.l; }), ...x.redir.filter((r) => r.op === "<").flatMap((r) => this.input(r.to, at)), ...(from?.l || [])], sure: from ? from.sure : true, hidden: from?.hidden || false, own: !!from?.own }; for (const v of x.w.slice(0, this.skip(x.w))) if (v.t === "{") sum.push([]);
      if (w.length) yield* this.one(w, x, at, deep, inp, more, true);
      if (p === "cd" || p === "pushd") at = this.to(w, at, 0); else if (p === "popd") at = null; const o = x.w[0]?.t === "}" && sum.length ? all() : !x.w.length && from ? from : this.prints(x, w, p, at, from, 1);
      for (const r of x.redir) if (/>/.test(r.op) && r.op !== ">&") for (const t of this.fill(r.to, at).l) this.keep(t, at, o); if (p === "tee") for (const v of w.slice(1)) if (!/^-/.test(v.t)) for (const t of this.fill(v, at).l) this.keep(t, at, o);
      if (/^(cp|mv|ln|install)$/.test(p) && this.files) { const l = w.slice(1).filter((v) => !/^-./.test(v.t)).map((v) => this.fill(v, at).l[0]); if (l.length > 1) { const a = this.get(path.resolve(at || "/", expand(l[0]))), b = path.resolve(at || "/", expand(l.at(-1))); if (a != null) for (const f of [b, path.join(b, path.basename(l[0]))]) this.wrote.set(f, [a]); } }
      next(x.end[0] !== "|" && /^(true|:|cd|)$/.test(p) && x.w.length && x.w[0].t !== "}" ? null : o, x.end);
    }
    if (bad) yield { w: words, at: null, sure: false, bad, text: String(cmd), ...more };
  }
  keep(t, at, o) { const f = path.resolve(at || "/", expand(t)); if (/^\/dev\//.test(f)) return; this.wrote.set(f, [...(this.wrote.get(f) || []), ...o.l]); if (o.hidden) (this.dark ||= new Map()).set(f, o.hidden); else if (!o.sure) (this.dim ||= new Set()).add(f); }
  /** What stands in a <(…) or a file that a command reads as its input. */
  input(v, at) { if (/^</.test(v.t) && v.subs.length) return v.subs.flatMap((s) => this.said(s, at, 1).l); return this.fill(v, at).l.flatMap((t) => { const g = this.get(path.resolve(at || "/", expand(t))); return g == null ? [] : [g]; }); }

  /** Everything this one command starts. */
  *one(w, x, at, deep, inp, more, sure) {
    // (inside a script only the line itself says something: the rest of a long script would always have some word in it)
    const mine = more.file ? [...x.w.map((v) => v.t), ...x.docs, ...inp.l].join(" ") : this.full, blind = (text = mine) => ({ w: [], at, sure: false, opaque: true, text, ...more }), dark = () => ({ w: [], at, sure: false, hidden: true, text: this.full, ...more });
    if (w[0].raw) {                                                                    // the program itself is made by the shell
      const f = this.fill(w[0], at), last = w[0].t.slice(w[0].t.lastIndexOf("/") + 1), cut = w[0].t.length - last.length, clear = w[0].t.includes("/") && !/[$`*?[{]/.test(last) && !w[0].at.some((i) => i >= cut); if (f.hidden) yield dark();
      const one = (t) => [unix(expand("~")), unix(at || "")].sort((a, b) => b.length - a.length).reduce((s, d) => (/\s/.test(d) ? s.replaceAll(d, d.replace(/[\s\\'"()&;|]/g, "\\$&")) : s), t);      // (his name may have a space: "$HOME/bin/x" is one word. The longer one first: his project may lie in it)
      for (let i = 1; i < w.length; i++) if (more.unseen || /^\/./.test(w[i].t)) yield { w: w.slice(i), at, sure: false, cmd: x, ...more };       // (a plain name: the guard sees what it is)
      for (const t of f.l) { const l = /[*?[]/.test(t) ? (/[$`]/.test(w[0].t) ? [] : match(t, at)) : [t]; for (const y of l) { const n = read(one(y)).list.find((k) => k.k === "cmd")?.w || []; if (!n.length || (n[0].raw && !clear)) continue; const all = [...n.map((k) => ({ ...k, raw: false, made: true })), ...w.slice(1)]; yield { w: all, at, sure: f.sure, cmd: x, ...more }; yield* this.one(all, x, at, deep + 1, inp, more, false); } }
      if (!f.sure && !clear) yield { ...blind(), w }; return;
    }
    const p = base(w[0].t), a = w.slice(1), words = (v) => this.fill(v, at).l; if (deep > 9) return void (yield blind());
    if (this.alias.has(w[0].t) && !(more.alias || "").includes(` ${w[0].t} `)) { const s = this.alias.get(w[0].t), q = a.map((v) => (v.raw ? v.t : `'${v.t.replace(/'/g, "'\\''")}'`)).join(" "); yield* this.walk(`${s} ${q}`, at, deep + 1, { ...more, alias: `${more.alias || ""} ${w[0].t} ` }); }
    if (OWN.has(p)) { if (p === "alias") for (const v of a) if (/^[^=\s]+=/.test(v.t)) yield* this.walk(v.t.slice(v.t.indexOf("=") + 1), at, deep + 1, more); return; }
    const shell = SHELL.test(p), c = shell && a.findIndex((v) => /^-\w*c/.test(v.t)), feed = function* (r) { if (inp.hidden) yield dark(); else if (!inp.sure) yield blind(); for (const t of inp.l) yield* r.walk(t, at, deep + 1, more); if (inp.l.length > 1) yield* r.walk(inp.l.join("\n"), at, deep + 1, more); };
    const text = function* (r, v) { const f = r.fill(v, at); if (f.hidden) yield dark(); else if (!f.sure) yield blind(); for (const t of f.l) yield* r.walk(t, at, deep + 1, more); };
    const own = tool(p); if (own) yield* this.inner(own, a, at, deep, more, inp);
    if (WRAP.has(p)) {
      if (p === "command" && /^-[vV]$/.test(a[0]?.t)) return; const fed = /^(xargs|parallel)$/.test(p); if (ROOT.test(p)) more = { ...more, unseen: true }; if (AWAY.test(p)) more = { ...more, away: true };
      if (DOCKER.test(p)) { const c = docker(p, w).cmd; if (!c?.length) return; more = { ...more, box: true }; yield { w: c, at, sure, cmd: x, ...more }; return void (yield* this.one(c, x, at, deep + 1, inp, more, sure)); }
      if (p === "crontab") return void (yield* this.table(a, x, at, deep, inp, more)); if (p === "flatpak" || p === "snap") { const c = app(p, w); if (!c) return; more = { ...more, app: true }; yield { w: c, at, sure, cmd: x, ...more }; return void (yield* this.one(c, x, at, deep + 1, inp, more, sure)); }
      const l = behind(p, w);
      if (l) {
        const top = l[0]?.[0] ?? w.length; for (let i = 1; i < top; i++) for (const t of words(w[i])) if (/[\s;|&]/.test(t)) yield* this.walk(t.replace(/^-\w|^--[\w-]+=/, ""), at, deep + 1, more);        // npx -c '…', env -S '…'
        for (const [from, to] of l) {
          const s = w.slice(from, to); if (!s.length) continue; if (/[\s;|&]/.test(s[0].t) || s[0].raw) for (const t of words(s[0])) if (/[\s;|&]/.test(t)) yield* this.walk([t, ...s.slice(1).map((v) => v.t)].join(" "), at, deep + 1, more);
          yield { w: s, at, sure, cmd: x, fed, ...more }; if (p === "uv" && /\.py$/.test(s[0].t)) yield* this.one([{ t: "python", raw: false, subs: [], at: [] }, ...s], x, at, deep + 1, inp, more, sure); else yield* this.one(s, x, at, deep + 1, fed ? { l: [], sure: true, hidden: false } : inp, more, sure);
        }
        if (!fed) return;
        // What xargs reads becomes words of the command, so it is a command itself only where the program would stand.
        const s = l[0] ? w.slice(...l[0]) : [], q = base(s[0]?.t), i = a.findIndex((v) => /^-\w*I/.test(v.t)), hole = i < 0 ? "{}" : a[i].t.replace(/^-\w*I/, "") || a[i + 1]?.t || "{}", more2 = w.findIndex((v) => /^:::\+?$/.test(v.t)), said = more2 < 0 ? inp : { l: w.slice(more2 + 1).flatMap(words), sure: true, hidden: false };
        const text = s.slice(1).filter((v) => !/^-/.test(v.t)).map((v) => v.t.trimStart()).some((t) => t.startsWith(hole) || /(?:^|[;&|({]\s*|\b(?:do|then|else|eval|exec)\s+)["']?\$[\d@*]/.test(t)); inp = said;
        if ((!s.length && p === "parallel") || s[0]?.t === hole || /^:::/.test(s[0]?.t || "") || (SHELL.test(q) && text)) yield* feed(this); else if ((SHELL.test(q) || F.CODE.test(q)) && s.length === 1) for (const t of said.l.flatMap((t) => t.split(/\s+/)).filter(Boolean).slice(0, 60)) yield* this.file({ t, raw: false, subs: [], at: [] }, SHELL.test(q) ? "sh" : "code", at, deep, more, said); return;
      }
      if (w.length > 1500) yield blind(); for (let i = 1; i < Math.min(w.length, 1500); i++) {
        const s = w.slice(i, w.length > 200 ? i + 40 : undefined); yield { w: s, at, sure: false, cmd: x, fed, ...more }; if (/[\s;|&]/.test(w[i].t) || w[i].raw) for (const t of words(w[i])) if (/[\s;|&]/.test(t)) yield* this.walk(t, at, deep + 1, more); const glued = /^(?:-S|--split-string=|--command=|--exec=)([\s\S]+)$/.exec(w[i].t); if (glued) yield* this.walk(glued[1], at, deep + 1, more);
        const q = base(s[0].t); if (p === "uv" && /\.py$/.test(q)) yield* this.one([{ t: "python", raw: false, subs: [], at: [] }, ...s], x, at, deep + 1, inp, more, false); if (!WRAP.has(q) && !/^-/.test(q) && (SHELL.test(q) || F.CODE.test(q) || BUILD.test(q) || RUNNER.test(q) || /^(git|\.|source)$/.test(q) || this.alias.has(q) || (/[/]/.test(s[0].t) && !/[\s=]/.test(s[0].t)))) yield* this.one(s, x, at, deep + 1, inp, more, false);
      }
      if (p === "eval") { const l = a.map((v) => this.fill(v, at)); if (l.some((f) => f.hidden)) yield dark(); else if (l.some((f) => !f.sure)) yield blind(); yield* this.walk(l.map((f) => f.l[0] ?? "").join(" "), at, deep + 1, more); for (const f of l) for (const t of f.l.slice(1)) yield* this.walk(t, at, deep + 1, more); }
      if (LATER.has(p) && this.files) { const i = a.findIndex((v) => v.t === "-f"); if (a[i + 1] && i >= 0) yield* this.file(a[i + 1], "sh", at, deep, more); }
      if (LATER.has(p)) yield* feed(this); else for (const t of [...x.docs, ...inp.l]) yield* this.walk(t, at, deep + 1, more); return;
    }
    if (shell) {
      if (a.some((v, k) => /^-(?!-)\w*[li]|^--login$/.test(v.t) && (c < 0 || k <= c))) more = { ...more, unseen: true };        // (his profile makes a new PATH)
      if (c >= 0) { for (const v of a.slice(c)) if (!/^[-+]/.test(v.t)) yield* text(this, v); return; }
      const i = a.findIndex((v, k) => !/^[-+]/.test(v.t) && !/^[-+]\w*[oO]$/.test(a[k - 1]?.t || "")); for (const v of a) if (/[\s;|&]/.test(v.t)) yield* this.walk(v.t, at, deep + 1, more); if (i >= 0 && !a.slice(0, i).some((v) => /^-\w*s$/.test(v.t))) yield* this.file(a[i], "sh", at, deep, more, inp); else yield* feed(this); return;
    }
    if (p === "systemctl" && this.files) return void (yield* this.units(a, deep, more)); if ((p === "." || p === "source") && a[0]) return void (yield* this.file(a[0], "sh", at, deep, more, inp));
    if (p === "git") {
      for (let i = 0; i < a.length; i++) {
        const t = a[i].t, m = SET.exec(t), val = m && (m[2] !== undefined ? [m[2]] : a[i + 1] ? words(a[i + 1]) : []); if (m) for (const v of val) if (!/^(true|false|always|never)?$/.test(v)) yield* this.walk(/^alias/i.test(m[1]) && !v.startsWith("!") ? `git ${v}` : v.replace(/^!/, ""), at, deep + 1, more);
        const ext = /^ext::([\s\S]+)/.exec(t), opt = /^--(?:exec|upload-pack|receive-pack|extcmd|[a-z]+-filter)=([\s\S]+)/.exec(t); if (ext || opt) yield* this.walk((ext || opt)[1].replace(/%(.)/g, " "), at, deep + 1, more);
        if (/^(-x|--exec|--extcmd|--upload-pack|--receive-pack|--[a-z]+-filter|foreach)$/.test(t) && a[i + 1]) { yield* text(this, a[t === "foreach" && a[i + 1].t === "--recursive" ? i + 2 : i + 1] || a[i + 1]); if (t === "foreach") yield* this.one(a.slice(i + 1).filter((v) => v.t !== "--recursive"), x, at, deep + 1, inp, more, false); }
        if (t === "run" && a[i - 1]?.t === "bisect" && a[i + 1]) { const s = a.slice(i + 1); yield { w: s, at, sure: true, cmd: x, ...more }; yield* this.one(s, x, at, deep + 1, inp, more, true); return; }
      } return;
    }
    if (F.CODE.test(p) || p === "uv") {
      const root = `${p} ${++this.n}`, self = this, say = function* (t) { yield { w: [], at, sure: false, code: t, inline: true, prog: p, ...more, root }; if (self.files && at && !/awk$/.test(p)) yield* self.load(path.join(at, "-"), t, at, deep, { ...more, root }); }, all = (v) => (/^</.test(v.t) && v.subs.length ? this.input(v, at) : words(v)), E = /^py/.test(p) ? /^-\w*c$/ : /^(perl|ruby)$/.test(p) ? /^-\w*[eE]$/ : /^(node|nodejs|bun|deno|tsx|ts-node)$/.test(p) ? /^(-e|-p|-pe|--eval|--print|eval)$/ : /^(php|lua|osascript|Rscript|expect)$/i.test(p) ? /^-[rec]$/ : null; let inline = false;
      if (/awk$/.test(p)) { for (let i = 0; i < a.length; i++) { const t = a[i].t; if (/^(-F|-v|--assign|--field-separator)$/.test(t)) i++; else if (/^(-f|--file)$/.test(t)) { if (a[i + 1]) yield* this.file(a[i + 1], "code", at, deep, more); return; } else if (!/^-./.test(t)) { for (const c of all(a[i])) yield* say(c); return; } } return; }
      for (let i = 0; i < a.length; i++) { const t = a[i].t; if (E?.test(t)) { inline = true; if (a[i + 1]) for (const c of all(a[++i])) yield* say(c); if (/^py/.test(p)) return; } else if (/^-\w/.test(t) && /[\s;(]/.test(t)) { inline = true; for (const c of words(a[i])) yield* say(c.replace(/^-\w/, "")); if (/^py/.test(p)) return; } else if (!/^-./.test(t) && !inline) break; } if (inline) return;
      const alone = !a.some((v, k) => !/^-./.test(v.t) && !/^(-r|--require|--import|-W|-X|--loader|-I)$/.test(a[k - 1]?.t || "")); if (alone || a.some((v) => v.t === "-")) { for (const t of inp.l) yield* say(t); if (inp.hidden) yield dark(); }
      if (!this.files) return; if (/^(node|bun|deno|tsx)$/.test(p) && a.some((v) => v.t === "--test" || (v.t === "test" && p !== "node"))) { more = { ...more, tests: true }; yield* this.tests(p, a.filter((v) => !/^-/.test(v.t) && v.t !== "test").flatMap((v) => this.fill(v, at).l), at, deep, more); for (const v of a.slice(1)) if (!/^-/.test(v.t) && SOURCE.test(v.t)) yield* this.file(v, "code", at, deep, more, inp); return; } let i = 0; for (; i < a.length; i++) { const t = a[i].t; if (/^python|^pypy/.test(p) && t === "-m") { if (RUNNER.test(a[i + 1]?.t)) yield* this.sources(a[i + 1].t, a.slice(i + 2), at, deep, more); if (a[i + 1]?.t === "unittest" && at) yield* this.tests("pytest", a.slice(i + 2).filter((v) => !/^-/.test(v.t)).flatMap((v) => this.fill(v, at).l), at, deep, { ...more, tests: true }); const m = (a[i + 1]?.t || "").split("."); for (const f of [`${path.join(...m)}.py`, path.join(...m, "__main__.py"), path.join(...m, "__init__.py")]) if (m[0] && at && this.get(path.resolve(at, f)) != null) yield* this.file({ t: f, raw: false, subs: [], at: [] }, "code", at, deep, more); return; } if (/^(-r|--require|--import|-W|-X|--loader|-I|-f)$/.test(t)) { if (/^(-r|--require|--import|-f)$/.test(t) && a[i + 1] && /[./]/.test(a[i + 1].t)) yield* this.file(a[i + 1], "code", at, deep, more); i++; continue; } if (/^-/.test(t) || (/^(deno|bun)$/.test(p) && /^(run|test|x)$/.test(t) && !i)) continue; break; }
      if (/^(bun)$/.test(p)) yield* this.build(p, a, at, deep, more, inp); if (a[i] && a[i].t !== "-") yield* this.file(a[i], "code", at, deep, more, inp); return;
    }
    if (RUNNER.test(p)) return void (yield* this.sources(p, a, at, deep, more));
    if (BUILD.test(p)) return void (yield* this.build(p, a, at, deep, more, inp));
    if (this.files && /[\\/]/.test(w[0].t)) { const f = path.resolve(at || "/", expand(w[0].t)); let r = f; try { r = fs.realpathSync(f); } catch { /* not there (yet) */ } if (base(r) !== p) { const s = [{ t: r, raw: false, subs: [], at: [] }, ...a]; yield { w: s, at, sure, cmd: x, ...more }; if (SHELL.test(base(r)) || F.CODE.test(base(r)) || base(r) === "git") return void (yield* this.one(s, x, at, deep + 1, inp, more, sure)); } if (at !== null || path.isAbsolute(expand(w[0].t))) { if (!F.SYSTEM.test(r) || this.wrote.has(f)) yield* this.file(w[0], "", at, deep, more, inp); } }
  }
  /** What a tool gives to the shell inside it (inner.js): by its words, its files and what comes in. */
  *inner(o, a, at, deep, more, inp) {
    const said = [], files = [], dark = () => ({ w: [], at, sure: false, hidden: true, text: this.full, ...more }), cut = (t) => /^(--?[\w-]+)=([^]*)$|^(-\w)([^]+)$/.exec(t)?.slice(1).filter((x) => x !== undefined) || [];
    for (let i = 0; i < a.length; i++) for (const t of this.fill(a[i], at).l) {
      const [k, rest = ""] = cut(t), c = o.opt?.exec(t); if (c) said.push(...(c[1] ?? c[2] ? [c[1] ?? c[2]] : a[i + 1] ? this.fill(a[i + 1], at).l.map((x) => x.replace(/^exec=/, "")) : [])); if (o.file && (o.file.test(a[i - 1]?.t) || o.file.test(k))) files.push(o.file.test(k) ? rest : t); if (o.sh) said.push(o.sh(t), o.sh(rest));
    }
    const s = said.filter(Boolean).join("\n"); if (s) yield* this.walk(s, at, deep + 1, more); if (!o.sh) return;
    let fed = !!o.fed?.(a.map((v) => v.t)); for (const t of files) { fed ||= /^(-|\/dev\/(stdin|fd\/0))$/.test(t); const f = at === null && !path.isAbsolute(expand(t)) ? null : path.resolve(at || "/", expand(t)), x = f && o.sh(this.get(f) || "", path.dirname(f)); if (f && DECODES.test(this.dark?.get(f) || "")) yield dark(); if (x) yield* this.walk(x, at, deep + 1, { ...more, file: f }); }
    if (!fed) return; if (DECODES.test(inp.hidden || "")) yield dark(); for (const t of inp.l) { const x = o.sh(t); if (x) yield* this.walk(x, at, deep + 1, more); }
  }
  /** A table for cron: of every line the command behind its time (in his home, when a file it names lies there). Nothing of this chat goes with it. What can't be read is said (table). */
  *table(a, x, at, deep, inp, more) {
    let f = null; for (let i = 0; i < a.length; i++) { const t = a[i].t; if (/^-[lre]$/.test(t)) return; if (t === "-u") i++; else if (!/^-./.test(t)) f = a[i]; }
    const lost = () => ({ w: [], at, sure: false, table: true, text: this.full, ...more }); let l = inp.l;
    if (!f || f.t === "-") { if (inp.hidden || (!inp.own && (!inp.sure || !l.length))) yield lost(); }
    else if (/^</.test(f.t) && f.subs.length) { l = []; for (const s of f.subs) { const o = this.said(s, at, 1); l.push(...o.l); if (o.hidden || !o.sure) yield lost(); } }
    else { const n = this.fill(f, at); l = []; if (!n.sure) yield lost(); else for (const t of n.l) { const g = at === null && !path.isAbsolute(expand(t)) ? null : path.resolve(at || "/", expand(t)), s = g && this.get(g); if (s == null || this.dark?.has(g) || this.dim?.has(g)) yield lost(); if (s) l.push(s); } }
    for (const t of new Set(l.flatMap((t) => t.split("\n")))) if (/\S/.test(t) && !/^\s*(#|[A-Za-z_]\w*\s*=)/.test(t)) { const c = t.replace(/^\s*(?:@\w+|(?:\S+\s+){5})/, ""), h = expand("~"); yield* this.walk(c, c.split(/[\s"']+/).some((y) => /^\w[^:]*[./]|^\.\//.test(y) && this.get(path.join(h, y)) != null) ? h : at, deep + 1, more); }
  }
  /** systemctl start x: what a unit of his own, or of this computer's /etc, starts. (Those of the system's packages are the system's.) */
  *units(a, deep, more) {
    const l = a.filter((v) => !/^-/.test(v.t)).flatMap((v) => this.fill(v, null).l); if (!/^(start|restart|try-restart|reload-or-restart|enable|reenable|link)$/.test(l[0])) return; more = { ...more, unseen: true, away: true };
    const dirs = [...(a.some((v) => v.t === "--user") ? ["~/.config/systemd/user", "~/.local/share/systemd/user", "/etc/systemd/user"] : []), "/etc/systemd/system", "/run/systemd/system"].map((d) => expand(d)); for (const n of l.slice(1, 40)) { const m = /^(.*?)(?:\.(\w+))?$/.exec(n), names = [...new Set([`${m[1]}.service`, `${m[1].replace(/@.*/, "@")}.service`, ...(m[2] ? [n] : [])])];
      for (const f of n.includes("/") ? [expand(n)] : dirs.flatMap((d) => names.map((x) => path.join(d, x)))) { const s = path.isAbsolute(f) && this.get(f); if (!s || this.seen.has(`unit ${f}`)) continue; this.seen.add(`unit ${f}`); for (const c of s.replace(/\\\n/g, " ").matchAll(/^[ \t]*Exec\w*[ \t]*=[ \t]*[-@:+!|]*(.+)$/gm)) yield* this.walk(c[1].replace(/%h/g, expand("~")), expand(/^\s*WorkingDirectory\s*=\s*-?(\S+)/m.exec(s)?.[1].replace("%h", "~") || "~"), deep + 1, more); } }
  }
  /** A script. by: what it is when the program that starts it says so. */
  *file(v, by, at, deep, more, inp) {
    const level = (more.level || 0) + 1; if (level > 3) return; more = { ...more, level }; if (!this.files && !(/^</.test(v.t) && v.subs.length)) return; const lost = (t) => ({ w: [], at, sure: false, opaque: true, text: more.file && t === this.full ? "" : t, ...more }), got = [];
    if (/^</.test(v.t) && v.subs.length) { for (const s of v.subs) { const o = this.said(s, at, 1); if (o.hidden) yield { w: [], at, sure: false, hidden: true, text: this.full, ...more }; else if (!o.sure) yield lost(this.full); for (const t of o.l) got.push([`<(${s})`, t]); } }
    else for (const t of this.fill(v, at).l.flatMap((t) => (/[*?[]/.test(t) ? (/[$`]/.test(v.t) ? [] : match(t, at)) : [t]))) {
      if (/^(-|\/dev\/(stdin|fd\/\d+))$/.test(t)) { for (const s of inp?.l || []) got.push(["-", s]); if (inp?.hidden) yield { w: [], at, sure: false, hidden: true, text: this.full, ...more }; continue; } if (at === null && !path.isAbsolute(expand(t))) { yield lost(this.full); continue; }
      const f = path.resolve(at || "/", expand(t)); if ((F.SYSTEM.test(f) || ((v.raw || v.made) && /(\.(md|ya?ml|json|lock|html|css|svg|xml|toml|patch)|[\\/]\.[\w-]+)$/i.test(f))) && !this.wrote.has(f)) continue; const s = this.get(f); if (this.dark?.has(f)) yield { w: [], at, sure: false, hidden: true, text: this.full, ...more }; if (this.dim?.has(f)) yield lost(this.full); if (s != null) { got.push([f, s]); continue; }
      const again = `gone ${!!more.file} ${!!more.unseen} ${!!more.away} ${f}`; if (this.seen.has(again)) continue; this.seen.add(again); yield lost(this.full); if (by === "sh" || !by) for (const x of read(this.full).list) for (const y of x.w || []) if (/[./]/.test(y.t) && !y.raw && at) { const s2 = F.text(path.resolve(at, expand(y.t))); if (s2) yield lost(s2); }        // it comes from somewhere: a copy, an archive
    }
    if (this.fill(v, at).sure === false && !v.subs.length && !got.length) yield lost(this.full);
    for (const [f, s] of got) {
      if (!s || this.seen.has(f + s.length)) continue; this.seen.add(f + s.length); if (F.kind(f, s, by) === "sh") { const was = this.here; this.here = path.isAbsolute(f) ? path.dirname(f) : was; yield* this.walk(s, at, deep + 1, { ...more, file: f }); this.here = was; continue; }
      const own = { ...more, root: more.root || f }; yield { w: [], at, sure: false, code: s, file: f, dim: path.isAbsolute(f) && !this.wrote.has(f) && F.dim(f), ...own }; if (path.isAbsolute(f)) yield* this.load(f, s, at, deep, own);
    }
  }
  /** Everything of his own that a program loads, and what those load. More than one can read is as good as a file that can't be read. */
  *load(f, s, at, deep, own) {
    const wait = [[f, s]]; for (let n = 0; wait.length; n++) {
      const [g, t] = wait.shift(); for (const h of F.loads(g, t, at)) { if (this.seen.has(h)) continue; this.seen.add(h); if (n > 200) return void (yield { w: [], at, sure: false, code: "", file: h, dim: true, ...own }); const u = F.text(h), d = F.dim(h); if (u || d) yield { w: [], at, sure: false, code: u || "", file: h, dim: d, ...own }; if (u) wait.push([h, u]); }
      // (a file of the project that it starts by its name)
      if (STARTS.test(t)) for (const m of [...t.matchAll(/["'`\s]([\w@./-]{1,200}\.(?:py|[cm]?[jt]s|sh|rb|pl|php))(?=["'`\s])/g)].slice(0, 20)) for (const d of [at, path.dirname(g)]) { const h = d && path.resolve(d, m[1]); if (!h || h === g || this.seen.has(h) || F.text(h) == null) continue; this.seen.add(h); yield* this.file({ t: h, raw: false, subs: [], at: [] }, /\.sh$/.test(h) ? "sh" : "code", at, deep, { ...own, root: h }); break; }
    }
  }
  *sources(p, a, at, deep, more) {
    if (!this.files || at === null) return; if (TESTS.test(p)) more = { ...more, tests: true }; if (BUILDS.test(p) || (p === "go" && /^(build|vet)$/.test(a[0]?.t))) more = { ...more, built: true }; const one = (f) => ({ t: f, raw: false, subs: [], at: [] }); for (const v of a) if (!/^-/.test(v.t)) for (const t of this.fill(v, at).l) if (SOURCE.test(t)) yield* this.file(one(t), /\.sh$/.test(t) ? "sh" : "code", at, deep, more);
    // The framework finds the tests itself: those of the folders it is given, or of this one. (found: only a machine that one of them names asks.)
    if (TESTS.test(p)) yield* this.tests(p, a.filter((v) => !/^-/.test(v.t)).flatMap((v) => this.fill(v, at).l), at, deep, more);
    const dirs = p === "go" && /^(run|test|build)$/.test(a[0]?.t) ? a.slice(1).filter((v) => /^\.{0,2}\//.test(v.t) || v.t === ".").map((v) => v.t.replace(/\.\.\.$/, "")) : p === "cargo" && /^(run|r|test|t|bench)$/.test(a[0]?.t) ? ["src"] : []; for (const d of dirs) for (const f of match(path.join(d, p === "go" ? "*.go" : "*.rs"), at)) yield* this.file(one(f), "code", at, deep, more);
  }
  *tests(p, given, at, deep, more) {
    const py = /^(py|coverage)/.test(p), is = py ? /^(?:test_.*|.*_test|conftest)\.py$/ : /[._-](?:test|spec)\.[cm]?[jt]sx?$/, l = []; let dirs = given.map((t) => path.resolve(at, expand(t))).filter((d) => { try { return fs.statSync(d).isDirectory(); } catch { return false; } }); if (!dirs.length) { if (given.some((t) => SOURCE.test(t.replace(/::.*$/, "")))) return; dirs = [at]; }
    for (let n = 0; dirs.length && n < 200 && l.length < 60; n++) { const d = dirs.shift(); let own = []; try { own = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; } for (const e of own) { if (e.isDirectory()) { if (!/^(\.|node_modules$|venv$|dist$|build$|out$|__pycache__$|site-packages$|vendor$|target$)/.test(e.name)) dirs.push(path.join(d, e.name)); } else if (l.length < 60 && is.test(e.name)) l.push(path.join(d, e.name)); } }
    for (const f of l) yield* this.file({ t: f, raw: false, subs: [], at: [] }, "code", at, deep, { ...more, found: true });
  }
  /** make, just, npm and the others that keep their commands in a file. */
  *build(p, a, at, deep, more, inp) {
    if (!this.files) return; const val = (v) => this.fill(v, at).l[0] ?? "", t = a.map(val); let dir = at; const go = (d) => { if (dir !== null || path.isAbsolute(expand(d))) dir = path.resolve(dir || "/", expand(d)); };
    if (/^(g?make|bmake|just)$/.test(p)) {
      const f = [], evals = [], want = [], given = {}; for (let i = 0; i < t.length; i++) { const m = /^(?:-C|--directory=?|-f|--file=?|--makefile=?|--justfile=?|--working-directory=?)/.exec(t[i]); if (m) { const v = t[i].slice(m[0].length) || t[++i] || ""; if (/C|dir/.test(m[0])) go(v); else f.push(a[i].subs.length ? this.input(a[i], at).join("\n") : v === "-" || v === "/dev/stdin" ? inp.l.join("\n") : { v }); } else if (/^--eval(=|$)/.test(t[i])) evals.push(t[i].slice(7) || t[++i] || ""); else if (VAR.test(t[i])) given[t[i].slice(0, t[i].indexOf("="))] = t[i].slice(t[i].indexOf("=") + 1); else if (/^-[jloIW]$/.test(t[i])) i++; else if (!/^-/.test(t[i])) want.push(t[i]); }
      if (dir === null) return void (yield { w: [], at, sure: false, opaque: true, text: this.full, ...more }); const own = p === "just" ? ["justfile", "Justfile", ".justfile"] : ["GNUmakefile", "makefile", "Makefile"], l = [...(f.length ? f : own.map((n) => ({ v: n }))), ...evals]; let any = false;
      if (inp.hidden && f.some((y) => typeof y === "string")) yield { w: [], at, sure: false, hidden: true, text: this.full, ...more };
      for (const y of l) { const s = typeof y === "string" ? y : this.get(path.resolve(dir, expand(y.v))); if (s == null || (any && !f.length && typeof y !== "string")) continue; any = true; if (this.seen.has(`${dir} ${want} ${s.length}`)) continue; this.seen.add(`${dir} ${want} ${s.length}`); for (const c of p === "just" ? s.split("\n").filter((r) => /^\s/.test(r)).map((r) => r.trim().replace(/^[@-]+/, "")) : F.make(s, want, given, (n) => this.get(path.resolve(dir, n)))) if (c) yield* this.walk(c, dir, deep + 1, { ...more, file: "make" }); }
      if (!any && f.length) yield { w: [], at, sure: false, opaque: true, text: this.full, ...more }; return;
    }
    const l = []; for (let i = 0; i < t.length; i++) { const m = /^(?:--prefix|--cwd|--dir|-C)(=|$)/.exec(t[i]); if (m) go(m[1] ? t[i].slice(m[0].length) : t[++i] || "."); else if (/^(-w|--workspace|--filter|-F)$/.test(t[i])) i++; else if (t[i] === "--") break; else if (!/^-/.test(t[i])) l.push(t[i]); }
    let k = l[0] || (p === "yarn" ? "install" : ""); const run = /^(run|run-script|rum|urn)$/.test(k); if (run) k = l[1] || ""; else if (k === "t" || k === "tst") k = "test"; else if (/^(i|ci|add|it|in)$/.test(k)) k = "install"; if (!k || dir === null) return; const pk = F.pack(dir); if (!pk) return;
    const names = /[$*]/.test(k) ? Object.keys(pk.scripts) : k === "install" ? ["preinstall", "install", "postinstall", "prepublish", "preprepare", "prepare", "postprepare"] : run || /^(test|start|stop|restart)$/.test(k) || p !== "npm" ? [`pre${k}`, k, `post${k}`] : /^(publish|pack|version)$/.test(k) ? ["prepublishOnly", "prepack", "prepare", "postpack", "publish", "postpublish", "preversion", "version", "postversion"] : [];
    for (const n of names) if (typeof pk.scripts[n] === "string" && !this.seen.has(`${pk.dir} ${n}`)) { this.seen.add(`${pk.dir} ${n}`); yield* this.walk(pk.scripts[n], pk.dir, deep + 1, { ...more, file: "package.json" }); }
  }
}
const STARTS = /\bsubprocess\b|\bos\s?\.\s?(?:system|popen|exec|spawn)|child_process|\bexeca\b|\brunpy\b|\bBun\.spawn|\bDeno\.Command|\bworker_threads\b|\bmultiprocessing\b/;
// They run (or build) the files they are given; "go run ." and "cargo run" those of the folder.
/** Compilers and linkers, those for other machines too (arm-none-eabi-gcc): they read a source and start nothing of it. */
const BUILDS = /^(?:[\w.]+-)*(?:gcc|g\+\+|cc|c\+\+|clang|clang\+\+|cpp|ld|lld|gold|as|ar|rustc|tsc|javac|kotlinc)(?:-\d[\d.]*)?$/;
const RUNNER = /^(pytest|py\.test|coverage|ipython3?|streamlit|nodemon|pm2|mocha|jest|vitest|ava|tap|c8|nyc|uvicorn|gunicorn|flask|go|cargo|gcc|g\+\+|cc|c\+\+|clang|clang\+\+|rustc|java|swift|zig)$/, SOURCE = /\.(py|[cm]?[jt]sx?|go|c|cc|cpp|cxx|rs|java|swift|zig|rb|pl|sh)$/i;
const TESTS = /^(pytest|py\.test|mocha|jest|vitest|ava|tap)$/;
const BUILD = /^(g?make|bmake|just|npm|pnpm|yarn)$/;
/** Every place where a command may start: {w: the words from there on, at: the folder (null: not known), sure, cmd, bad, text}. sure: false when it may only be a word.
 *  Without words: {opaque: what runs can't be read, text: where to look for a word} · {hidden: it was made unreadable, base64 for example} ·
 *  {code: the text of a Python, Node… program, inline: it stands in the command itself}. files: also what is in the scripts it starts; file: from such a one. */
function starts(cmd, at, { files = false } = {}) { const r = new Reader(cmd, files), g = r.walk(cmd, at, 0); g.fill = (v, d) => r.fill(v, d); return g; }        // fill: what a word with variables may be
module.exports = { read, starts, docker, base, SHELL, WRAP, VAR, BUILDS, CODE: F.CODE, SOURCE, pattern, match };
