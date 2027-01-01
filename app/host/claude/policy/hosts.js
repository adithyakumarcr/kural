// Which programs reach another computer, and which address is another one. For far.js, code.js and the guard.
const FARS = "ssh slogin rsh rlogin scp sftp mosh ftp tftp lftp plink pscp psftp putty sshpass autossh sshfs ansible ansible-playbook ros2 rosrun roslaunch rostopic rosservice rosparam roscore mosquitto_pub mosquitto_rr mqtt cansend cangen canplayer mbpoll modpoll modbus minicom picocom cu snmpset tsh et dbclient".split(" "), FAR = new RegExp(`^(${FARS.join("|")})$`);
// These reach whatever they are given: the address decides.
const NET = /^(curl|curlie|wget|wget2|aria2c|http|https|httpie|xh|xhs|nc|ncat|netcat|socat|telnet|websocat|wscat|grpcurl|grpc_cli|openssl|iwr|irm|invoke-webrequest|invoke-restmethod)$/, RAW = /^(nc|ncat|netcat|socat|telnet)$/;
// Clients of a server: only its host counts, and without one it is this computer.
const DB = /^(psql|pg_dump|pg_dumpall|pg_restore|pgcli|mysql|mysqldump|mysqladmin|mariadb|mariadb-dump|redis-cli|valkey-cli|mongosh|mongo|mongodump|mongorestore|kcat|kafkacat)$/;
// Everything the guard stands in front of (../guard.js). git, gh, glab: for main.
const GUARDED = ["git", "gh", "glab", ...FARS, ..."rsync telnet nc ncat netcat socat screen websocat wscat grpcurl curl wget wget2 aria2c http https xh docker docker-compose podman podman-compose nerdctl kubectl oc psql pg_dump pg_restore mysql mysqldump mariadb redis-cli valkey-cli mongosh mongo kcat kafkacat rclone aws gcloud az fly flyctl".split(" ")];

