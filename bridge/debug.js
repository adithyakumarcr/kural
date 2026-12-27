// F5 without a launch.json: VS Code starts the program in the project's first folder. It starts in the folder of the
// project that holds the file, as it would if that folder were open alone.
const vscode = require("vscode"), path = require("path"), { under } = require("./paths");

/** Did he write launch configurations of his own? Then they say where to start. */
const written = () => [undefined, ...(vscode.workspace.workspaceFolders || []).map((f) => f.uri)].some((uri) => {
  const c = vscode.workspace.getConfiguration("launch", uri).inspect("configurations");
  return !!(c?.workspaceValue?.length || c?.workspaceFolderValue?.length);
});

const RUNS = { node: /\.[cm]?[jt]s$/i, "pwa-node": /\.[cm]?[jt]s$/i, python: /\.py$/i, debugpy: /\.py$/i };
const folderOf = (uri) => uri && vscode.workspace.getWorkspaceFolder(uri)?.uri.fsPath;

/** What the session that runs has done: wrote into the Debug Console, ran in a terminal, ended with an error. Heard from the
    debugger itself (Node's child sessions too). */
let did = {};
const tracker = { createDebugAdapterTracker: () => ({ onDidSendMessage(m) {
  if (m.type === "request" && m.command === "runInTerminal") did.terminal = true;
  else if (m.event === "output" && m.body?.category !== "telemetry") did.said = true;
  else if (m.event === "exited" && m.body?.exitCode) did.failed = true;
}, onError: () => { did.failed = true; } }) };

/** After a program: what it wrote, or its error, stays on the screen. Where it ran in the terminal, or wrote nothing, the
    panel shows the terminal again, or closes (VS Code leaves an empty Debug Console standing). */
let later;      // (once per program: Node ends a session and then its parent, and the second look would find nothing left)
function over() {
  clearTimeout(later);
  later = setTimeout(async () => {
    if (vscode.debug.activeDebugSession) return;      // another program is still being debugged
    const { said, terminal, failed } = did; did = {};
    if (!terminal && (said || failed)) {      // (VS Code opens the console only at the first session of a window)
      await vscode.commands.executeCommand("workbench.debug.action.focusRepl");
      return vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");
    }
    const t = vscode.window.activeTerminal; if (t) return t.show(true);
    // another view first: the panel would open on the Debug Console again
    await vscode.commands.executeCommand("workbench.actions.view.problems");
    await vscode.commands.executeCommand("workbench.action.closePanel");
    await vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");
  }, 500);
}

module.exports = (context) => context.subscriptions.push(vscode.debug.onDidTerminateDebugSession(over), ...(vscode.debug.registerDebugAdapterTrackerFactory ? [vscode.debug.registerDebugAdapterTrackerFactory("*", tracker)] : []), vscode.debug.registerDebugConfigurationProvider("*", {
  resolveDebugConfigurationWithSubstitutedVariables(folder, config) {
    if (config.request !== "launch" || written()) return config;
    // (VS Code may name it "first folder/../other folder/file")
    const program = typeof config.program === "string" && path.isAbsolute(config.program) ? path.resolve(config.program) : "";
    const open = vscode.window.activeTextEditor?.document.uri, home = folderOf(open);
    const from = program && folderOf(vscode.Uri.file(program));
    // the debugger may take the program from another folder's package.json: what starts is the file he has open. A program
    // outside the project (a test runner of an extension) is somebody's own choice
    if (home && from && from !== home && RUNS[config.type]?.test(open.fsPath)) {
      Object.assign(config, { program: open.fsPath, cwd: home });
      delete config.preLaunchTask;
      return config;
    }
    const at = from || home;
    if (at && at !== folder?.uri.fsPath && (!config.cwd || (folder && under(folder.uri.fsPath, config.cwd) === "")) /* (VS Code fills in ${workspaceFolder} with a large letter for the drive) */) config.cwd = at;
    return config;
  },
}));
