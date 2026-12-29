// The first time a project's Code opens, the repositories stand folded, only the one with the open file unfolded.
const vscode = require("vscode");

module.exports = async function explorer(context, send) {
  folders(context, send);
  await foldOthers(context);
};
// "Add folder to project" and "Remove folder from project" in the Explorer: which folders a project has is Kural's to say, so the page asks for them
function folders(context, send) {
  context.subscriptions.push(vscode.commands.registerCommand("kuralBridge.addFolder", () => send("do", { name: "addFolder" })),
    vscode.commands.registerCommand("kuralBridge.removeFolder", async (uri) => {
      if (!uri?.scheme) uri = (await vscode.window.showWorkspaceFolderPick({ placeHolder: "Remove which folder from the project? Nothing on disk changes" }))?.uri;      // on the empty place under them the menu has it, too, and names none
      if (uri?.scheme === "file") send("do", { name: "removeFolder", dir: uri.fsPath });
    }));
}
async function foldOthers(context) {
  if (context.workspaceState.get("foldedOnce") || (vscode.workspace.workspaceFolders?.length || 0) < 2) return;
  await new Promise((r) => setTimeout(r, 1200));       // the Explorer is drawn a moment after the start
  await context.workspaceState.update("foldedOnce", true);
  await vscode.commands.executeCommand("workbench.files.action.collapseExplorerFolders");
  // with no file open they all stay folded; VS Code unfolds the one of a file he opens
  if (vscode.window.activeTextEditor?.document.uri.scheme !== "file") return;
  await vscode.commands.executeCommand("workbench.files.action.showActiveFileInExplorer");
  await vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");
};
