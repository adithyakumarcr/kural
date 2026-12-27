// "Desktop": the screen of another computer, in the program for remote desktops that this computer has. Kural shows no screen itself and never
// sees a password for it. Which of the two ways is open there (RDP 3389, VNC 5900) is looked up only when he presses the button.
const net = require("net"), fs = require("fs"), os = require("os"), path = require("path"), { spawn } = require("child_process"), { okHost, okUser, own, allow } = require("./ssh");
const NO = { darwin: "This computer has no program for this kind of remote desktop. Install Windows App from the App Store.", win32: "Windows has no program for this kind of remote desktop. Install a VNC viewer." };
const NONE = NO[process.platform] || "This computer has no program for remote desktops. Install Remmina: sudo apt install remmina remmina-plugin-rdp remmina-plugin-vnc";
const at = (h) => (h.includes(":") ? `[${h}]` : h), url = (k) => (d, port) => `${k}://${k === "rdp" && d.user ? `${encodeURIComponent(d.user)}@` : ""}${at(d.host)}:${port}`, any = (d, port, k) => url(k)(d, port);
const FLAT = ["/var/lib/flatpak/exports/bin", path.join(os.homedir(), ".local/share/flatpak/exports/bin")], DIRS = () => [...(process.env.PATH || "").split(path.delimiter), "/usr/local/bin", "/usr/bin", "/snap/bin"].filter(Boolean);
/** In this order: those that ask for a password in a window of their own come first. */
const PROGRAMS = [
  { n: "remmina", k: ["rdp", "vnc"], a: (d, p, k) => ["-c", any(d, p, k)] }, { n: "gnome-connections", k: ["rdp", "vnc"], a: (d, p, k) => [`${k}://${at(d.host)}:${p}`] }, { n: "org.gnome.Connections", dirs: FLAT, k: ["rdp", "vnc"], a: (d, p, k) => [`${k}://${at(d.host)}:${p}`] },
  { n: "krdc", k: ["rdp", "vnc"], a: (d, p, k) => [any(d, p, k)] }, { n: "vncviewer", k: ["vnc"], a: (d, p) => [`${at(d.host)}::${p}`] }, ...["xfreerdp3", "xfreerdp"].map((n) => ({ n, k: ["rdp"], a: (d, p) => [`/v:${at(d.host)}:${p}`, ...(d.user ? [`/u:${d.user}`] : [])] })),
];
const there = (n, dirs = DIRS()) => dirs.map((d) => path.join(d, n)).find((f) => { try { fs.accessSync(f, fs.constants.X_OK); return fs.statSync(f).isFile(); } catch { return false; } });
const MAC = ["Windows App", "Microsoft Remote Desktop"], word = (t) => encodeURIComponent(t);
/** here: is this path there? */
const others = (platform = process.platform, here = fs.existsSync) => (platform === "darwin" ? [{ f: "/usr/bin/open", n: "Screen Sharing", k: ["vnc"], a: (d, p) => [`vnc://${at(d.host)}:${p}`] }, ...MAC.filter((n) => here(`/Applications/${n}.app`)).slice(0, 1).map((n) => ({ f: "/usr/bin/open", n, k: ["rdp"], a: (d, p) => [`rdp://full%20address=s:${at(d.host)}:${p}${d.user ? `&username=s:${word(d.user)}` : ""}`] }))] : platform === "win32" ? [{ f: path.join(process.env.SystemRoot || "C:\\Windows", "System32", "mstsc.exe"), n: "Remote Desktop", k: ["rdp"], a: (d, p) => [`/v:${at(d.host)}:${p}`] }] : []);
const programs = (dirs) => [...(dirs ? [] : others()), ...PROGRAMS.map((x) => ({ ...x, f: there(x.n, dirs || (x.dirs ? x.dirs : undefined)) }))].filter((x) => x.f);
const answers = (host, port, ms = 1500) => new Promise((ok) => { const s = net.connect({ host, port }), end = (v) => { clearTimeout(t); s.destroy(); ok(v); }, t = setTimeout(() => end(""), ms); s.on("connect", () => end("yes")); s.on("error", (e) => end(e.code)); });

/** dirs, ports: for tests. -> {program, kind} or {why, t} */
async function desktop(dev, { dirs, ports = { rdp: 3389, vnc: 5900 }, wait = 2500 } = {}) {
  if (!okHost(dev.host) || !okUser(dev.user)) return { why: "wrong", t: "The address or the user name has letters that can’t be used." };
  const l = programs(dirs); if (!l.length) return { why: "none", t: NONE }; const [rdp, vnc] = await Promise.all([answers(dev.host, ports.rdp), answers(dev.host, ports.vnc)]), kinds = [rdp === "yes" && "rdp", vnc === "yes" && "vnc"].filter(Boolean);
  if (!kinds.length && [rdp, vnc].every((x) => x === "EHOSTUNREACH")) return { why: "closed", t: `${dev.name} can’t be reached from here. Is it in the same network?${allow()}` };
  if (!kinds.length) return { why: "closed", t: `${dev.name} shows no desktop: nothing answers for RDP (port ${ports.rdp}) or VNC (port ${ports.vnc}). Turn on its screen sharing first.` };
  for (const kind of kinds) { const p = l.find((x) => x.k.includes(kind)); if (!p) continue;
    // Its own words go nowhere: they may hold a name or an address. A program that ends at once did not work.
    const bad = await new Promise((ok) => { let c; try { c = spawn(p.f, p.a(dev, ports[kind], kind), { stdio: "ignore", detached: true, env: own(), cwd: os.homedir() }); } catch (e) { return ok(e.message); } const t = setTimeout(() => ok(""), wait); c.on("error", (e) => { clearTimeout(t); ok(e.message); }); c.on("exit", (code) => { clearTimeout(t); ok(code ? `code ${code}` : ""); }); c.unref(); });
    if (bad) return { why: "program", t: `${p.n} could not open the desktop of ${dev.name}. Try it in ${p.n} itself.` }; return { program: p.n, kind }; }
  return { why: "none", t: NONE };
}
module.exports = { desktop, programs, others, NONE };
