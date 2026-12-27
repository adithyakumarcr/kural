// From the editor to the chat: "Add to chat", "Fix with Kural" at a problem, "Review Kural's changes". All of it only
// fills the box of the project's chat; he sends it himself.
const vscode = require("vscode");
const ui = require("./ui"), { pathOf } = require("./paths"), { besidePath } = require("./beside");

const MAX = 8000, AROUND = 3;
const name = (p) => p.slice(p.lastIndexOf("/") + 1);

function chipFor(document, selection) {
  const path = pathOf(document.uri) || besidePath(document.uri); if (!path) return null;
  if (!selection || selection.isEmpty) return { k: "file", t: name(path), data: { path } };
  const from = selection.start.line + 1, to = (selection.end.character === 0 && selection.end.line > selection.start.line ? selection.end.line - 1 : selection.end.line) + 1;
  return { k: "lines", t: from === to ? `${name(path)} L${from}` : `${name(path)} L${from}-L${to}`, data: { path, from, to, text: document.getText(selection).slice(0, MAX) } };
}
/** A problem as words for the box, and the lines around it as chips (the host leaves out the text of a secret file). */
function problemDraft(document, diagnostics) {
  const path = pathOf(document.uri); if (!path || !diagnostics.length) return null;
  const list = [...diagnostics].sort((a, b) => a.range.start.line - b.range.start.line).slice(0, 25);
  const words = list.map((d) => `${d.severity === 0 ? "Error" : "Warning"} in ${path}, line ${d.range.start.line + 1}${d.source ? ` (${d.source})` : ""}: ${d.message}`);
  const chips = list.map((d) => {
    const from = Math.max(0, d.range.start.line - AROUND), to = Math.min(document.lineCount - 1, d.range.end.line + AROUND);
    return { k: "lines", t: from === to ? `${name(path)} L${from + 1}` : `${name(path)} L${from + 1}-L${to + 1}`, data: { path, from: from + 1, to: to + 1, text: document.getText(new vscode.Range(from, 0, to, 1e9)).slice(0, MAX) } };
  });
  return { text: `${words.join("\n")}\nFix ${list.length > 1 ? "these" : "this"}.`, chips: chips.filter((c, i) => chips.findIndex((x) => x.t === c.t) === i) };
}

/** A command that failed in a terminal, as words for the box: the command and the last lines it printed. */
const commandDraft = (command, lines) => {
  const out = (lines || []).join("\n").replace(/\x1b\[[0-9;?]*[A-Za-z]/g, "").trim().slice(-MAX);
  return { text: `This command failed in my terminal: ${command}${out ? `\n\n${out}\n` : ""}\nFix this.` };
};

module.exports = (context, send) => {
  const gone = () => vscode.window.showInformationMessage("Kural isn't connected.");
  let failed = null;      // the last command that failed in a terminal, with what it printed
  const tell = (what, a) => { if (!send(what, a)) gone(); };
  context.subscriptions.push(
    vscode.commands.registerCommand("kuralBridge.addToChat", async (uri, many) => {
      // Ctrl+L in the Explorer: VS Code gives a key no file, so it is asked for (scripts/app/package.py)
      if (uri === "explorer") { many = ((await vscode.commands.executeCommand("_kural.selected")) || []).map((u) => vscode.Uri.parse(u)); uri = many[0]; if (!uri) return; }
      // from the Explorer: the files chosen there; from the editor: what is selected, or the file
      const uris = Array.isArray(many) ? many : uri ? [uri] : [], e = vscode.window.activeTextEditor;
      if (uris.length > 1 || (uris.length && uris[0].toString() !== e?.document.uri.toString())) { const chips = uris.map((u) => { const p = pathOf(u) || besidePath(u); return p && { k: "file", t: name(p), data: { path: p } }; }).filter(Boolean); return chips.length ? tell("draft", { chips }) : undefined; }
      // with nothing marked Ctrl+L is only the way to the box: the open file stands there by itself (the thin chip)
      if (!uris.length && (!e || e.selection.isEmpty)) return tell("focusChat", {});
      const chip = e && chipFor(e.document, e.selection);
      if (chip) tell("draft", { chips: [chip] }); else ui.say("Open a file of the project first.");
    }),
    vscode.commands.registerCommand("kuralBridge.fix", (document, diagnostics) => { const d = problemDraft(document, diagnostics); if (d) tell("draft", d); }),
    vscode.commands.registerCommand("kuralBridge.review", () => { const path = pathOf(vscode.window.activeTextEditor?.document.uri); tell("review", path ? { path } : {}); }),
    vscode.commands.registerCommand("kuralBridge.fixCommand", () => { if (failed) tell("draft", commandDraft(...failed)); }),
    // the bulb at any failed command in a terminal
    vscode.window.registerTerminalQuickFixProvider?.("kuralBridge.fixCommand", {
      // VS Code runs the command of a terminal fix without its arguments: the failed command is kept here
      provideTerminalQuickFixes: (m) => { failed = [m.commandLine, m.outputMatch?.outputLines || []]; return { command: "kuralBridge.fixCommand", title: "Fix with Kural" }; },
    }) || { dispose() {} },
    vscode.languages.registerCodeActionsProvider([{ scheme: "file" }], {
      provideCodeActions(document, range, ctx) {
        const list = ctx.diagnostics.filter((d) => d.severity <= vscode.DiagnosticSeverity.Warning); if (!list.length || !pathOf(document.uri)) return [];
        return list.slice(0, 3).map((d) => {
          const a = new vscode.CodeAction(list.length > 1 ? `Fix with Kural: ${d.message.slice(0, 60)}` : "Fix with Kural", vscode.CodeActionKind.QuickFix);
          a.command = { command: "kuralBridge.fix", title: a.title, arguments: [document, [d]] };
          return a;
        });
      },
    }, { providedCodeActionKinds: [vscode.CodeActionKind.QuickFix] }),
  );
};
module.exports.chipFor = chipFor; module.exports.problemDraft = problemDraft; module.exports.commandDraft = commandDraft;
