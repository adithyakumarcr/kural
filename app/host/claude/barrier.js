// The other end of barrier.c: which programs carry it, and what may go on without asking him. An address of this computer or a public one never
// gets here. Of the rest these go on, and nothing else (keep this list and docs together):
//   1. this computer's own addresses (its card has 192.168.1.5 and a program calls that)
//   2. port 53 at a name server of this computer (/etc/resolv.conf, systemd-resolved)
//   3. the proxy that stands in the environment Kural itself was started with
//   4. git, npm, pnpm, yarn, pip, uv, cargo and apt themselves (not what they start), to the hosts of the Git remotes and package registries that HE
//      configured: in his home folder, in /etc, in Kural's environment; in a repository as they stood when Kural first saw it, before any chat could write there
//   5. what Claude Code starts for itself: his own MCP servers and hooks. They are no command of the chat, and a tool that moves something asks by itself
//   6. in barrier.c: a UDP socket connected to port 0 or 1 or to Flask's 10.253.155.219:58162 ("which address do I have?"), and vcan
// Everything else asks: chat.js, reach(). His yes counts for this address and port, for this one command.
const fs = require("fs"), os = require("os"), path = require("path"), dns = require("dns"), crypto = require("crypto"), { spawnSync } = require("child_process"), files = require("../core/files"), { where, urls, ips } = require("./policy/hosts"), { starting, hosts, remote, machines, inside, BOXES, KNOWN, OWNS } = require("./policy/far"), { within } = require("./policy/paths"), { named } = require("./policy/named");
const text = (f) => { try { return fs.readFileSync(f, "utf8"); } catch { return ""; } }, base = (p) => String(p || "").split("/").pop(), real = (f) => { try { return fs.realpathSync(f); } catch { return f; } };

