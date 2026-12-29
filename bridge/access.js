// What Kural may do in each folder of the project: a sign at the folder in the Explorer (where Git's dot stands, in Git's colour when
// something in it changed) and "Access" in its right-click menu. The host says what counts; a choice here goes back to it.
const vscode = require("vscode"), { under } = require("./paths");

const SIGN = { edit: ["edit", "Can edit"], context: ["eye", "Context only"], ask: ["question", "Ask first"] };
const UNTRACKED = [1, 7];      // vscode.git's Status: added to the index, untracked

module.exports = (context, send) => {
  let folders = new Map(), api = null;
  const changed = new vscode.EventEmitter(), again = () => changed.fire([...folders.keys()].map((d) => vscode.Uri.file(d)));
  /** Git's own colour for a folder with changes in it, or grey. */
  function colour(dir) {
    const in_ = (c) => !!under(dir, c.uri.fsPath), of = (k) => (api?.repositories || []).flatMap((r) => r.state[k] || []).filter(in_);
    if (of("mergeChanges").length) return "gitDecoration.conflictingResourceForeground";
    const all = [...of("indexChanges"), ...of("workingTreeChanges"), ...of("untrackedChanges")];
    return !all.length ? "descriptionForeground" : all.every((c) => UNTRACKED.includes(c.status)) ? "gitDecoration.untrackedResourceForeground" : "gitDecoration.modifiedResourceForeground";
  }
  context.subscriptions.push(changed, vscode.window.registerFileDecorationProvider({
    onDidChangeFileDecorations: changed.event,
    provideFileDecoration(uri) {
      const f = uri.scheme === "file" && folders.get(uri.fsPath); if (!f) return;
      const [icon, words] = SIGN[f.access], git = colour(uri.fsPath), grey = git === "descriptionForeground";
      const sign = new vscode.FileDecoration(new vscode.ThemeIcon(icon, new vscode.ThemeColor(git)), (f.trusted ? words : "Not trusted: Kural only reads it") + (grey ? "" : ", has changes"));      // (VS Code said only "Contains emphasized items" then: patches/kural/0128-tip)
      // VS Code keeps one style for each pair of decoration colour and icon and doesn't look at the icon's own colour: without this
      // every folder with the same sign would get the colour of the first. The name has Git's colour already
      if (!grey) sign.color = new vscode.ThemeColor(git);
      return sign;
    },
  }));
  // one command for each choice, and one with the tick for the choice that holds: a menu of an extension can't tick an item itself
  for (const access of Object.keys(SIGN)) for (const id of [`kuralBridge.access.${access}`, `kuralBridge.access.${access}.on`])
    context.subscriptions.push(vscode.commands.registerCommand(id, (uri) => uri && send("access", { dir: uri.fsPath, access })));
  (async () => {
    api = (await vscode.extensions.getExtension("vscode.git")?.activate())?.getAPI(1); if (!api) return;
    let soon = 0; const later = () => { clearTimeout(soon); soon = setTimeout(again, 100); };
    const watch = (r) => context.subscriptions.push(r.state.onDidChange(later));
    api.repositories.forEach(watch); context.subscriptions.push(api.onDidOpenRepository((r) => { watch(r); later(); }), api.onDidCloseRepository(later)); later();
  })().catch((e) => console.error(e));
  return {
    messages: {
      access({ folders: list }) {
        list = list.map((f) => ({ ...f, dir: vscode.Uri.file(f.dir).fsPath }));      // as VS Code writes it: on Windows with a small letter for the drive
        const was = [...folders.keys()]; folders = new Map(list.map((f) => [f.dir, f]));
        for (const access of Object.keys(SIGN)) vscode.commands.executeCommand("setContext", `kuralBridge.can.${access}`, list.filter((f) => f.access === access).map((f) => f.dir));
        changed.fire([...new Set([...was, ...folders.keys()])].map((d) => vscode.Uri.file(d)));
      },
    },
  };
};
