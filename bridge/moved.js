// "Find it...": a folder of the project is somewhere else now. The file tabs that still show the old place open the same files in the new one, where they
// stood. One with unsaved text stays: only there is his text. The host says it again at each start of this workbench until the answer came.
const vscode = require("vscode"), fs = require("fs"), path = require("path"), { under } = require("./paths");

/** The same file in the new place, or null: not in a folder that moved, or not there. list: [{from, to}], the oldest first. */
function place(file, list, there = fs.existsSync) { let f = file; for (const m of list) { const s = under(m.from, f); if (s !== null) f = path.join(m.to, s); } return f !== file && there(f) ? f : null; }
/** VS Code changes the folders of the project a moment after Kural did. A file outside of them would be asked about. */
async function shown(uris, ms) { for (const t = Date.now(); !uris.every((u) => vscode.workspace.getWorkspaceFolder(u)); await new Promise((r) => setTimeout(r, 100))) if (Date.now() - t > ms) return false; return true; }

async function follow(list, ms = 15000) {
  const to = (t) => { const u = t.input?.uri, f = !t.isDirty && u?.scheme === "file" && !t.input.original ? place(u.fsPath, list) : null; return f && vscode.Uri.file(f); };
  const groups = vscode.window.tabGroups.all.map((g) => ({ column: g.viewColumn, tabs: g.tabs.map((t) => ({ t, uri: to(t), front: t.isActive })) })).filter((g) => g.tabs.some((x) => x.uri)); if (!groups.length) return true;
  if (!(await shown(groups.flatMap((g) => g.tabs.flatMap((x) => x.uri || [])), ms))) return false;
  const show = (x, column) => {
    const o = { viewColumn: column, preserveFocus: true, preview: !!x.t.isPreview }, kind = x.t.input.viewType || x.t.input.notebookType, e = vscode.window.visibleTextEditors.find((v) => v.viewColumn === column && v.document.uri.toString() === x.t.input.uri.toString());
    return kind ? vscode.commands.executeCommand("vscode.openWith", x.uri, kind, o) : vscode.commands.executeCommand("vscode.open", x.uri, e ? { ...o, selection: e.selection } : o);
  };
  for (const g of groups) {
    // VS Code opens a file beside the one in front: so the old one comes there first. The one that was in front comes last
    for (const x of g.tabs) if (x.uri) { await show({ t: x.t, uri: x.t.input.uri }, g.column); await show(x, g.column); await vscode.window.tabGroups.close(x.t, true); }
    const f = g.tabs.find((x) => x.front); if (f && (f.uri || (f.t.input?.uri && !f.t.input.original))) await show({ t: f.t, uri: f.uri || f.t.input.uri }, g.column);
  }
  return true;
}
let last = Promise.resolve();
module.exports = (send, log = () => {}) => ({ messages: { moved: ({ list }) => (last = last.then(() => follow(list)).then((done) => done && send("moved", { list })).catch((e) => log(`moved: ${e.stack || e}`))) } });
Object.assign(module.exports, { place, follow });