// This computer under its other names (1 Jan 2027): the addresses of its own cards, the network that Docker or a virtual machine has inside it, and what its hosts
// file turns to itself. Nothing there is another computer. Read again every few seconds: a container's network comes and goes.
const os = require("os"), fs = require("fs"), INSIDE = /^(docker\d+|br-[\da-f]{12}|podman\d+|virbr\d+|lxdbr\d+|cni-podman\d+|minikube)$/, num = (a) => a.split(".").reduce((n, x) => n * 256 + +x, 0);
let mine = { at: 0, l: new Set(), nets: [], names: new Set() };
function own() {
  if (Date.now() - mine.at < 3000) return mine; const m = { at: Date.now(), l: new Set(), nets: [], other: [], names: new Set() }; let all = {}; const me = os.hostname().toLowerCase(); if (me) for (const n of [me, me.replace(/\..*$/, ""), `${me.replace(/\..*$/, "")}.local`]) m.names.add(n); try { all = os.networkInterfaces(); } catch { /* none */ }
  for (const [name, l] of Object.entries(all)) for (const x of l || []) { const a = String(x.address).split("%")[0].toLowerCase(); m.l.add(a); if (x.family === "IPv4" && a !== "127.0.0.1") { const k = num(x.netmask); if (INSIDE.test(name)) { if (+x.cidr?.split("/")[1] >= 12) m.nets.push([num(a), k]); } else m.other.push([num(a), k]); } }
  // (a container's network whose containers are stopped has no address here, but its way: so has one behind a VPN)
  try { for (const t of fs.readFileSync("/proc/net/route", "utf8").split("\n").slice(1)) { const w = t.split("\t"), h = (x) => parseInt(x.match(/../g).reverse().join(""), 16), k = w[7] && h(w[7]); if (k) (INSIDE.test(w[0]) && /^0+$/.test(w[2]) ? m.nets : m.other).push([h(w[1]), k]); } } catch { /* not Linux */ }
  try { for (const t of fs.readFileSync(process.platform === "win32" ? `${process.env.SystemRoot || "C:\\Windows"}\\System32\\drivers\\etc\\hosts` : "/etc/hosts", "utf8").slice(0, 1 << 18).split("\n")) { const w = t.replace(/#.*$/, "").trim().toLowerCase().split(/\s+/); for (const n of w.slice(1)) if (/^(127\.|::1$)/.test(w[0]) || m.l.has(w[0])) m.names.add(n); else m.names.delete(n); } } catch { /* none */ }
  return (mine = m);
}
const inside = (h) => { const m = own(); if (m.l.has(h) || m.names.has(h)) return true; if (!/^\d+(\.\d+){3}$/.test(h)) return false; const best = (l) => Math.max(-1, ...l.filter(([a, k]) => ((num(h) & k) >>> 0) === ((a & k) >>> 0)).map(([, k]) => k >>> 0)), a = best(m.nets); return a >= 0 && a > best(m.other); };
/** A host as a URL has it. box: seen from a container, where a bare name is the one next to it. -> "here" | "near" (private address, .local, a bare name) | "far" (a public name). */
function where(host, box) {
  let h = String(host || "").toLowerCase().replace(/\.$/, ""); try { h = new URL(`http://${h.includes(":") && !h.startsWith("[") ? `[${h}]` : h}/`).hostname; } catch { return "near"; }        // (also turns 0x0a000005 and 10.5 into an address)
  h = h.replace(/^\[|\]$/g, ""); if (inside(h)) return "here"; if (h === "localhost" || h.endsWith(".localhost") || h === "::1" || h === "::" || h === "0.0.0.0" || /^[\w-]+\.docker\.internal$/.test(h) || (box && /\.(svc|cluster\.local)$/.test(h)) || /^127\./.test(h) || (box && /^[a-z][\w-]*$/.test(h))) return "here"; const map = /^::ffff:([\da-f]+):([\da-f]+)$/.exec(h);
  if (map) { const n = (parseInt(map[1], 16) << 16 | parseInt(map[2], 16)) >>> 0; return where([n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255].join(".")); }
  // an IPv4 address inside an IPv6 one (NAT64, 6to4, the old way), and ranges that never are a website of the internet
  const in6 = /^(?:64:ff9b::|2002:|::)([\da-f]{1,4}):([\da-f]{1,4})(?:$|:)/.exec(h) || /^64:ff9b:1:/.exec(h); if (in6) { if (!in6[1]) return "near"; const a = parseInt(in6[1], 16), b = parseInt(in6[2], 16), w = where([a >> 8, a & 255, b >> 8, b & 255].join(".")); if (w !== "far") return w; }
  if (/^(0\.|192\.0\.0\.|198\.1[89]\.|2(2[4-9]|[345]\d)\.)/.test(h) || /^ff[\da-f]{2}:|^fec\d:/.test(h)) return "near";
  if (/^(10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(h) || /^f[cd][\da-f]{2}:|^fe[89ab][\da-f]:/.test(h)) return "near"; if (h.includes(":")) return "far";
  return !h.includes(".") || /\.(local|localdomain|lan|home|internal|intranet|corp|private|box|arpa|test|invalid)$/.test(h) ? "near" : "far";
}
/** Hosts in a text: from addresses with "://", private addresses anywhere. (Every pattern here has an end: 64 KB of letters once stood the whole host still.) */
const urls = (t) => [...String(t).matchAll(/(?<![a-z\d+.-])[a-z][a-z\d+.-]{0,20}:\/\/(?:[^/?#\s'"@]{0,300}@)?(\[[^\]]{0,60}\]|[^/?#\s'":,)]{0,300})/gi)].map((m) => m[1]);
const ips = (t) => [...String(t).matchAll(/(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?![\d.])/g)].map((m) => m[0]);
const DEV = /\/dev\/(?:tcp|udp)\/([^/\s'"]{1,300})/g, SERIAL = new RegExp(/^\/dev\/(?:tty(?:\.|(?:USB|ACM|S|AMA|THS|O|mxc)[\d*?[])|cu\.|rfcomm|can|serial[\d/]|bus\/usb)|^(?:[\\/]{2}[.?][\\/])?COM\d{1,3}:?$/, process.platform === "win32" ? "i" : "");        // (a Mac: tty.usbmodem1, Windows: COM3)
const OPEN = (h) => /[$`]/.test(h);        // the shell puts something else there
module.exports = { FARS, FAR, NET, RAW, DB, GUARDED, where, urls, ips, DEV, SERIAL, OPEN };