// ---- the library
/** Where a library that works stands, or "": then the strict rules of the reader stay. LD_PRELOAD knows no path with a space or a colon. */
function library(from, dir) {
  if (process.platform !== "linux" || !fs.existsSync(from)) return { lib: "", tmp: "" }; let lib = from, tmp = "";
  if (/[\s:$]/.test(from)) { lib = path.join(dir, "barrier.so"); if (/[\s:$]/.test(lib)) { tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kural-")); lib = path.join(tmp, "barrier.so"); } fs.rmSync(lib, { force: true }); fs.copyFileSync(from, lib); fs.chmodSync(lib, 0o700); }
  return { lib: works(lib) ? lib : "", tmp };
}
const works = (lib) => { const r = spawnSync("/bin/true", [], { env: { LD_PRELOAD: lib, KURAL_BARRIER_HELLO: "1" }, encoding: "utf8", timeout: 5000 }); return r.status === 0 && r.stdout === "kural barrier 1\n"; };

// ---- who asks
/** {pid, up, exe, argv, cwd} of a running program. */
function who(pid) { try { const s = fs.readFileSync(`/proc/${pid}/stat`, "utf8"); let exe = "", cwd = "/"; try { exe = fs.readlinkSync(`/proc/${pid}/exe`); cwd = fs.readlinkSync(`/proc/${pid}/cwd`); } catch { /* somebody else's */ } return { pid, up: +s.slice(s.lastIndexOf(")") + 2).split(" ")[1], exe, cwd, argv: fs.readFileSync(`/proc/${pid}/cmdline`, "utf8").replace(/\0$/, "").split("\0") }; } catch { return null; } }
/** A Mac has no /proc: one look at every program. ps: for the tests. */
function table(ps = () => spawnSync("/bin/ps", ["-axww", "-o", "pid=,ppid=,command="], { encoding: "utf8", timeout: 3000, maxBuffer: 16 << 20 }).stdout) { const l = new Map(); for (const t of String(ps() || "").split(/\n(?=\s*\d+\s+\d+\s)/)) { const m = /^\s*(\d+)\s+(\d+)\s+([^]*)$/.exec(t); if (m) { const argv = m[3].trimEnd().split(" "); l.set(+m[1], { pid: +m[1], up: +m[2], exe: argv[0], cwd: "/", argv }); } } return l; }
function line(pid, { mac = process.platform === "darwin", ps } = {}) { if (mac) { const l = [], all = table(ps); for (let p = all.get(+pid); p && l.length < 60; p = p.up > 1 ? all.get(p.up) : null) l.push(p); return l; } const l = []; for (let p = who(pid); p && l.length < 60; p = p.up > 1 ? who(p.up) : null) l.push(p); return l; }
const SYSTEM = /^(\/usr|\/bin|\/sbin|\/opt|\/snap|\/nix|\/lib)(?=\/)/;
/** "git" | "npm" | "pip" | "uv" | "cargo" | "apt": this very process is that tool. "": it isn't, also when the tool started it. dirs: his project's folders. */
function tool(p, up, dirs) {
  if (!p) return ""; const n = base(p.exe), a = p.argv, his = !SYSTEM.test(p.exe) && within(p.exe, [...dirs, os.tmpdir()]) && !/[\\/]\.?venv[\\/]/.test(p.exe), script = a[1] && !a[1].startsWith("-") ? real(path.resolve(p.cwd, a[1])) : ""; if (his) return "";
  if (n === "git" || /^git-remote-(https?|ftps?)$/.test(n)) return "git"; if (n === "ssh" && up && base(up.exe) === "git" && !within(up.exe, dirs)) return "git"; if (n === "uv" || n === "uvx" || n === "cargo") return n.slice(0, 5).replace("uvx", "uv"); if (/^(apt|apt-get|https?)$/.test(n) && SYSTEM.test(p.exe)) return "apt";
  if (/^(node|nodejs)$/.test(n) && /[\\/](npm|pnpm|yarn|corepack)[\\/](?:.*[\\/])?[\w.-]+\.c?js$/.test(script) && !within(script, dirs)) return "npm";
  if (/^python[\d.]*$/.test(n) && ((a[1] === "-m" && a[2] === "pip" && !["pip", "pip.py"].some((x) => fs.existsSync(path.join(p.cwd, x)))) || /[\\/]bin[\\/]pip[\d.]*$/.test(script || a[1] || ""))) return "pip"; return "";
}

// ---- what he configured
const site = (t) => urls(t).map((h) => h.replace(/^\[|\]$/g, "")), scp = (t) => [...t.matchAll(/^\s*(?:url|pushurl)\s*=\s*(?:[^@\s/:]+@)?([\w.-]+):(?!\/\/)/gm)].map((m) => m[1]), home = (...f) => path.join(os.homedir(), ...f);
const GIT = (t) => [...site(t), ...scp(t)], conf = (d, end) => { try { return fs.readdirSync(d).filter((n) => end.test(n)).map((n) => path.join(d, n)); } catch { return []; } };
const NPM = [".npmrc", ".yarnrc", ".yarnrc.yml"], PIP = ["pip.conf", "uv.toml", "pyproject.toml"], CARGO = [".cargo/config.toml", ".cargo/config"];
function his(env = process.env) {
  const all = (l) => site(l.map(text).join("\n").replace(/^\s*#.*$/gm, "")), e = (re) => site(Object.entries(env).filter(([k]) => re.test(k)).map(([, v]) => v).join(" "));
  return { git: GIT([home(".gitconfig"), home(".config/git/config"), "/etc/gitconfig"].map(text).join("\n")), npm: [...all([...NPM.map((n) => home(n)), "/etc/npmrc"]), ...e(/^npm_config_(.*_)?registry$/i)], pip: [...all([home(".pip/pip.conf"), home(".config/pip/pip.conf"), "/etc/pip.conf", home(".config/uv/uv.toml"), "/etc/uv/uv.toml"]), ...e(/^(PIP|UV)_(EXTRA_|DEFAULT_)?INDEX(_URL)?$/)], cargo: [...all(CARGO.map((n) => home(n))), ...e(/^CARGO_REGISTR/)], apt: all(["/etc/apt/sources.list", ...conf("/etc/apt/sources.list.d", /\.(list|sources)$/)]) };
}
/** Of a repository, the first time Kural sees it: {git, npm, pip, cargo}. */
function firstly(dir) { const at = (l) => site(l.map((n) => text(path.join(dir, n))).join("\n").replace(/^\s*#.*$/gm, "")); let g = path.join(dir, ".git"); const m = /^gitdir:\s*(.+)$/m.exec(fs.existsSync(g) && fs.statSync(g).isFile() ? text(g) : ""); if (m) { g = path.resolve(dir, m[1].trim()); const c = text(path.join(g, "commondir")).trim(); if (c) g = path.resolve(g, c); } return { git: GIT(text(path.join(g, "config"))), npm: at(NPM), pip: at(PIP), cargo: at(CARGO) }; }

/** Applets of busybox that only work on files. Every other one can open a connection or start something (wget, nc, sh, xargs, awk …), and busybox is static. */
const FILES = /^(\[|\[\[|test|true|false|echo|printf|cat|tac|ls|cp|mv|rm|rmdir|mkdir|mktemp|ln|readlink|realpath|basename|dirname|touch|chmod|chown|chgrp|stat|du|df|head|tail|wc|sort|uniq|cut|tr|grep|egrep|fgrep|sed|find|diff|cmp|patch|tee|seq|yes|sleep|usleep|date|cal|id|whoami|groups|uname|hostname|hostid|pwd|ps|pidof|uptime|free|which|nproc|expr|factor|od|hexdump|xxd|strings|rev|fold|paste|comm|expand|unexpand|nl|split|shuf|tar|gzip|gunzip|zcat|bzip2|bunzip2|bzcat|xz|unxz|xzcat|unzip|cpio|base32|base64|md5sum|sha1sum|sha256sum|sha512sum|sha3sum|cksum|crc32|sum|sync|clear|tty|logname)$/;
const harmless = (n, argv) => { const l = n === "busybox" ? argv.slice(1) : [n, ...argv.slice(1)]; return !l.length || /^--?(help|list|list-full|install)?$/.test(l[0]) || (FILES.test(base(l[0])) && !l.some((t) => /\/dev\/(?!null$|stdin$|stdout$|stderr$|u?random$|zero$|fd\/)/.test(t) || /^-(exec|execdir|ok|okdir)$|^--to-command/.test(t))); };
/** The program that can't carry the barrier (barrier.c, kind()): null: it may start. Else what his card says: {l: the machines in its words, hash: of the program,
 *  box: it starts a container, root: it runs as root}. A static program asks wherever it lies (6D3, 7D3), but for a Go program that has no
 *  dialler in it, and tools that everybody has (KNOWN), in the usual folders of a person or a package. sure (Auto): only one whose words name another computer asks. */
const GO = Buffer.from("net.(*Dialer)");
function blind({ what, port, argv = [] }, { cwd, dirs, bin, sure = false }) {
  const p = real(path.resolve(cwd, what)), l = argv.slice(1).join(" "), near = [...new Set([...urls(l), ...ips(l), ...[...l.matchAll(/(?:^|\s)[\w.-]+@([\w.-]+)/g)].map((m) => m[1])])].filter((h) => where(h) === "near"), n = [what, real(path.resolve(cwd, what))].map(base).find((x) => BOXES.test(x)) || base(what), words = argv.map((t, i) => ({ t: i ? t : n, raw: false, subs: [], at: [] }));
  if (port === 4) { if (bin && within(path.resolve(cwd, what), [bin])) return null; const why = starting(n, words, sure); return why ? { l: hosts(n, words).l, box: why, into: inside(words) } : null; }
  if (/^(sudo|doas|pkexec)$/.test(n)) { const c = [n, ...argv.slice(1)].map((t) => `'${t.replace(/'/g, "'\\''")}'`).join(" "), why = remote(c, cwd, { sure }); return why ? { l: machines(c, cwd).l, root: why } : null; } if (base(p) === "busybox" && harmless(base(argv[0] || "") === "busybox" || base(what) === "busybox" ? "busybox" : base(what), argv)) return null; if (near.length) return { l: near }; if (sure && !named(n, argv.slice(1))) return null;
  const theirs = within(p, [...dirs, os.tmpdir(), "/tmp", "/dev/shm"]), packed = /[\\/](node_modules|\.?venv|site-packages)[\\/]/.test(p); if (port === 3 || ((KNOWN.has(n) || KNOWN.has(base(p))) && (packed || OWNS.test(p) || (!theirs && (within(p, [os.homedir()]) || /^\/(opt|home\/linuxbrew)\//.test(p)))))) return null; let b; try { b = fs.readFileSync(p); } catch { return null; } if (b.includes("Go build ID") || b.includes("go.buildid") || b.includes("runtime.goexit")) if (!b.includes(GO)) return null; return { l: [], hash: crypto.createHash("sha256").update(b).digest("hex") };
}

/** repos: the folders of all projects. test: 127.0.0.66 is a machine (only in tests: it holds more, never less). */
function makeBarrier(ctx, { repos = () => [], env = process.env } = {}) {
  const f = path.join(ctx.data, "claude-hosts.json"), cache = new Map(), fresh = {}; let known = null, tried = 0;
  /** What stands in the file. While it can't be opened nothing is known (then he is asked), and nothing is written over it: what a repository says now may come from a chat. */
  function knows() { if (known || Date.now() - tried < 5000) return known || {}; try { known = { ...fresh, ...files.readJson(f) }; if (tried && Object.keys(fresh).length) files.writeJson(f, known); } catch (e) { if (!tried) ctx.log(`barrier: ${e.message}`); tried = Date.now(); } return known || {}; }
  /** Repositories Kural hasn't seen yet: before a chat can write into them. */
  function meet() { let n = 0; const all = knows(), to = known || fresh; for (const d of repos()) if (!all[d] && !to[d] && fs.existsSync(d)) { to[d] = firstly(d); n++; } if (n && known) files.writeJson(f, known); }
  const look = async (h) => { if (/^[\d.]+$|:/.test(h)) return [h]; const c = cache.get(h); if (c && Date.now() - c.at < 60000) return c.l; const l = await dns.promises.lookup(h, { all: true }).then((x) => x.map((y) => y.address), () => []); cache.set(h, { at: Date.now(), l }); return l; };
  const among = async (what, hosts) => { for (const h of new Set(hosts)) if (h === what || (await look(h)).includes(what)) return h; return ""; };
  /** "" : he is asked. Else why not. claude: the process of this chat's Claude. */
  async function free(r, claude) {
    const l = line(r.pid), me = l[0]; if (r.net === "connect") {
      if (Object.values(os.networkInterfaces()).flat().some((x) => x.address === r.what)) return "this computer";
      if (r.port === 53 && ["/etc/resolv.conf", "/run/systemd/resolve/resolv.conf"].some((x) => new RegExp(`^\\s*nameserver\\s+${r.what.replace(/\./g, "\\.")}(?:%\\S+)?\\s*$`, "m").test(text(x)))) return "name server";
      for (const [k, v] of Object.entries(env)) if (/^(https?|all)_proxy$/i.test(k) && v) { let u; try { u = new URL(/:\/\//.test(v) ? v : `http://${v}`); } catch { continue; } if (+(u.port || (u.protocol === "https:" ? 443 : /^socks/.test(u.protocol) ? 1080 : 80)) === r.port && (await among(r.what, [u.hostname.replace(/^\[|\]$/g, "")]))) return "proxy"; }
      const dirs = repos(), t = tool(me, l[1], dirs); if (t) { const k = { git: ["git"], npm: ["npm", "git"], pip: ["pip"], uv: ["pip"], cargo: ["cargo", "git"], apt: ["apt"] }[t], mine = his(env), all = knows(), in_ = dirs.filter((d) => within(me.cwd, [d])).map((d) => all[d]).filter(Boolean), h = await among(r.what, k.flatMap((x) => [...(mine[x] || []), ...in_.flatMap((y) => y[x] || [])])); if (h) return `${t} to ${h}`; }
    }
    if (!idOf(r, l) && claude && l.some((p) => p.pid === claude)) return "Claude Code's own"; return "";
  }
  return { idOf, own, free, meet, look, among, line, blind: (r, bin, sure) => blind(r, { cwd: line(r.pid)[0]?.cwd || "/", dirs: repos(), bin, sure }) };
}
/** The command that Kural itself saw start above this process: the outermost shell under this host. What a program writes into its own environment (the name of another command, one he said yes to) counts only where nobody is left to ask. */
const own = (l) => { const i = l.findIndex((p) => p.pid === process.pid); return (i > 0 && l.slice(0, i).map((p) => marked(p.argv)).filter(Boolean).at(-1)) || ""; };
/** Which command of the chat it belongs to. The shell itself was started before its first word said so. */
const idOf = (r, l = line(r.pid)) => own(l) || r.cmd || l.map((p) => marked(p.argv)).find(Boolean) || "";
/** The command's id in the words of the shell that Claude Code starts for it. */
const marked = (argv) => /export KURAL_CMD=([\w-]+)/.exec(argv.slice(1).join(" "))?.[1] || "";
module.exports = { library, works, makeBarrier, who, line, idOf, tool, his, firstly, marked, blind };
