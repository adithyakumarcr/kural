// Ctrl+P finds the files beside the repositories too (README.md, docker-compose.yml, docs): the Explorer shows only the
// repositories, so VS Code's search knows nothing of them. The list goes to the workbench (scripts/app/package.py).
const vscode = require("vscode"), fs = require("fs"), path = require("path");

const MOST = 2000, SKIP = new Set(["node_modules", "dist", "build", "out", "target", "__pycache__"]);

/** The files under `top` that are in none of `repos`, the nearest first. */
async function beside(top, repos) {
  const out = [], dirs = [top], taken = new Set(repos.map((r) => path.resolve(r)));
  for (let i = 0; i < dirs.length && i < MOST && out.length < MOST; i++) {
    let all; try { all = await fs.promises.readdir(dirs[i], { withFileTypes: true }); } catch { continue; }
    for (const e of all) {
      const p = path.join(dirs[i], e.name);
      if (e.isFile() && out.length < MOST) out.push(p);
      // (a repository that isn't in the window yet is one too)
      else if (e.isDirectory() && !e.name.startsWith(".") && !SKIP.has(e.name) && !taken.has(p) && !fs.existsSync(path.join(p, ".git"))) dirs.push(p);
    }
  }
  return out;
}

/** The folder the project was made from, and what he took out of the project (app/host writes both into the workspace file). */
const setting = (k) => vscode.workspace.getConfiguration("kural").get(k);
const within = (dir, f) => { const r = path.relative(dir, f); return !!r && r !== ".." && !r.startsWith(".." + path.sep) && !path.isAbsolute(r); };
/** A file beside the repositories, by its whole path: the chat takes it like that. "" for any other. */
function besidePath(uri) {
  const top = setting("folder"), f = uri?.scheme === "file" ? uri.fsPath : "";
  return top && f && within(top, f) && !(setting("out") || []).some((d) => within(d, f)) ? f : "";
}

module.exports = (context) => {
  let at = 0;
  const look = async () => {
    const top = setting("folder");
    if (Date.now() - at < 5000) return;
    at = Date.now();
    const found = top ? await beside(top, [...(vscode.workspace.workspaceFolders || []).map((f) => f.uri.fsPath), ...(setting("out") || [])]) : [];
    try { await vscode.commands.executeCommand("_kural.beside", found.map((f) => vscode.Uri.file(f))); } catch { /* not Kural's program */ }
  };
  const anew = () => { at = 0; look(); };
  // a new file there shows with the next file he comes to; a repository taken out or added at once
  context.subscriptions.push(vscode.window.onDidChangeActiveTextEditor(look), vscode.window.onDidChangeWindowState(look), vscode.workspace.onDidChangeWorkspaceFolders(anew), vscode.workspace.onDidChangeConfiguration((e) => { if (e.affectsConfiguration("kural")) anew(); }));
  look();
};
module.exports.beside = beside;
module.exports.besidePath = besidePath;
