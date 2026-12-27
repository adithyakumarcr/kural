// Other computers over SSH (host/devices): the terminal on one of them, and the way to the list, which Kural's page shows. The sign in the
// status bar is only there while he has one. How many he has says <data>/devices.json, the host's own list, beside bridge.json: the
// protocol has no message for it. Nothing in here ever writes into such a terminal: what starts something there is his Enter.
const vscode = require("vscode"), fs = require("fs"), path = require("path"), { infoFile } = require("./link");

module.exports = (context, send) => {
  const file = path.join(path.dirname(infoFile(context.globalStorageUri.fsPath)), "devices.json"), item = vscode.window.createStatusBarItem("kural.computers", vscode.StatusBarAlignment.Left, 1000);
  item.name = "Kural: Computers"; item.text = "$(remote)"; item.tooltip = "Open a terminal on a computer"; item.command = "kuralBridge.computers"; item.accessibilityInformation = { label: "Open a terminal on a computer", role: "button" };
  const draw = () => { let n = 0; try { n = JSON.parse(fs.readFileSync(file, "utf8")).length; } catch { /* none yet */ } if (n) item.show(); else item.hide(); };
  fs.watchFile(file, { interval: 2000, persistent: false }, draw); draw();
  context.subscriptions.push(item, { dispose: () => fs.unwatchFile(file, draw) }, vscode.commands.registerCommand("kuralBridge.computers", () => { if (!send("do", { name: "devices" })) vscode.window.showInformationMessage("Kural is starting again. Try it in a moment."); }));
  return { messages: { shell({ name, file: shellPath, args, env, moves }) {
    vscode.window.createTerminal({ name, shellPath, shellArgs: args, ...(env ? { env } : {}), isTransient: true, iconPath: new vscode.ThemeIcon("remote"),
      ...(moves ? { color: new vscode.ThemeColor("terminal.ansiYellow"), message: `\x1b[33m${name.replace(/[\x00-\x1f\x7f]/g, "")} can move something. Only your Enter starts something there.\x1b[0m` } : {}) }).show();
  } } };
};
