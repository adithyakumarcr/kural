// The sparkle in the message box of Source Control: Kural writes the commit message from what is staged, else from all
// changes (app/host/quick/commit.js). While it writes, VS Code itself makes the button Stop; Esc stops too. The message goes
// into the box as an edit, so Ctrl+Z brings back what he had written.
const vscode = require("vscode");
const ui = require("./ui");

module.exports = (context, ai) => {
  const said = new Map();      // repository -> the last suggestion, so that the next one is another
  let writing = null;
  const busy = (on) => vscode.commands.executeCommand("setContext", "kuralBridge.writingCommit", on);
  async function repositoryOf(uri) {
    const git = vscode.extensions.getExtension("vscode.git"); if (!git) return null;
    const all = (await git.activate()).getAPI(1).repositories;
    const of = uri?.fsPath && all.find((r) => r.rootUri.fsPath === uri.fsPath); if (of || all.length < 2) return of || all[0] || null;
    const n = await ui.menu("Commit message for", all.map((r) => ({ t: r.rootUri.fsPath.split(/[\\/]/).pop() })));
    return n === undefined ? undefined : all[n];
  }
  context.subscriptions.push(
    vscode.commands.registerCommand("kuralBridge.commitMessage", async (uri, _groups, token) => {
      writing?.cancel();
      const repo = await repositoryOf(uri); if (repo === undefined) return;
      if (!repo) return ui.say("No Git repository is open.");
      const stop = (writing = new vscode.CancellationTokenSource()), sub = token?.onCancellationRequested(() => stop.cancel()), root = repo.rootUri.fsPath;
      await busy(true);
      try {
        const r = await vscode.window.withProgress({ location: vscode.ProgressLocation.SourceControl }, () => ai.ask("ai.commit", { root, ...(said.has(root) && repo.inputBox.value === said.get(root) ? { not: said.get(root) } : {}) }, stop.token));
        if (!r || stop.token.isCancellationRequested) return;
        if (!r.ok) return void ui.say(r.t || "Nothing was written.");
        said.set(root, r.v.text); repo.inputBox.value = r.v.text;
      } finally { sub?.dispose(); if (writing === stop) { writing = null; await busy(false); } }
    }),
    vscode.commands.registerCommand("kuralBridge.commitStop", () => writing?.cancel()),
  );
};
