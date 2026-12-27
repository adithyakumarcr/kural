// What happens to the program itself, after the download was checked: small scripts that go on when Kural has ended (from 1.x:
// extension/lib/updates.js). Everything here is told its platform and folders, so that a test on Linux runs the Mac's part too.
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const { parseVersion } = require("./version-compare");

const re = (s) => String(s).replace(/[.[\]()*+?{}|^$\\]/g, "\\$&");      // for pgrep: the folder as it is written, also "Apps (new)"
const q = (s) => `'${String(s).replace(/'/g, "'\\''")}'`, qp = (s) => `'${String(s).replace(/'/g, "''")}'`;             // for sh, for PowerShell
const LOG = (file) => `log() { echo "$(date '+%Y-%m-%d %H:%M:%S') $*" >> ${q(file)}; }`;
const flat = (l) => l.filter(Boolean).join("\n") + "\n";

/** Where this Kural lives and whether it can replace itself. {installed, can, inside: its folder, start: its program, app?: the Mac's bundle, t: why not} */
function place({ platform = process.platform, arch = process.arch, execPath = process.execPath, here = __dirname, root = "/usr/share/kural/" }) {
  const no = (installed, t) => ({ installed, can: false, t });
  if (platform === "linux") {
    if (!fs.realpathSync(here).startsWith(root)) return no(false, "This Kural was not installed, so it can’t replace itself.");
    // it gets administrator rights: nobody but root may be able to change it
    const s = fs.statSync(path.join(here, "install-deb.sh")); if (arch !== "x64" || s.uid !== 0 || s.mode & 0o022) return no(true, "Kural can’t replace itself on this computer.");
    return { installed: true, can: true, inside: root, start: path.join(root, "kural") };
  }
  if (platform === "darwin") {
    const at = execPath.indexOf(".app/"), app = at > 0 ? execPath.slice(0, at + 4) : ""; if (!/\/[^/]+\.app$/.test(app) || app.split("/").length < 3) return no(false, "This Kural was not installed, so it can’t replace itself.");
    try { fs.accessSync(app, fs.constants.W_OK); fs.accessSync(path.dirname(app), fs.constants.W_OK); } catch { return no(true, /\/AppTranslocation\//.test(app) ? "Move Kural into Applications first, then it can replace itself." : `Kural may not change ${path.dirname(app)}, so it can’t replace itself.`); }
    return { installed: true, can: true, app, inside: `${app}/Contents/`, start: app };
  }
  if (platform === "win32" && /(^|\\)kural\.exe$/i.test(execPath)) return { installed: true, can: true, inside: execPath.replace(/[^\\]*$/, ""), start: execPath };
  return no(false, "This Kural was not installed, so it can’t replace itself.");
}

/** Another Kural that runs from the same place, with a data folder of its own: its files would be taken away under it. Linux only: elsewhere the scripts wait for all of them. */
function another(root, proc = "/proc", me = process.pid) {
  const exe = (p) => { try { return fs.readlinkSync(`${proc}/${p}/exe`); } catch { return ""; } }, up = (p) => { try { const t = fs.readFileSync(`${proc}/${p}/stat`, "utf8"); return t.slice(t.lastIndexOf(")") + 2).split(" ")[1]; } catch { return "0"; } };
  const ours = (p) => exe(p).startsWith(`${root}kural`); let top = String(me); for (let p = top, i = 0; +p > 1 && i < 50; p = up(p), i++) if (ours(p)) top = p;
  return fs.readdirSync(proc).filter((p) => /^\d+$/.test(p) && p !== top && ours(p)).find((p) => {
    let a = []; try { a = fs.readFileSync(`${proc}/${p}/cmdline`, "utf8").split("\0"); } catch { return false; }
    if (a.some((x) => x.startsWith("--type=")) || /\.[cm]?js$/.test(a[1] || "")) return false;      // a part of one, or a small program Kural started with its own Node
    for (let u = p, i = 0; +u > 1 && i < 50; u = up(u), i++) if (u === top) return false; return true;
  }) || "";
}

/** Ubuntu: asks for the password, waits until Kural has gone (install-deb.sh), starts it again. Its input is Kural's: "go" or nothing. */
const linux = ({ pkexec = "pkexec", helper, file, sha, dir, logFile, clear, start, args, version }) => flat(["#!/bin/sh", LOG(logFile), `D=${q(dir)}`,
  `${q(pkexec)} /bin/sh ${q(helper)} ${q(file)} ${sha} >"$D/out" 2>"$D/err"; code=$?`,
  `grep -q '^going$' "$D/out" || exit $code`,                                                             // Kural is still there and says why
  `if [ $code = 0 ]; then log "installed ${version}"; else log "failed: $(tail -n 1 "$D/err")"; fi`,
  ...clear.map((c) => `rm -f ${q(c)}`), `rm -rf "$D"`,
  `S=${q(start)}; [ -x "$S" ] || S="$S-2"`, `"$S" ${args.map(q).join(" ")} >/dev/null 2>&1 &`, `log "started"`]);

/** Mac: waits until Kural and all its helpers have gone (a helper that hangs is stopped, another Kural that is still open never: then nothing is installed), puts the checked new app in place of the old one (mac-swap.sh keeps the old one until then), starts it. */
function mac({ pid, inside, app, fresh, dir, logFile, clear, args, version, ticks = 66 }) {
  if (!parseVersion(version)) throw new Error("invalid version"); const all = re(inside);
  return flat(["#!/bin/sh", LOG(logFile), `log "waiting for Kural (process ${pid}) to end"`, `while kill -0 ${pid} 2>/dev/null; do sleep 0.3; done`,
    `i=0; while pgrep -f ${q(all)} >/dev/null 2>&1 && [ $i -lt ${ticks} ]; do sleep 0.3; i=$((i+1)); done`,
    `open=; if pgrep -f ${q(`${all}MacOS/`)} >/dev/null 2>&1; then open=1`,
    `elif pgrep -f ${q(all)} >/dev/null 2>&1; then log "stopping what still runs"; pkill -f ${q(all)}; sleep 2; pkill -9 -f ${q(all)}; sleep 1; fi`,
    ...clear.map((c) => `rm -f ${q(c)}`), fs.readFileSync(path.join(__dirname, "mac-swap.sh"), "utf8"), `kural_say() { log "$*"; }`,
    `if [ "$open" ]; then log "failed: another Kural is still open"`,
    `elif kural_swap ${q(fresh)} ${q(app)}; then log "installed ${version}"; else log "failed: the new version could not be put in place"; fi`,
    // -n: without it a Mac only shows the Kural that is open already
    `rm -rf ${q(dir)}`, `open -n ${q(app)}${args.length ? ` --args ${args.map(q).join(" ")}` : ""} && log "started" || log "failed: Kural could not be started"`]);
}

/** Windows, PowerShell. A Kural that still has a window is never stopped: then nothing is installed. With a byte order mark: without one Windows PowerShell 5.1 reads it in the old code page, and folders with other letters break. */
function windows({ pid, inside, file, dir, logFile, clear, start, args, version }) {
  const left = `Get-Process | Where-Object { $_.Path -and $_.Path.StartsWith(${qp(inside)}, [System.StringComparison]::OrdinalIgnoreCase) }`;
  return "\uFEFF" + [`function Log($m) { Add-Content -Encoding UTF8 -Path ${qp(logFile)} -Value ("{0} {1}" -f (Get-Date -Format "yyyy-MM-dd HH:mm:ss"), $m) }`,
    `Log "waiting for Kural (process ${pid}) to end"`, `Wait-Process -Id ${pid} -ErrorAction SilentlyContinue`,
    `$left = ${left}`, `if ($left) { $left | Wait-Process -Timeout 20 -ErrorAction SilentlyContinue }`,
    `$left = ${left}`, `$open = $left | Where-Object { $_.MainWindowHandle -ne 0 }`, `if ($left -and -not $open) { $left | Stop-Process -Force -ErrorAction SilentlyContinue; Start-Sleep -Seconds 1 }`,
    ...clear.map((c) => `Remove-Item -Force -ErrorAction SilentlyContinue -LiteralPath ${qp(c)}`),
    `if ($open) { Log "failed: another Kural is still open" } else { try { $p = Start-Process -Wait -PassThru -FilePath ${qp(file)} -ArgumentList '/S'; if ($p.ExitCode -eq 0) { Log "installed ${version}" } else { Log ("failed: the setup ended with " + $p.ExitCode) } } catch { Log ("failed: the setup could not be started: " + $_.Exception.Message) } }`,
    `Start-Process -FilePath ${qp(start)}${args.length ? ` -ArgumentList ${args.map((a) => qp(`"${a}"`)).join(", ")}` : ""}; Log "started"`,
    `Remove-Item -Recurse -Force -ErrorAction SilentlyContinue -LiteralPath ${qp(dir)}`, ""].join("\r\n");
}

/** The script as a file. On a Mac and Windows before Kural closes: when the disk is full, he hears it while Kural is still open. */
function write({ platform = process.platform, name, text, dir }) { const file = path.join(dir, `${name}.${platform === "win32" ? "ps1" : "sh"}`); fs.writeFileSync(file, text, { mode: 0o700 }); return file; }
/** Starts a script that outlives Kural. Without what the new Kural must not inherit from this one. */
function run({ platform = process.platform, env = process.env, name, text, dir, file = write({ platform, name, text, dir }), stdin = "ignore", start = spawn }) {
  const clean = Object.fromEntries(Object.entries(env).filter(([k]) => !/^(ELECTRON_|VSCODE_|KURAL_(DATA|EXT|EXTENSIONS_DIR|RG)$)/.test(k))), win = platform === "win32";
  // (a file, not `sh -c`: the app's folder stands in it, and `pgrep -f` would find the script itself)
  // Never in Kural's own folder: on Windows Kural runs in it, and a folder in which a program runs can't be renamed by the setup
  const o = { detached: true, stdio: [stdin, "ignore", "ignore"], env: clean, windowsHide: true, cwd: win ? path.dirname(dir) : "/" };
  // Windows: PowerShell runs nothing without a console, and a program that outlives its parent has none (nodejs/node#51018). `start` gives it one, small and then hidden.
  const p = win ? start(env.ComSpec || "cmd.exe", ["/d", "/s", "/c", `"start "" /min powershell.exe -NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "${file}""`], { ...o, windowsVerbatimArguments: true }) : start("/bin/sh", [file], o); p.on?.("error", () => {}); p.unref?.(); return p;
}
module.exports = { place, another, linux, mac, windows, write, run };
