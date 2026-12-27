// Commands that act on another computer: a robot's controller is one, and Kural can't tell which. They need the held key on the robot
// card, in every mode (rules that don't bend, 1). This reads the command and the scripts it starts; what no text shows is stopped where the
// program starts (../guard.js), and both ask reaches() here. What neither sees: a compiled program of his own that talks to a robot.
// (git over SSH is not meant: its own cards cover a push. This computer itself stays free: localhost, 127.0.0.1, ::1.)
//
// When it asks: it RECOGNISES a program that reaches another computer, as the command that starts, or in code that starts programs or opens
// connections. A word, a pattern, a file's name or an unknown value is no reason: the guard sees the real call and decides. Only for what the
// guard can't see (unseen: an absolute path, sudo, a login shell, another PATH, sockets in code) a doubt asks here. A card for a grep teaches
// him to hold Enter.
const fs = require("fs"), crypto = require("crypto"), F = require("./scripts"), path = require("path"), { expand, unix, isHomeOrAbove, within } = require("./paths"), plain = require("./images"), { starts, docker, base, pattern, BUILDS } = require("./shell"), { code, LISTED } = require("./code"), { net: talks, starts: begins, lang } = require("./net"), { MOCK } = require("./http");
const { FARS, FAR, NET, RAW, DB, GUARDED, where, urls, ips, DEV, SERIAL, OPEN } = require("./hosts"), names = (t) => String(t).split(/[^\w.-]+/).filter(Boolean);
// What curl and wget send or write is no address: the options with such a value.
const VALUE = { curl: "AbcCdDeEFhHKmoPQrTtuUwXyYz", wget: "aOoPUtTwQeBDARlXIi" }, DATA = /^--(header|data|data-[\w-]+|form|form-string|json|output|output-dir|user|cookie|cookie-jar|user-agent|referer|request|write-out|max-time|connect-timeout|retry|retry-delay|retry-max-time|cacert|capath|cert|cert-type|key|key-type|pass|range|limit-rate|max-filesize|max-redirs|ciphers|tls13-ciphers|tls-max|interface|dump-header|trace|trace-ascii|stderr|time-cond|upload-file|url-query|oauth2-bearer|aws-sigv4|parallel-max|rate|proto|proto-default|proto-redir|speed-\w+|etag-\w+|config|netrc-file|output-document|directory-prefix|tries|timeout|wait|post-data|post-file|body-data|body-file|method|password|http-user|http-password|load-cookies|save-cookies|accept|reject|domains|level|cut-dirs|quota|append-output|output-file|input-file|ca-certificate|certificate|private-key)$/;
/** The words of curl or wget that can be an address. */
function addresses(p, l) {
  const takes = /^wget/.test(p) ? VALUE.wget : VALUE.curl, out = []; for (let i = 0; i < l.length; i++) {
    const t = l[i].t; if (/^--/.test(t)) { const k = t.indexOf("="); if (k < 0) { if (DATA.test(t)) i++; } else if (!DATA.test(t.slice(0, k))) out.push({ ...l[i], t: t.slice(k + 1) }); continue; }
    if (/^-./.test(t)) { for (let k = 1; k < t.length; k++) { if (takes.includes(t[k])) { if (k === t.length - 1) i++; break; } if (t[k] === "x" && takes === VALUE.curl) { if (k < t.length - 1) out.push({ ...l[i], t: t.slice(k + 1) }); break; } } continue; } out.push(l[i]);
  } return out;
}
/** o.unseen: the guard doesn't see this call, so an address that is not known counts. */
function net(p, w, o = {}) {
  const web = /^(curl|curlie|wget2?)$/.test(p), all = w.slice(1), l = web ? addresses(p, all) : all, at = (h) => where(h, o.box); if (all.some((x) => /^--(abstract-)?unix-socket\b/.test(x.t))) return false;
  const hosts = l.flatMap((x) => [...urls(x.t), ...ips(x.t)]), plain = l.filter((x, i) => !/^-/.test(x.t) && !x.t.includes("://") && (web || !(i && /^-(?:\w*[AbcCdDeEFhHKmoPQrTtuUwXxYyz]$|-(?!.*=))/.test(l[i - 1].t)))), unknown = l.some((x) => x.raw && !/^-/.test(x.t) && /^(?:[a-z]+:\/\/)?[^/?#]*[$`]/i.test(x.t) && !/^(?:[a-z]+:\/\/)?(?:localhost|127\.0\.0\.1|\[::1\])[:/]/i.test(x.t)); if (unknown && o.unseen) return true; const found = hosts.filter((h) => !OPEN(h));
  if (p === "openssl") return l.some((x, i) => /^-connect$/.test(l[i - 1]?.t) && !OPEN(x.t) && at(x.t.replace(/:\d+$/, "")) !== "here"); if (p === "socat") return l.some((x) => { const m = /^(?:tcp|udp|ssl|openssl|sctp|ws)[\d]*(?:-connect|-sendto|-datagram)?:(\[[^\]]*\]|[^:,]*)/i.exec(x.t); return m && !/listen/i.test(x.t) && !OPEN(m[1]) && at(m[1]) !== "here"; }) || found.some((h) => at(h) === "near");
  if (RAW.test(p)) return !l.some((x) => /^-\w*l/.test(x.t)) && (found.some((h) => at(h) !== "here") || plain.some((x) => !/^\d+(-\d+)?$/.test(x.t) && !OPEN(x.t) && at(x.t) !== "here"));
  if (found.some((h) => at(h) === "near")) return true; const only = !hosts.length;
  return plain.some((x) => { const m = /^(?:[^@/\s]{0,300}@)?(\[[^\]]{0,60}\]|[^:/\s?#]{1,300})(:\d+)?(?:[/?#]|$)/.exec(x.t); if (!m || OPEN(m[1]) || /^(GET|HEAD|POST|PUT|PATCH|DELETE|OPTIONS)$/i.test(m[1]) || (/^(http|https|httpie|xhs?)$/.test(p) && /[=]/.test(x.t))) return false; if (/^https?$|^xhs?$/.test(p) && /^:\d*(\/|$)/.test(x.t)) return false; return at(m[1]) === "near" && (only || !!m[2] || /[/]/.test(x.t)); });
}
/** The server that a database's client is told to use: [host]. */
function server(p, w) { const l = w.slice(1).map((x) => x.t), flag = /^k(afka)?cat$/.test(p) ? "b" : "h", out = l.flatMap((t) => [...urls(t), ...[...t.matchAll(/(?:^|\s)host(?:addr)?\s?=\s?([^\s']+)/g)].map((m) => m[1])]); l.forEach((t, i) => { const m = new RegExp(`^(?:-${flag}|--host(?:name)?=)(.+)`).exec(t); if (m) out.push(m[1]); else if (t === `-${flag}` || /^--host(name)?$/.test(t)) out.push(l[i + 1] || ""); }); if (/^mongo(sh)?$/.test(p)) { const x = l.find((t) => /^[\w.-]+:\d+(\/|$)|^[\w-]+(\.[\w-]+)+(\/|$)/.test(t)); if (x) out.push(x); } return out.map((h) => h.replace(/(?<=^[^:]*):\d+.*$|\/(?=\w*$).*$/, "")).filter((h) => h && !/^\//.test(h)); }
const NEXT = /^(minikube|kind(-.*)?|docker-desktop|rancher-desktop|orbstack|colima|microk8s|k3d-.*|default)$/, LOCAL = /^(unix|npipe|fd):|^\//, far = (t) => !LOCAL.test(t) && where(urls(t)[0] ?? t) !== "here";
/** docker with another computer's engine: told before the subcommand, or for every later docker. */
function engine(p, w) {
  const d = docker(p, w), f = d.front, val = (re) => { for (const [i, x] of f.entries()) { const m = re.exec(x.t); if (m) return m[1] !== undefined ? m[1] : f[i + 1]?.t || "?"; } return ""; }, h = val(/^(?:-H|--host|--url)(?:=?(.+))?$/), c = val(/^(?:-c|--context|--connection)(?:=(.+))?$/); if ((h && far(h)) || (c && c !== "default") || f.some((x) => /^(-r|--remote)$/.test(x.t) && p === "podman")) return true;
  const l = w.slice(d.at).map((x) => x.t).filter((t) => !/^-/.test(t)); return (l[0] === "context" && /^(use|create|import|update)$/.test(l[1]) && l[2] !== "default") || (l[0] === "system" && l[1] === "connection" && l[2] !== "list") || (l[0] === "buildx" && l[1] === "create" && l.some((t) => /^(tcp|ssh):/.test(t) && far(t)));
}
const BOXES = /^(docker|podman|nerdctl|docker-compose|podman-compose)$/, BOX = "Kural can’t see what this container does, so it asks each time.";
/** Does this start something in a container? Not what only looks, builds, fetches or stops; nor one without a network (and without a device or the engine's own socket). */
function boxed(p, w) {
  const d = docker(p, w), v = d.inner, o = d.opts.map((x) => x.t); if (o.includes("--help")) return false; if (/-compose$/.test(p) || d.sub === "compose") return /^(up|run|start|exec|restart|watch|scale)$/.test(v) && !o.includes("--no-start") && !o.includes("--dry-run");
  if (/^(stack|service|pod|kube|play)$/.test(d.sub)) { const x = w[d.at + 1]?.t; return { stack: /^(deploy|up)$/, service: /^(create|update|scale|rollback)$/, pod: /^(start|restart)$/, kube: /^play$/, play: /^kube$/ }[d.sub].test(x || ""); } if (!/^(run|start|exec|restart|unpause)$/.test(v)) return false;
  const nets = o.flatMap((t, i) => (/^--net(work)?$/.test(t) ? [o[i + 1]] : /^--net(work)?=/.test(t) ? [t.replace(/^[^=]*=/, "")] : [])); return !(v === "run" && nets.length && nets.every((n) => n === "none") && !o.some((t) => /^--(privileged|device)|\/dev\/|\.sock\b/.test(t)));
}
/** The words of docker with what -e gives to the variables in them: "wget http://$H/" with -e H=10.0.0.9 (6D10). */
function filled(w) { const l = w.map((x) => x.t), v = new Map(l.flatMap((t, i) => { const m = /^(?:(?:-e|--env)=?)?([A-Za-z_]\w*)=([^]*)$/.exec(t); return m && (/^(-e|--env)/.test(t) || /^(-e|--env)$/.test(l[i - 1] || "")) ? [[m[1], m[2]]] : []; })); return v.size ? l.map((t) => t.replace(/\$(?:\{(\w+)[^}]{0,80}\}|(\w+))/g, (m, a, b) => v.get(a || b) ?? m)) : l; }
/** Command lines of a cloud or a cluster that run something on a computer there. */
function cloud(p, w) {
  const t = w.slice(1).map((x) => x.t), s = ` ${t.slice(0, 40).join(" ").slice(0, 2000)} `, l = t.filter((x, i) => !/^-/.test(x) && !/^(-n|--namespace|--context|--kubeconfig|-s|--server|--user|--cluster)$/.test(t[i - 1] || ""));
  if (p === "aws") return / ssm (.* )?(start-session|resume-session|send-command) | ecs (.* )?execute-command | ec2-instance-connect /.test(s); if (p === "gcloud") return / compute (.* )?(ssh|scp|start-iap-tunnel|connect-to-serial-port) /.test(s); if (p === "az") return / (vm|vmss) (.* )?run-command | (ssh|serial-console) | aks command | container exec /.test(s); if (/^fly(ctl)?$/.test(p)) return / (ssh|proxy) /.test(s);
  if (p === "rclone") return !/^(version|config|listremotes|help|completion|genautocomplete|)$/.test(l[0] || "") && (/^(serve|rcd|rc|mount|authorize)$/.test(l[0]) || l.slice(1).some((x) => /^:?[\w .+@-]*:/.test(x)));
  if (p === "kubectl" || p === "oc") { const c = t.findIndex((x) => /^--context(=|$)/.test(x)), name = c < 0 ? "" : t[c].slice(10) || t[c + 1] || ""; return !!l.length && !/^(config|completion|kustomize|help|plugin|options)$/.test(l[0]) && !(l[0] === "version" && t.some((x) => /^--client/.test(x))) && !(name && NEXT.test(name)); } return false;
}
const LOOK = /^(-V|-VV|--version|--help|-help|help|version)$/, NEEDS = /^(ssh|slogin|scp|sftp|plink|pscp|autossh|rsh|sshpass|telnet|nc|ncat|netcat|socat|mosh|ansible|ansible-playbook)$/;
// ssh's own options (getopt). Those that name a program, another host or a tunnel are not on the list.
const SSH = { free: /^[46AaCfGgKkMNnqsTtvXxYy]$/, value: /^[BbcEeIilmOopQ]$/, o: /^(SendEnv|BatchMode|IdentitiesOnly|IdentityFile|IdentityAgent|StrictHostKeyChecking|UserKnownHostsFile|ConnectTimeout|ConnectionAttempts|ServerAlive\w+|LogLevel|Port|User|ControlMaster|ControlPath|ControlPersist|PreferredAuthentications|PubkeyAuthentication|PasswordAuthentication|Compression|AddKeysToAgent|HostKeyAlgorithms|TCPKeepAlive)[= ]/i };
// Git talks to its server through ssh: exactly these words, one quoted path, nothing behind it.
const GIT = /^(?:git[- ](?:upload-pack|receive-pack|upload-archive) '(?:[^'\\]|'\\[!']')*'|git-lfs-(?:authenticate|transfer) '?[\w@./~+-]+'? (?:upload|download)(?: [\da-f]+)?)$/;
/** {host, cmd} or null: an option that Kural does not know, or one that may lead elsewhere. */
function sshHost(l) { let i = 0, host = ""; for (; i < l.length; i++) { const t = l[i]; if (t === "--") continue; if (!/^-./.test(t)) { if (host) break; host = t; continue; } for (let k = 1; k < t.length; k++) { if (SSH.free.test(t[k])) continue; if (!SSH.value.test(t[k])) return null; const v = t.slice(k + 1) || l[++i] || ""; if (t[k] === "o" && !SSH.o.test(v)) return null; break; } } return { host: host.replace(/^ssh:\/\//, "").replace(/^.*@/, "").replace(/(?<=^[^:]*):\d+\/?$/, ""), cmd: l.slice(i) }; }
/** A program of the list that reaches nobody by what it is told: no host at all, this computer, its version. fed: it gets more words from elsewhere. */
function harmless(p, w, fed) {
  if (fed) return false; const l = w.slice(1).map((x) => x.t); if (l.length === 1 && LOOK.test(l[0])) return true; if (w.some((x) => x.raw && OPEN(x.t))) return false; if (!l.length) return NEEDS.test(p);
  if (p === "ssh" || p === "slogin") { const s = sshHost(l); return !!s && (!s.host || where(s.host) === "here" || GIT.test(s.cmd.join(" "))); }
  if (p === "scp" || p === "sftp") { if (l.some((t) => /^-\w*[SoFJD]/.test(t))) return false; const to = l.filter((t, i) => !/^-/.test(t) && !/^-[BbciloPsX]$/.test(l[i - 1] || "")).map((t) => /^(?:[a-z]+:\/\/)?(?:[^@/]*@)?(\[[^\]]*\]|[^/:]+):/.exec(t)?.[1] || (p === "sftp" || t.includes("://") ? t.replace(/^[a-z]+:\/\//, "").replace(/^.*@/, "").replace(/[:/].*$/, "") : "")).filter(Boolean); return to.every((h) => where(h) === "here"); }
  return false;
}
/** Does this program, with these words, reach another computer or a machine? The reason, or "". Asked for a command as text, and by the guard for one that starts.
 *  o: {fed: it gets more words from elsewhere, unseen, box: it runs in a container} */
// They give an address to a browser or another program that may run already: neither the guard nor the barrier meets that one.
const OPENS = /^(open|xdg-open|gio|gvfs-open|kde-open\d?|sensible-browser|x-www-browser|www-browser|gnome-www-browser|gapplication|gtk-launch|start|explorer|safari|opera|(firefox|google-chrome|chromium|chrome|brave|microsoft-edge|msedge|vivaldi|epiphany)[\w-]*)$/;
const shows = (t) => { const m = /^([a-z][a-z\d+.-]*):\/\/(?:[^@/]*@)?(\[[^\]]*\]|[^:/?#]*)/i.exec(t); return m ? !/^(file|mailto)$/i.test(m[1]) && (/^https?$/i.test(m[1]) ? where(m[2]) === "near" : where(m[2]) !== "here") : /^[\d.]+(:\d+)?(\/|$)/.test(t) && ips(t).some((h) => where(h) === "near"); };
function reaches(p, w, o = {}) {
  const say = `It works on another computer (${p}).`, l = w.slice(1), { fed } = o; if (FAR.test(p)) return harmless(p, w, fed) ? "" : say; if (NET.test(p)) return !harmless(p, w, fed && RAW.test(p)) && ((fed && RAW.test(p)) || net(p, w, o) || l.some((x) => (p === "curl" ? /^(-\w*K|--config\b)/ : /^(-i|--input-file\b)/).test(x.t) && /^(curl|wget2?)$/.test(p))) ? say : "";        // (the addresses stand in a file)
  if (p === "rsync" && l.some((x) => /^(rsync:\/\/|[^-/\s][^/\s]{0,300}:)/.test(x.t) && where(x.t.replace(/^rsync:\/\//, "").replace(/^[^@/]{0,300}@/, "").replace(/(?<!\[[^\]]{0,60}):.*$|\/.*$/, "")) !== "here")) return say;
  if (DB.test(p)) return server(p, w).some((h) => (OPEN(h) ? o.unseen && !o.box : where(h, o.box) !== "here")) ? say : ""; if (/^(aws|gcloud|az|fly|flyctl|rclone|kubectl|oc)$/.test(p)) return cloud(p, w) ? say : "";
  if (BOXES.test(p)) return engine(p, w) ? say : boxed(p, w) && o.boxes !== false ? BOX : ""; if (OPENS.test(p) || (/^python[\d.]*$/.test(p) && l.some((x) => x.t === "webbrowser"))) return l.some((x) => shows(x.t)) ? say : ""; if (/^(ls|stat|test|\[|\[\[|file|udevadm|readlink|echo|printf)$/.test(p)) return ""; const d = l.find((x) => SERIAL.test(x.t.replace(/^\w{1,40}=/, "").replace(/^-F/, ""))); return d ? `It uses a device (${d.t.replace(/^\w+=/, "")}).` : "";
}
// Programs whose words are only text, so "/usr/bin/ssh" in one of them starts nothing.
const TEXT = /^(echo|print|printf|git|gh|glab|grep|egrep|fgrep|rg|ag|sed|cat|ls|head|tail|wc|cut|sort|uniq|diff|test|\[|\[\[|jq|yq|tee|touch|mkdir|rm|code|open|xdg-open|read|export|local|declare|typeset|readonly|set|unset|:|true|false|cd|pushd|alias|case|for|select|function|return|exit|logger|notify-send|say|npm|yarn|pnpm|which|type|man|curl|wget|http|jira)$/;
// A command handed over as one word: by an option's name, or with its whole path (that one the guard doesn't see). LINE: at the start of a line.
const HANDED = new RegExp(`^--?[\\w-]{1,40}=(?:exec=)?(?:\\S{0,200}/)?(${LISTED})\\s+\\S`), WHOLE = new RegExp(`/s?bin/(${LISTED})(?![\\w./-])`), LINE = new RegExp(`(?:^|[;&|({]|\\b(?:do|then|else|sudo|exec)\\s)[ \\t]{0,40}(?:\\w{1,40}=\\S{0,200}[ \\t]{1,8}){0,4}(?:\\S{0,200}/)?(${LISTED})[ \\t]{1,8}\\S`, "m");
/** Compiled tools that everybody has, by name: they can't carry the barrier (Go, static), and they are no robot's. Only in the system's folders and the usual ones of a person or a package (../barrier.js). */
const KNOWN = new Set("gh glab uv uvx rg fd fdfind bat eza exa delta fzf jq yq just node bun bunx deno go gofmt gopls dlv golangci-lint staticcheck cargo rustc rustup rustfmt cargo-clippy clippy-driver rust-analyzer sccache claude codex agy ollama kubectl helm k9s kind minikube terraform tofu terragrunt packer vault pulumi esbuild ruff ty biome oxlint oxfmt dprint swc turbo tsgo tsc lightningcss tailwindcss sass dart workerd act air buf protoc protoc-gen-go sqlc ffmpeg ffmpeg-linux ffprobe goose templ hugo caddy mkcert cloudflared flyctl supabase stripe firebase vercel lefthook gitleaks trivy hadolint shellcheck shfmt taplo typos watchexec hyperfine tokei starship zoxide lazygit lazydocker dive pnpm volta fnm mise asdf direnv pixi micromamba rye zig zls ninja mold lld ldconfig ldconfig.real snap snapctl snapd containerd containerd-shim-runc-v2 dockerd docker-proxy docker-init runc crun rootlesskit rtla acpidbg nvidia-ctk nvidia-cdi-hook nvidia-container-runtime nvidia-container-runtime-hook buildkitd buildx tree-sitter actionlint goreleaser ko crane sqlite3".split(" "));
// (/opt/local is MacPorts' folder: on Linux anybody's program may lie there)
const WIN = process.platform === "win32", owns = (os) => (os === "win32" ? /^[a-z]:\\(Windows|Program Files( \(x86\))?|ProgramData\\chocolatey|(msys|mingw|cygwin)\d*(?!\\home\\)|Strawberry)\\|\\AppData\\Local\\(Programs|Microsoft|Volta)\\|\\scoop\\(apps|shims)\\/i : os === "darwin" ? /^\/(usr|bin|sbin|lib\w*|snap|nix|System|Library|Applications|opt\/(homebrew|local))\// : /^\/(usr|bin|sbin|lib\w*|snap|nix|System|Library|Applications|opt\/homebrew)\//), OWNS = owns(process.platform), ROOTS = /^(sudo|doas|pkexec)$/;
// How a program begins that no text shows: Linux, a Mac (one kind of processor, or several in one file), Windows.
const MAGIC = /^(\x7fELF|\xcf\xfa\xed\xfe|\xce\xfa\xed\xfe|\xfe\xed\xfa[\xce\xcf]|\xca\xfe\xba\xbe|MZ)/, PACKED = /[\\/](node_modules|\.?venv|site-packages)[\\/]/, KEPT = /[\\/](\.nvm|\.pyenv|\.rbenv|\.asdf|\.volta|\.sdkman|\.rustup|mise|(mini|ana)conda\d?|mini(forge|mamba)\d?)[\\/]/i;
/** Windows: what pip installs with a package (pip and pytest themselves, too) is a small .exe there that starts Python with it. Elsewhere it is a text. */
const PIPS = (f) => WIN && /\\Scripts\\[^\\]+\.exe$/i.test(f) && (/\\Roaming\\Python\\Python\d+\\/i.test(f) || fs.existsSync(path.join(f, "..", "..", "python.exe")));
/** The same program copied elsewhere, as pipx does: what lies packed at its end is one __main__.py and nothing else. */
const LAUNCHES = (h) => { const b = Buffer.alloc(79); fs.readSync(h, b, 0, 79, Math.max(0, fs.fstatSync(h).size - 79)); return /^PK\x01\x02[^]{42}__main__\.pyPK\x05\x06/.test(b.toString("latin1")); };
/** Is this word a compiled program that is no part of the system? alone: no barrier stands behind (a Mac, Windows), so one in the project counts whatever its name is. */
function compiled(t, at, alone = false, more = []) {
  const mine = at && !isHomeOrAbove(at), l = /[\\/]/.test(t) ? [path.resolve(at || "/", expand(t))] : [...more, ...(process.env.PATH || "").split(path.delimiter)].map((d) => path.join(d, t)); for (const y of l) for (const x of WIN && !/\.\w{1,4}$/.test(y) ? [`${y}.exe`, y] : [y]) { let f = x, h; try { f = fs.realpathSync(x); if (!fs.statSync(f).isFile()) continue; } catch { continue; } const n = base(x).replace(/\.exe$/i, "");
    if (OWNS.test(f) || PACKED.test(f) || PIPS(f)) return false; if (alone ? (KNOWN.has(n) || F.CODE.test(n) || BUILDS.test(n) || KEPT.test(f)) && !(mine && within(f, [at])) : KNOWN.has(n)) return false; try { h = fs.openSync(f, "r"); const b = Buffer.alloc(4); fs.readSync(h, b, 0, 4, 0); return MAGIC.test(b.toString("latin1")) && !(WIN && LAUNCHES(h)); } catch { return false; } finally { if (h !== undefined) fs.closeSync(h); } } return false;
}
/** Build and start in one word: what starts is his own program. (A single .go file is read like any script.) */
const RUNS_OWN = /^((cargo|swift|dotnet|zig|flutter|dart|go(?= run (?!\S+\.go\b))|bazel|stack|cabal|sbt|mill|dub|nimble) (run|r)\b|cargo watch\b|(gradlew?(\.bat)?|mvnw?(\.cmd)?) (\S+ )*(\S+:)?(run|bootRun|exec|java)\b)/;
/** Without the barrier: does this command start something that Kural can't see through? A compiled program of his own, one that this very command makes first, a .jar, a .exe behind cmd. */
function blind(y, made, more) {
  const { w, at } = y, t = w[0].t, p = base(t), l = w.slice(1); if (w[0].raw || y.box) return ""; if (p === "java" || p === "javaw") return l.some((x) => !/^-/.test(x.t)) ? p : ""; if (RUNS_OWN.test(`${p} ${l.filter((x) => !/^[-+]/.test(x.t)).slice(0, 40).map((x) => x.t).join(" ")}`)) return p;
  if (WIN && /^(cmd|start|powershell|pwsh)(\.exe)?$/i.test(p)) { const x = l.flatMap((x) => x.t.split(/[\s"']+/)).find((x) => x && !/^[/-]\w*$/.test(x) && (/\.(exe|com|bat|cmd|ps1)$/i.test(x) || compiled(x, at, true))); return x ? base(x) : ""; }
  if (p === "open") { const x = l.find((x, i) => /\.(command|tool|terminal|app|pkg|workflow)\/?$/i.test(x.t) && !/^(\/Applications|\/System)\//.test(x.t) && (x.t.includes("/") || l[i - 1]?.t !== "-a")); return x ? base(x.t) : ""; } if (compiled(t, at, true, more)) return p; if (at === null && /[\\/]/.test(t) && !path.isAbsolute(expand(t))) return p; if (!/[\\/]/.test(t) || !at || PACKED.test(`${path.resolve(at, expand(t))}`)) return ""; const f = path.resolve(at, expand(t)); return made && !OWNS.test(f) && !(KNOWN.has(p) && !within(f, [at])) && !fs.existsSync(f) ? p : "";
}
const MAKES = /^(make|gmake|cmake|ninja|meson|cargo|go|swift|swiftc|dotnet|xcodebuild|zig|bazel|curl|wget|tar|unzip|cp|mv|ln|install|base64|dd)$/;
const ROUND = "It goes around the guard that Kural keeps in front of programs like ssh.", FIXED = /^\/(?:usr\/)?(?:local\/)?s?bin\/[^/]*$/;
const NAME = /^[\w.:%[\]-]+$/, LIKE = /^(ssh|slogin|rsh|rlogin|autossh|plink|mosh)$/, ONLY = /^(sudo|env|time|nohup|timeout|xargs|parallel)$/;
/** The machines that these words name, for the card's title: {l: [names], open: there may be another one}. */
function hosts(p, w) {
  const l = w.slice(1), t = l.map((x) => x.t), out = [], at = (x) => String(x).replace(/^[a-z]+:\/\//i, "").replace(/^[^@/]*@/, ""); let open = false; if (p === "sshpass") { const i = w.findIndex((x, k) => k && /^(ssh|scp|sftp|rsync)$/.test(base(x.t))); return i > 0 ? hosts(base(w[i].t), w.slice(i)) : { l: [], open: true }; }
  if (LIKE.test(p)) { let i = 0; for (; i < t.length; i++) { if (!/^-./.test(t[i])) break; const v = /^-\w*?([BbcDEeFIiJLlmOopQRSWw])(.*)$/.exec(t[i]); if (!v || /^--/.test(t[i])) continue; const x = v[2] || t[++i] || ""; if (/[JWFSLRD]/.test(v[1]) || (v[1] === "o" && /^\s*(hostname|proxy|match|localcommand|remotecommand|include)/i.test(x))) open = true; } if (t[i] && !l[i].raw) out.push(at(t[i]).replace(/(?<=^[^:]*):\d+\/?$/, "")); else open = true; }
  else if (/^(scp|sftp|rsync|pscp|psftp)$/.test(p)) { t.forEach((x, i) => { if (/^-/.test(x) || /^-[eoiFPSJ]$/.test(t[i - 1] || "")) { if (/^-\w*[oFJS]|^-e|^--rsh/.test(x)) open = true; return; } const m = /^(?:[a-z]+:\/\/)?(?:[^@/\s]*@)?(\[[^\]]*\]|[^/:\s]+)(?::|$)/.exec(x); if (m && (/:/.test(x) || /^p?sftp$/.test(p))) l[i].raw ? (open = true) : out.push(m[1]); }); }
  else if (BOXES.test(p) && !engine(p, w)) { const f = filled(w.slice(1)).flatMap((t) => [...urls(t), ...ips(t)]).filter((h) => where(h, true) === "near" && NAME.test(h)); return { l: [...new Set(f)], open: true }; }
  else if (NET.test(p) || /^(ftp|tftp|lftp|docker|podman|nerdctl|docker-compose|mosquitto_\w+|mbpoll|modpoll)$/.test(p)) { const web = /^(curl|curlie|wget2?)$/.test(p), of = web ? addresses(p, l) : l, f = of.flatMap((x) => [...urls(x.t), ...ips(x.t)]); out.push(...(f.length ? f : web ? of.filter((x) => !/^-/.test(x.t)).slice(0, 1).map((x) => at(x.t).replace(/[:/].*$/, "")) : t.filter((x, i) => !/^-/.test(x) && !/^\d+$/.test(x) && !/^-/.test(t[i - 1] || "")).slice(0, 1).map((x) => at(x).replace(/[:/].*$/, "")))); if (of.some((x) => x.raw)) open = true; }        // (5D5: not what a header holds)
  else if (DB.test(p)) out.push(...server(p, w));
  const d = t.find((x) => SERIAL.test(x.replace(/^\w+=/, "").replace(/^-F/, ""))); if (d) out.push(d.replace(/^\w+=/, "").replace(/^-F/, "")); const good = [...new Set(out.map((h) => h.replace(/:\d+$/, "")))].filter((h) => h && (d || where(h) !== "here")); return { l: good.filter((h) => NAME.test(h) || SERIAL.test(h)), open: open || !good.length || good.some((h) => !NAME.test(h) && !SERIAL.test(h)) };
}
/** The words with what Kural knows of the variables in them; more than one reading when a variable had several values. */
function known(it, y) {
  if (!y.w.some((x) => x.raw && OPEN(x.t))) return [y.w]; const f = y.w.map((x) => (x.raw && OPEN(x.t) ? it.fill(x, y.at).l : null)), as = (x, t) => ({ ...x, t, raw: OPEN(t) || /[*?[]/.test(t) }), out = [y.w.flatMap((x, i) => (!f[i]?.length ? [x] : /^\$(\w+|\{\w+\})$/.test(x.t) && !OPEN(f[i][0]) ? f[i][0].split(/\s+/).filter(Boolean).map((t) => as(x, t)) : [as(x, f[i][0])]))];
  f.forEach((l, i) => l?.slice(1, 8).forEach((t) => { if (!OPEN(t) && out.length < 24) out.push(y.w.map((x, k) => (k === i ? as(x, t) : f[k]?.length ? as(x, f[k][0]) : x))); })); return out.filter((w) => w.length);
}
/** PATH=… puts a folder in front of the guard's that holds one of its programs. (Not for az, gh and the like alone: ~/.local/bin, where many have
 * them, stands in front in every second set-up line. Written plainly they are still read.) */
const HARD = GUARDED.filter((n) => !/^(gh|glab|aws|gcloud|az|fly|flyctl|kubectl|oc|rclone|docker-compose|podman-compose|nerdctl|http|https|xh|psql|pg_\w+|mysql\w*|mariadb|mongo\w*|kcat|kafkacat|et)$/.test(n));
/** The folders that this command puts into PATH itself. */
const adds = (it, x, at) => it.fill({ ...x, t: x.t.slice(5), at: x.at.map((a) => a - 5) }, at).l.flatMap((t) => t.split(":")).filter((d) => d && !/[$`]/.test(d) && (at || path.isAbsolute(expand(d)))).map((d) => path.resolve(at || "/", expand(d)));
const rounds = (it, x, at) => { const v = { ...x, t: x.t.slice(5), at: x.at.map((a) => a - 5) }, has = (d) => { try { const s = new Set(fs.readdirSync(d)); return HARD.some((n) => s.has(n) || s.has(`${n}.exe`)); } catch { return false; } }; return it.fill(v, at).l.some((t) => { for (const d of t.split(":")) { if (/^\$\{?PATH\b/.test(d) || /[\\/]guard[\\/]bin$/.test(d)) return false; if (/^[/~]/.test(d) && has(expand(d))) return true; } return false; }); };
// One command is judged several times (before its card, on his yes, just before it runs), so what was found for the same texts is kept, with the
// config files it read: they are read again each time, which also ties them to his yes (../bound.js), and one that changed is a new question.
const kept = new Map(), ENV = (t) => [...new Set(t.match(/\b[A-Z][A-Z\d_]{2,60}\b/g) || [])].slice(0, 300);
function result(files, o) {
  const key = crypto.createHash("sha256").update(JSON.stringify([files.map((y) => [y.file, y.code, y.prog, y.dim, y.box]), o.at, o.args, [...new Set(files.flatMap((y) => ENV(y.code)))].map((n) => [o.shell(n), process.env[n]])])).digest("hex"), old = kept.get(key); if (old && [...old.read].every(([f, t]) => F.text(f) === t)) return old.r;
  const { v: r, files: read } = F.noted(() => ({ ...talks(files, o), ran: begins(files, o).map((l) => ({ w: l.map((x) => ({ t: x.s.replace(/\0/g, "$"), raw: x.s.includes("\0"), subs: [], at: [] })), dark: l.find((x) => x.dark)?.o || "" })) })); for (const [f, t] of read) F.note(f, t); if (kept.size > 60) kept.delete(kept.keys().next().value); kept.set(key, { r, read }); return r;
}
/** The programs that a command starts, each with the files of the project that it loads, and what they talk to: [{files, r}]. seen: everything the command starts. */
function programs(it, seen) {
  const all = seen.filter((x) => x.code !== undefined), by = new Map(), behind = (hit) => { for (const x of seen) { const i = x.w.findIndex(hit); if (i >= 0) return x.w.slice(i + 1).flatMap((v) => it.fill(v, x.at).l.slice(0, 4)); } return null; };
  for (const y of all) { const k = y.root ?? y.file ?? y.code; by.set(k, [...(by.get(k) || []), y]); }
  return [...by.values()].map((files) => {
    const y = files[0]; let args = null; if (y.inline) args = behind((v) => v.t === y.code); else for (const f of files.map((x) => x.file)) if (f && (args = behind((v) => base(v.t) === base(f) || f.endsWith(`/${v.t.replace(/\./g, "/")}.py`)))) break;
    const shell = (n) => it.fill({ t: `$${n}`, raw: true, subs: [], at: [] }, y.at).l.filter((t) => t !== `$${n}`); return { files, r: result(files, { file: y.file, at: y.at || "/", args, shell }) };
  });
}
const read = (y) => code(y.code, y.inline ? y.prog : "", /^(py|js)$/.test(lang(y)));
const BLIND = "Kural can’t see the machine: the program gets its address from somewhere that Kural can’t read.", BIG = "Kural can’t read all of this program, and it talks to other computers.";
/** Why a program with this result asks, or "". found: a test that the framework finds by itself; an address that nobody knows is mostly its own server. */
const because = (r, found) => (found && !r.libs.size && !r.l.length ? "" : r.libs.size ? `It works on another computer (${[...r.libs][0]}).` : r.l.length ? `It works on another computer (${"network"}).` : r.hole ? BLIND : r.big ? BIG : "");
/** With the barrier at the connection in place (../barrier.c) these need no card before: everyday work that sends nothing to a machine (6D7). A library for robots
 *  whose only address is this computer; a test file with stand-ins, also started directly; "which address do I have?" (a UDP socket that sends nothing). */
function calm(files, r) {
  const all = files.map((y) => y.code || "").join("\n"); if (files[0].tests || files[0].found) return true; if (files.some((y) => y.dim)) return false;
  if (files.some((y) => MOCK.test(y.code || "") || /\bpatch(?:\.\w+)?\s*\(|\bMagicMock\b|\bmonkeypatch\b/.test(y.code || "")) && files.some((y) => /(^|[\\/])(test_[^\\/]*|[^\\/]*_test)\.py$|\.(test|spec)\.[cm]?[jt]sx?$/.test(y.file || "") || /^\s*(?:import|from)\s+(?:unittest|pytest)\b/m.test(y.code || ""))) return true;
  if (/SOCK_DGRAM/.test(all) && /getsockname\s*\(/.test(all) && !/\.send(to|msg|all)?\s*\(/.test(all) && !r.libs.size && r.l.length && r.l.every((x) => new RegExp(`\\.connect(?:_ex)?\\s*\\(\\s*\\(\\s*["']${x.h.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}["']\\s*,`).test(all))) return true;
  return r.libs.size > 0 && !r.l.length && !r.hole && !r.big && /\blocalhost\b|(?<![\w.])127\.\d+\.\d+\.\d+/.test(all) && ![...urls(all), ...ips(all)].some((h) => where(h) === "near") && !SERIAL.test(all) && !/\/dev\/|\bCOM\d|\bserial\b/i.test(all);
}
/** All machines that a command names, also in the scripts it starts. more: what the guard saw. */
function machines(cmd, cwd = "/", more, watched = false) {
  const out = new Set(more?.l || []), it = starts(cmd, cwd, { files: true }), all = []; let open = !!more?.open, any = !!more, lost = false; for (const y of it) all.push(y);
  for (const y of all) for (const h of composed(it, y)) { any = true; out.add(h); }
  for (const y of all) {
    if (y.built && (watched || onlyBuilds(cmd))) continue; const p = y.w.length && !y.bad ? base(y.w[0].t) : ""; let hit = false; if (p && !ONLY.test(p)) for (const w of known(it, y)) if (reaches(p, w, y)) { any = hit = true; if (y.w.some((x) => x.raw && OPEN(x.t) && it.fill(x, y.at).l.some((t, i) => OPEN(t) || i > 7))) open = true; const h = hosts(p, w); h.l.forEach((x) => out.add(x)); if (h.open || y.fed) open = true; } if (hit) continue;
    if (y.code !== undefined) { if (watched && (y.tests || calm([y], NOBODY))) continue; if (read(y)) { any = true; const l = [...urls(y.code), ...ips(y.code)].filter((h) => where(h) === "near" && NAME.test(h) && !/^%|%[sdr(]/.test(h)); l.forEach((x) => out.add(x)); if (!l.length) lost = true; } } else if (y.hidden || y.opaque) open = true;
  }
  for (const { files, r } of programs(it, all.filter((y) => !(y.built && (watched || onlyBuilds(cmd)))))) {
    if (watched && calm(files, r)) continue; for (const { w, dark } of r.ran) { const p = base(w[0].t); if (!reaches(p, w)) continue; any = true; const h = hosts(p, w); if (dark) h.l.forEach((x) => F.secrets.hosts.set(x, dark)); { h.l.forEach((x) => out.add(x)); if (h.l.length && !h.open) lost = false; else open = true; } }
    if (!because(r, files[0].found)) continue; any = true; const l = r.l.filter((x) => NAME.test(x.h)); for (const x of l) { out.add(x.h); if (x.dark) F.secrets.hosts.set(x.h, x.o); } if (r.hole || r.big || r.open || l.length < r.l.length) open = true; else if (l.length) lost = false; }
  if (lost) open = true; if (watched && out.size && !all.some((y) => y.away || BOXES.test(base(y.w[0]?.t || "")))) open = false;        // another address asks by itself, with its name
  return { l: [...out], open: open || !any || !out.size };
}
/** A test that replaces the client. */
const fake = (all, y) => MOCK.test(y.code) || all.some((x) => x.root === y.root && MOCK.test(x.code || ""));
const NOBODY = { l: [], libs: new Set(), hole: false, big: false };
const HOSTISH = /(^|_)(HOST(NAME)?|IP|ADDR(ESS)?|UR[LI]|ENDPOINT|SERVER|BROKER|TARGET|ROBOT|PLC|CONTROLLER)(_?\d+)?$/i;
/** May his yes count for the rest of the chat? Reading what a container runs can't be complete (7D1: COPY and python -m, a folder that is mounted), so every start
 *  asks (rule 1). Only databases and the like (images.js) need one yes in a chat. */
function lasting(cmd, cwd = "/") {
  if (remote(cmd, cwd, { mocks: false, boxes: false })) return false; const all = [...starts(cmd, cwd, { files: true })].filter((y) => y.w[0] && BOXES.test(base(y.w[0].t))); if (all.length !== 1) return false; const [y] = all, p = base(y.w[0].t);
  if (y.at === null || y.box || y.w.some((x) => x.raw) || process.env.COMPOSE_FILE || /\bCOMPOSE_|(^|[\s;&|])\w+=/.test(String(cmd).replace(/(-e|--env)[= ]\S+/g, "")) || !boxed(p, y.w)) return false; const d = docker(p, y.w), t = y.w.map((x) => x.t);
  if (!/-compose$/.test(p) && d.sub !== "compose") { const i = y.w.length - 1; return d.inner === "run" && !d.front.length && !d.cmd.length && plain.run(t.slice(y.w.indexOf(d.opts[0]) > 0 ? y.w.indexOf(d.opts[0]) : i, i), t[i], y.at); }
  const words = t.slice(1).filter((x, i) => !(i === 0 && x === "compose")), files = [], left = []; for (let i = 0; i < words.length; i++) { const x = words[i]; if (/^(-f|--file)$/.test(x)) files.push(words[++i] || ""); else if (/^--file=/.test(x)) files.push(x.slice(7)); else if (/^(-p|--project-name)$/.test(x)) i++; else if (!/^(-d|--detach|--wait|--remove-orphans|--force-recreate|--no-recreate|--quiet-pull|--no-build|--project-name=.*)$/.test(x)) left.push(x); }
  if (left[0] !== "up" || left.slice(1).some((x) => !/^[\w][\w.-]*$/.test(x))) return false; const first = files.length ? "" : near_compose(y.at); return plain.compose(files.length ? files.map((f) => path.resolve(y.at, expand(f))) : first ? [first, ...["yaml", "yml"].map((e) => first.replace(/\.ya?ml$/, `.override.${e}`)).filter((f) => fs.existsSync(f))] : []);
}
const near_compose = (dir, n = 0) => { const f = ["compose.yaml", "compose.yml", "docker-compose.yaml", "docker-compose.yml"].map((x) => path.join(dir, x)).find((x) => fs.existsSync(x)); return f || n > 8 || path.dirname(dir) === dir ? f : near_compose(path.dirname(dir), n + 1); };
/** For the card: the container that a command goes into, when it starts none. "": it starts one. */
function into(cmd, cwd) { const l = [...starts(cmd, cwd, { files: true })].filter((y) => y.w[0] && !y.box && BOXES.test(base(y.w[0].t)) && boxed(base(y.w[0].t), y.w)).map((y) => inside(y.w)); return l.length && l.every(Boolean) ? [...new Set(l)].join(", ") : ""; }
/** The container's name in the words of docker exec. */
function inside(w) { const d = docker(base(w[0].t), w); if (d.inner !== "exec") return ""; const l = w.map((x) => x.t), rest = d.cmd.length ? l.slice(0, l.length - d.cmd.length) : l; return rest.at(-1) || ""; }
/** The machines that the scripts of a container name, read as if they ran here: ssh robot, a library for robots. Only for the card. */
function boxNames(cmd, cwd = "/") {
  const l = new Set(), info = { files: new Set(), next: new Set() }, it = starts(cmd, cwd, { files: true }), all = [...it], name = (hs) => { for (const h of hs) if (where(h) === "near" && NAME.test(h) && !info.next.has(String(h).toLowerCase())) l.add(h); };
  for (const y of all) for (const h of composed(it, y, info)) l.add(h); for (const y of all) if (y.box && y.w.length) { const p = base(y.w[0].t); if (GUARDED.includes(p) && !BOXES.test(p)) name(hosts(p, y.w).l); }
  for (const f of info.files) { const t = F.text(f) || "", k = /\.py$/.test(f) || /^#!.*python/.test(t) ? "python3" : /\.[cm]?[jt]sx?$/.test(f) || /^#!.*node/.test(t) ? "node" : /\.(ba|z|k|da)?sh$/.test(f) || /^#!.*sh\b/.test(t) ? "sh" : ""; if (k) name(machines(k === "sh" ? t : `${k} '${f.replace(/'/g, "'\\''")}'`, path.dirname(f)).l); }
  return [...l];
}
const SCAN = /\.(py|[cm]?[jt]sx?|sh|ya?ml|toml|json|ini|cfg|conf|properties|rb|go|rs|java|cc?|cpp|h)$/, SKIP = /^(\..*|node_modules|venv|dist|build|target|vendor|__pycache__)$|lock/;
/** The files of a folder that a container gets, up to 200 of them. */
function under(dir) {
  const out = [], todo = [dir]; if (isHomeOrAbove(dir) || OWNS.test(`${dir}/`) || /^\/(var|etc|proc|sys|dev|run|tmp\/?$)/.test(dir)) return out; for (let n = 0; todo.length && n < 60 && out.length < 200; n++) { const d = todo.shift(); let l = []; try { l = fs.readdirSync(d, { withFileTypes: true }); } catch { continue; } for (const e of l) { if (SKIP.test(e.name)) continue; const f = path.join(d, e.name); if (e.isDirectory()) todo.push(f); else if (e.isFile() && SCAN.test(e.name) && out.length < 200) try { if (fs.statSync(f).size < 200000) out.push(f); } catch { /* gone */ } } } return out;
}
/** The machines that the files of a container name, for its card: the compose file with its variables, a Dockerfile, what is mounted or copied, and the scripts of its command. */
function composed(it, y, info = { files: new Set(), next: new Set() }) {
  const p = y.w[0] ? base(y.w[0].t) : ""; if (!BOXES.test(p) || y.at === null || y.box || !boxed(p, y.w)) return []; const at = y.at || "/", d = docker(p, y.w), l = filled(y.w.slice(1).map((x) => (x.raw ? { ...x, t: it.fill(x, y.at).l[0] ?? x.t } : x))), out = new Set(), seen = new Set(), comp = /-compose$/.test(p) || d.sub === "compose";
  const near_ = (h) => { h = String(h).toLowerCase(); if (/^[a-z][\w-]*$/.test(h) && where(h) === "near" && !info.next.has(h) && NAME.test(h)) out.add(h); };
  const dotted = (t, dark) => { for (const h of [...urls(t), ...ips(t.replace(/\d+(?:\.\d+){3}\/\d+/g, "")), ...[...t.matchAll(/(?<![\w.-])[\w-]+(?:\.[\w-]+)*\.(?:local|lan|internal|invalid|home|corp)(?![\w.-])/gi)].map((m) => m[0])]) if (where(h, true) === "near" && NAME.test(h)) { out.add(h); if (dark) F.secrets.hosts.set(h, dark); } }, take = (t, dark) => { urls(t).forEach(near_); dotted(t, dark); };
  /** One variable that the container gets. */
  const pair = (k, v) => { if (v === undefined || v === null) { v = process.env[k]; if (v === undefined) return; take(` ${v} `, `an address from ${k}`); } v = String(v).trim().replace(/^["']|["']$/g, ""); if (/^\w+$/.test(k) && k !== "hostname" && HOSTISH.test(k) && !/^(true|false|yes|no|none|null|\d*)$/i.test(v)) near_(v.replace(/:\d+$/, "")); }, pairs = (t) => { for (const m of t.matchAll(/^\s*(?:export\s+)?(\w+)\s*=\s*([^\n#]*)/gm)) pair(m[1], m[2]); };
  /** The files that a command's words name. mounts: [[here, there]] */
  const scripts = (t, dir, mounts) => { for (const m of String(t).match(/[\w@%+./-]{1,300}/g)?.slice(0, 400) || []) { if (!/[/.]/.test(m) || /^[\d.]+$/.test(m)) continue; const l = [path.resolve(dir, m), ...mounts.flatMap(([a, b]) => (m === b ? [a] : m.startsWith(`${b.replace(/\/$/, "")}/`) ? [path.join(a, m.slice(b.replace(/\/$/, "").length))] : /^\//.test(m) ? [] : [path.join(a, m)]))]; for (const f of l) if (!seen.has(f) && seen.size < 60) { seen.add(f); const x = F.text(f); if (x) { info.files.add(f); take(x.replace(/^\s*#.*$/gm, "")); if (seen.size < 40 && /\.(sh|py|[cm]?js|ts)$/.test(f)) scripts(x, path.dirname(f), mounts); } } } };
  const folders = new Set(), folder = (dir) => { if (folders.has(dir) || folders.size > 5) return; folders.add(dir); for (const f of under(dir)) { const x = F.text(f); if (x) dotted([...urls(x), ...ips(x), ...[...x.matchAll(/["']([\w-]+(?:\.[\w-]+)*\.(?:local|lan|internal|invalid|corp))["'\/:]/gi)].map((m) => m[1])].filter((h) => /^[\w.-]+$/.test(h) && (h.includes(".") && (/^\d/.test(h) || !/\b(env|process|this)\b/.test(h)))).join("\n")); } }, given = (f) => { try { if (fs.statSync(f).isDirectory()) folder(f); else if (/\.\w+$/.test(f)) scripts(f, "/", []); } catch { /* not there */ } };
  const dockerfile = (f) => { if (seen.has(f)) return; seen.add(f); const x = F.text(f); if (x) { take(x.replace(/^\s*#.*$/gm, "")); scripts([...x.replace(/\\\r?\n/g, " ").matchAll(/^\s*(?:CMD|ENTRYPOINT|COPY|ADD)\b(.*)$/gim)].map((m) => m[1]).join(" "), path.dirname(f), [[path.dirname(f), "/"]]); if (/^\s*(COPY|ADD)\b/im.test(x)) folder(path.dirname(f)); } };
  const sources = (t) => { const m = /^((?:~|\.{1,2})?\/?[^:]*):(\/[^:]*)/.exec(unix(t)); return m && /^[~./]/.test(m[1]) ? [[path.resolve(at, expand(m[1])), m[2]]] : []; };
  if (!comp) {
    const mounts = l.flatMap((t, i) => (/^(-v|--volume)$/.test(l[i - 1] || "") ? sources(t) : /^(-v|--volume=)/.test(t) ? sources(t.replace(/^(-v|--volume=)/, "")) : (/^--mount$/.test(l[i - 1] || "") || /^--mount=/.test(t)) && /(?:source|src)=([^,]+)/.test(t) ? [[path.resolve(at, expand(/(?:source|src)=([^,]+)/.exec(t)[1])), /(?:target|destination|dst)=([^,]+)/.exec(t)?.[1] || "/"]] : []));
    l.forEach((t, i) => { const f = /^--env-file$/.test(l[i - 1] || "") ? t : /^--env-file=/.test(t) ? t.slice(11) : ""; if (f) { const x = F.text(path.resolve(at, expand(f))); if (x) { take(x, `an address from ${path.basename(f)}`); pairs(x); } } const m = /^(\w+)(?:=([^]*))?$/.exec(/^(-e|--env)$/.test(l[i - 1] || "") ? t : /^--env=/.test(t) ? t.slice(6) : /^-e./.test(t) ? t.slice(2) : ""); if (m) pair(m[1], m[2]); });
    if (d.cmd) { const c = filled(d.cmd).join(" "); take(c); scripts(c, at, mounts); } for (const [a] of mounts) given(a); if (d.inner === "run") dockerfile(path.join(at, "Dockerfile")); return [...out];
  }
  const files = l.flatMap((t, i) => (/^(-f|--file)$/.test(t) && l[i + 1] ? [l[i + 1]] : /^--file=/.test(t) ? [t.slice(7)] : [])), first = files.length ? "" : near_compose(at), names = files.length ? files : first ? [first, first.replace(/\.ya?ml$/, ".override$&")] : [], more = l.flatMap((t, i) => (/^--env-file$/.test(l[i - 1] || "") ? [t] : /^--env-file=/.test(t) ? [t.slice(11)] : []));
  if (d.cmd) scripts(d.cmd.map((x) => x.t).join(" "), at, []); for (const n of new Set(names)) {
    const f = path.resolve(at, expand(n)), dir = path.dirname(f), t = F.text(f); if (!t) continue; const vars = new Map(), envs = more.length ? more.map((e) => path.resolve(at, expand(e))) : [path.join(dir, ".env")]; for (const e of envs) for (const m of (F.text(e) || "").matchAll(/^\s*(?:export\s+)?(\w+)\s*=\s*["']?([^"'\n#]*)/gm)) vars.set(m[1], [m[2].trim(), `${m[1]} from ${path.basename(e)}`]);
    const s = t.replace(/^\s*#.*$|\s#.*$/gm, "").replace(/^\s*(?:-\s*)?(?:subnet|gateway|ip_range|ipv4_address|dns|driver_opts)\s*:.*$/gm, ""), top = /^services\s*:[^\n]*\n([^]*?)(?=^\S|(?![^]))/m.exec(s)?.[1] || "", step = /^( +)\S/m.exec(top)?.[1]; if (step) for (const m of top.matchAll(new RegExp(`^${step}["']?([\\w.-]+)["']?\\s*:`, "gm"))) info.next.add(m[1].toLowerCase()); for (const m of s.matchAll(/^\s*(?:container_name|hostname)\s*:\s*["']?([\w.-]+)/gm)) info.next.add(m[1].toLowerCase());
    const whole = plain.put(s, vars); take(whole); for (const m of s.matchAll(/\$\{?(\w+)/g)) if (vars.has(m[1])) take(` ${vars.get(m[1])[0]} `, vars.get(m[1])[1]);
    for (const m of whole.matchAll(/^\s*(?:-\s*)?["']?([A-Za-z_]\w*)["']?\s*(?::[ \t]+|=)([^\n]*)$/gm)) pair(m[1], m[2].replace(/["']$/, "")); for (const m of whole.matchAll(/^\s*-\s*["']?([A-Z_][A-Z0-9_]*)["']?\s*$/gm)) pair(m[1], vars.get(m[1])?.[0]);
    for (const m of s.matchAll(/env_file\s*:\s*((?:[^\n]*)(?:\n\s*-\s*[^\n]+)*)/g)) for (const e of m[1].match(/[\w./-]*\w[\w./-]*/g) || []) { const g = path.resolve(dir, e), x = F.text(g); if (x) { take(x, `an address from ${path.basename(g)}`); pairs(x); } }
    // every path in it, however it is written: "- ./a:/b", ["./a:/b"], source: ./a, context: .
    const mounts = [...whole.matchAll(/(?<=^|[\s"'[,])((?:~|\.{1,2}|\/)[^\s"':,\]}]*):(\/[^\s"':,\]}]*)/gm)].map((m) => [path.resolve(dir, expand(m[1])), m[2]]), src = [...whole.matchAll(/(?:^|[\s{,-])["']?(?:source|src)["']?\s*:\s*["']?([^\s"'#,}]+)["']?(?:[\s,]+["']?(?:target|dst)["']?\s*:\s*["']?([^\s"'#,}]+))?/gm)].map((m) => [path.resolve(dir, expand(m[1])), m[2] || "/"]); mounts.push(...src); for (const [a] of mounts) given(a);
    scripts([...whole.matchAll(/^\s*(?:command|entrypoint)\s*:\s*([^\n]*(?:\n\s*-\s*[^\n]+)*|[|>][^]*?(?=\n\s*\w+\s*:))/gm)].map((m) => m[1]).join(" "), dir, mounts);
    const df = [...whole.matchAll(/(?:^|[\s{,])dockerfile\s*:\s*["']?([^\s"'#,}]+)/gm)].map((m) => m[1]); for (const m of whole.matchAll(/(?:^|[\s{,])(?:build|context)\s*:[ \t]*["']?([^\s"'#,{}]+)/gm)) for (const x of ["Dockerfile", ...df]) dockerfile(path.resolve(dir, m[1], x));
  } return [...out];
}
/** A compiler sends nothing, whatever stands in the source (7D2). Without the barrier in place only when the command does nothing else: what it built may run next. */
const onlyBuilds = (cmd) => { const l = [...starts(cmd, "/", {})]; return l.every((y) => !y.bad && !y.opaque && (!y.w.length || BUILDS.test(base(y.w[0].t)) || (base(y.w[0].t) === "go" && /^(build|vet)$/.test(y.w[1]?.t)) || /^(cd|mkdir|echo|ls|rm|true|test|\[)$/.test(base(y.w[0].t)))); };
/** Why this command works on another computer ("" when it doesn't, as far as one can read it and the scripts it starts). */
function remote(cmd, cwd = "/", { mocks = true, watched = false, boxes = true, alone = false } = {}) {
  if (String(cmd).length > 1 << 18) return "Kural can’t read what it runs: the command is too long."; if (/KURAL_(GRANT|GUARD|CMD|BARRIER\w*)\s?=|\$\{?KURAL_G|\b(unset|export|declare|typeset|env|environ|delete|pop)\b[^\n;|&]{0,200}KURAL(_(GRANT|GUARD|CMD|BARRIER)|_?[$*{"'])|(^|[;&|\n(])[ \t]{0,20}exec[ \t]{1,20}-[al]{0,9}c/.test(cmd)) return "It touches the guard that Kural keeps in front of programs like ssh."; const say = (p) => `It works on another computer (${p}).`, dev = (t) => { for (const m of String(t ?? "").matchAll(DEV)) if (where(m[1]) !== "here") return say("/dev/tcp"); return ""; };
  const word = (t) => { const hit = names(t).find((x) => FAR.test(base(x))); return hit ? say(base(hit)) : ""; }, it = starts(cmd, cwd, { files: true }), all = [], met = new Set(), more = []; let made = false;
  for (const y of it) {
    all.push(y); const after = made; made ||= !!y.built || MAKES.test(base(y.w?.[0]?.t || "")); const { w, at, sure, cmd: c, bad, text, unseen } = y, p = w[0] ? base(w[0].t) : ""; if (y.table) return "Kural can’t read what this gives to cron, which runs it later."; if (y.hidden) return "Kural can’t read what it runs: the command is hidden in other text."; if (boxes) for (const h of composed(it, y)) if (h) return BOX; const seen = watched && !y.away; if (y.built && (seen || onlyBuilds(cmd))) continue; if (y.code !== undefined) { if (seen && (y.tests || calm([y], NOBODY))) continue; const r = y.tests && fake(all, y) ? "" : read(y); if (r) return r; continue; }
    if (y.opaque || bad) {
      const r = dev(text) || (unseen && word(text)); if (r) return r; const m = WHOLE.exec(text) || (bad && LINE.exec(text)); if (m) return say(m[1]); const t = w[0]?.t; if (bad || !t) continue;
      if (/[*?[]/.test(t) && t.includes("/")) { try { const re = pattern(base(t.replace(/[$`]/g, "*"))), hit = !/^\*+$/.test(base(t)) && FARS.find((x) => re.test(x)); if (hit) return say(hit); } catch { /* no pattern */ } } if (FIXED.test(t)) return "Kural can’t read which program it runs."; if (w.slice(1).some((x) => ips(x.t).some((h) => where(h) === "near"))) return say("network");
    }
    if (c) {
      for (const r of c.redir) { if (/>/.test(r.op) && SERIAL.test(r.to.t)) return `It writes to a device (${r.to.t}).`; for (const t of r.to.raw ? it.fill(r.to, at).l : [r.to.t]) { const d = dev(t); if (d) return d; } }
      const n = c.w.findIndex((x) => !/^\w+\+?=/.test(x.t)), first = n < 0 ? "" : base(c.w[n].t), set = /^(env|export|declare|typeset|local|readonly|sudo)$/.test(first) ? c.w : n < 0 ? c.w : c.w.slice(0, n); for (const x of set) { if (/^PATH=/.test(x.t)) { if (rounds(it, x, at)) return ROUND; more.push(...adds(it, x, at)); } const m = /^(DOCKER_HOST|CONTAINER_HOST|PODMAN_HOST|DOCKER_CONTEXT)=(.+)/.exec(x.t); if (m && (m[1] === "DOCKER_CONTEXT" ? m[2] !== "default" : far(m[2]))) return say("docker"); }
    }
    if (!w.length) continue; if (c && !y.box && !w[0].raw && c.w.some((x) => ROOTS.test(base(x.t))) && !ROOTS.test(p) && compiled(w[0].t, at)) return `Kural can’t see where ${p} sends to: it runs as root.`; const l = w.slice(1), o = { fed: y.fed, box: y.box, boxes, unseen: unseen || /^[/~]|[\\/]s?bin[\\/]/.test(w[0].t) }; for (const k of known(it, y)) { const r = reaches(p, k, o); if (r) return r; } if (y.app && l.some((x) => shows(x.t))) return say(p); if ((alone || y.away) && !met.has(`${at}\0${w.map((x) => x.t).join(" ").slice(0, 2000)}`)) { met.add(`${at}\0${w.map((x) => x.t).join(" ").slice(0, 2000)}`); const x = blind(y, after, more); if (x) return `Kural can’t see where ${x} sends to.`; }
    if ((p === "env" && !l.some((x) => /^PATH=/.test(x.t)) && l.some((x, i) => /^(-|-i|--ignore-environment|-uPATH|--unset=PATH)$/.test(x.t) || (x.t === "-u" && l[i + 1]?.t === "PATH"))) || (p === "unset" && l.some((x) => x.t === "PATH")) || (sure && p === "command" && /^-p/.test(l[0]?.t))) return ROUND;
    if (sure && !TEXT.test(p)) for (const x of l) { const m = /\s/.test(x.t) && (HANDED.exec(x.t) || WHOLE.exec(x.t)); if (m) return say(m[1]); } if (/^(ln|cp|mv|install|hash)$/.test(p)) { const x = l.find((x) => /[\\/]s?bin[\\/][^\\/]+$/.test(x.t) && FAR.test(base(x.t))); if (x) return say(base(x.t)); }
  }
  // (at the end: the address may stand in another file of the program)
  for (const { files, r } of programs(it, all.filter((y) => !(y.built && ((watched && !y.away) || onlyBuilds(cmd)))))) { const seen = watched && !files[0].away; if (seen && calm(files, r)) continue; const mock = files[0].tests && files.some((y) => MOCK.test(y.code)), near = r.ran.find((x) => x.w.length && reaches(base(x.w[0].t), x.w, { boxes })), t = because(seen ? { ...r, hole: false, big: false } : r, files[0].found) || (near ? reaches(base(near.w[0].t), near.w, { boxes }) : "") || (mock ? files.map(read).find(Boolean) : ""); if (t && (mocks || !mock)) return t; }
  return "";
}

// A connector that moves something: by the words of its name or of the tool.
const MACHINE = new Set("robot robots robotics plc ros ros2 moveit controller opcua opc modbus profinet ethercat ethernetip canbus can mqtt scada hmi cnc cobot gripper servo motor motors actuator spindle welder weld welding torch conveyor drone rapid fanuc kuka abb yaskawa estun ur5 ur10 universalrobots staubli siemens s7 beckhoff twincat codesys gpio serial plcnext fieldbus machine teachpendant".split(" "));
const machine = (tool) => String(tool).replace(/([a-z\d])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z\d]+/).some((x) => MACHINE.has(x) || /robot|modbus|opcua|profinet|ethercat/.test(x));
module.exports = { BOXES, BOX, KNOWN, OWNS, owns, lasting, into, inside, boxNames, remote, reaches, hosts, machines, where, machine, known, FARS, GUARDED };
