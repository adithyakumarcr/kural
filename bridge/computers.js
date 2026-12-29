// Other computers over SSH (host/devices): the terminal on one of them, and the way to the list, which Kural's page shows. The sign in the
// status bar is only there while he has one. How many he has says <data>/devices.json, the host's own list, beside bridge.json: the
// protocol has no message for it. Nothing in here ever writes into such a terminal: what starts something there is his Enter.
const vscode = require("vscode"), fs = require("fs"), path = require("path"), { infoFile } = require("./link");

/** ssh in a small shell, which always ends well: when ssh ends with an error, the editor would show its whole command in a window. When there is no connection (255) one
 *  sentence stands below ssh's own reason, until he has read it. ssh gets the same words as without it, whatever is in them: as arguments of sh, and for cmd.exe in
 *  a variable that is only put in after the line was read ("/v:on"). */
const SH = `trap : INT QUIT; says=$1; shift; "$0" "$@"; r=$?; if [ $r = 255 ] || { [ $r = 127 ] && ! command -v "$0" >/dev/null 2>&1; }; then printf '\\r\\n%s\\r\\n' "$says"; read -r _; fi; exit 0`;
const quoted = (a) => (/^[^\s"]+$/.test(a) ? a : `"${a.replace(/(\\*)"/g, '$1$1\\"').replace(/(\\+)$/, "$1$1")}"`);      // as Windows programs read their line
function wrapped(name, file, args, env, { win = process.platform === "win32", comspec = process.env.ComSpec } = {}) {
  const says = `No connection to ${name.replace(/[\x00-\x1f\x7f]/g, "")}. Press Enter to close this terminal.`; if (!win) return { shellPath: "/bin/sh", shellArgs: ["-c", SH, file, says, ...args], ...(env ? { env } : {}) };
  return { shellPath: comspec || "cmd.exe", shellArgs: `/d /v:on /s /c "${/^[\w.:\\-]+$/.test(file) ? file : `"${file}"`} !KURAL_SSH! & if errorlevel 255 (echo. & echo !KURAL_SAYS! & pause >nul) & exit 0"`, env: { ...env, KURAL_SSH: args.map(quoted).join(" "), KURAL_SAYS: says.replace("Press Enter", "Press any key") } };
}

const remote = new WeakSet();      // the terminals on another computer: nothing of Kural's suggests anything there (terminal.js)
module.exports = (context, send) => {
  const file = path.join(path.dirname(infoFile(context.globalStorageUri.fsPath)), "devices.json"), item = vscode.window.createStatusBarItem("kural.computers", vscode.StatusBarAlignment.Left, 1000);
  item.name = "Kural: Remote PC"; item.text = "$(remote)"; item.tooltip = "Open a terminal on a remote PC"; item.command = "kuralBridge.computers"; item.accessibilityInformation = { label: "Open a terminal on a remote PC", role: "button" };
  const draw = () => { let n = 0; try { n = JSON.parse(fs.readFileSync(file, "utf8")).length; } catch { /* none yet */ } if (n) item.show(); else item.hide(); };
  fs.watchFile(file, { interval: 2000, persistent: false }, draw); draw();
  context.subscriptions.push(item, { dispose: () => fs.unwatchFile(file, draw) }, vscode.commands.registerCommand("kuralBridge.computers", () => { if (!send("do", { name: "devices" })) vscode.window.showInformationMessage("Kural is starting again. Try it in a moment."); }));
  return { messages: { shell({ name, file: shellPath, args, env, moves }) {
    const t = vscode.window.createTerminal({ name, ...wrapped(name, shellPath, args, env), isTransient: true, iconPath: new vscode.ThemeIcon("remote"),
      ...(moves ? { color: new vscode.ThemeColor("terminal.ansiYellow"), message: `\x1b[33m${name.replace(/[\x00-\x1f\x7f]/g, "")} can move something. Only your Enter starts something there.\x1b[0m` } : {}) }); remote.add(t); t.show();
  } } };
};
Object.assign(module.exports, { wrapped, remote });
