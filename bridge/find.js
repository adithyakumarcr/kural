// Ask, beside VS Code's Search: the questions about the project live here (the view in the workbench only draws them:
// contrib/kural/browser/find.ts, "_kural.find.state"), the host asks Claude (app/host/quick/find.js).
const vscode = require("vscode"), fs = require("fs"), path = require("path");
const ui = require("./ui"), { under } = require("./paths");

const KEPT = 10;
/** "api/a.js L3-L9" (also "#L3", ":3") -> {file, from, to}. On Windows the AI may write api\a.js, /C:/… or /c/… (Git's bash): one way for all. */
function placeOf(text) {
  const m = String(text).trim().replace(/^file:\/\//, "").match(/^(.*?)(?:(?: L|#L|:L?)(\d+)(?:-L?(\d+))?)?$/);
  return { file: path.sep === "\\" ? m[1].replace(/^\/([a-z]):?(?=\/)/i, "$1:").replaceAll("\\", "/") : m[1], from: +m[2] || 0, to: +m[3] || +m[2] || 0 };
}

module.exports = (context, ai, send) => {
  const saved = context.workspaceState.get("find") || {};
  let thread = (saved.thread || []).filter((t) => t.a || t.error), recent = saved.recent || [], busy = null, stop = null;
  const show = () => vscode.commands.executeCommand("_kural.find.state", { thread, busy, recent: recent.map((r) => r[0].q) }).then(undefined, () => {});
  const keep = () => context.workspaceState.update("find", { thread, recent });
  const halt = () => { const s = stop; stop = null; busy = null; const last = thread.at(-1); if (s && last && !last.a) last.error = "Stopped."; s?.cancel(); };
  /** The talk on screen goes to the recent ones. */
  const away = () => { halt(); if (thread.length) recent = [thread, ...recent.filter((r) => r[0].q !== thread[0].q)].slice(0, KEPT); thread = []; };

  async function ask(words) {
    if (stop || !words.trim()) return;
    const talk = thread.filter((t) => t.a).slice(-4).map(({ q, a }) => ({ q, a })), turn = { q: words.trim(), a: "" }, mine = (stop = new vscode.CancellationTokenSource());
    thread.push(turn); busy = "Looking"; show();
    const r = await ai.ask("ai.find", { words: turn.q, talk }, mine.token, 150000, (m) => {
      if (stop !== mine) return;
      if (m.t !== undefined) turn.a = m.t;
      if (m.at) busy = m.at;
      show();
    });
    if (stop !== mine) return;
    stop = null; busy = null;
    if (r?.ok) turn.a = r.v.t; else turn.error = r?.t || "Stopped.";
    keep(); show();
  }
  async function open(text) {
    const { file, from, to } = placeOf(text), folders = (vscode.workspace.workspaceFolders || []).filter((f) => f.uri.scheme === "file");
    const within = (f) => folders.some((d) => under(d.uri.fsPath, f) !== null);
    const tries = path.isAbsolute(file) ? [file] : folders.flatMap((d) => [path.join(d.uri.fsPath, file), ...(file.startsWith(`${d.name}/`) ? [path.join(d.uri.fsPath, file.slice(d.name.length + 1))] : [])]);
    let at = tries.find((f) => within(f) && fs.existsSync(f) && fs.statSync(f).isFile());
    if (!at && !path.isAbsolute(file) && !file.includes("..")) at = (await vscode.workspace.findFiles(`**/${file.replace(/[*?[\]{}]/g, "?")}`, "**/node_modules/**", 1))[0]?.fsPath;
    if (!at) return ui.say(`${file} isn’t in this project.`);
    const doc = await vscode.workspace.openTextDocument(vscode.Uri.file(at)), line = (n) => Math.min(doc.lineCount - 1, Math.max(0, n - 1));
    const range = from ? new vscode.Range(line(from), 0, line(to), doc.lineAt(line(to)).text.length) : undefined;
    await vscode.window.showTextDocument(doc, { selection: range, preserveFocus: false });
  }
  const does = {
    hello: show,
    ask,
    stop: () => { halt(); keep(); show(); },
    new: () => { away(); keep(); show(); },
    recent: (i) => { const t = recent[+i]; if (!t) return; recent.splice(+i, 1); away(); thread = t; keep(); show(); },
    again: () => { const last = thread.at(-1); if (!last || stop) return; thread.pop(); return ask(last.q); },
    chat: (i) => { const t = thread[+i]; if (t?.a) send("draft", { text: `I asked about the code: ${t.q}\nThe quick answer was:\n\n${t.a.replace(/^/gm, "> ")}\n\n` }); },
    open,
  };
  context.subscriptions.push(vscode.commands.registerCommand("kuralBridge.find.did", (what, words) => (Object.hasOwn(does, what) ? does[what](String(words ?? "")) : undefined)), { dispose: halt });
  show();
};
module.exports.placeOf = placeOf;
