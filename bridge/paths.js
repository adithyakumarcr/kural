// "<repo id>/<path>" <-> the files of this workbench. The workspace's folders show the repositories' names; where a name
// is not the id (the folder was renamed), the workspace file says which id it is (setting kural.repos, the host writes it).
const vscode = require("vscode"), path = require("path");

/** The way from `dir` to `f`, "" for `dir` itself, null when it is outside. Two paths are only compared here: on Windows VS Code writes the
    drive small, Kural's host and Git large, and path.relative knows that both are the same. */
function under(dir, f) { if (!path.isAbsolute(f)) return null; const r = path.relative(dir, f); return r === ".." || r.startsWith(".." + path.sep) || path.isAbsolute(r) ? null : r; }
const folders = () => vscode.workspace.workspaceFolders || [];
const idOf = (f) => vscode.workspace.getConfiguration?.("kural").get("repos")?.[f.name] || f.name;
const folderOf = (id) => folders().find((f) => idOf(f) === id);
function uriOf(p) {
  const [repo, ...parts] = String(p).split("/");
  const f = folderOf(repo);
  return f && !parts.includes("..") ? vscode.Uri.joinPath(f.uri, ...parts) : null;
}
function pathOf(uri) {
  if (!uri || uri.scheme !== "file") return "";
  let best = null;
  for (const f of folders()) {
    const sub = under(f.uri.fsPath, uri.fsPath);
    if (sub && (!best || sub.length < best.sub.length)) best = { repo: idOf(f), sub };
  }
  return best ? `${best.repo}/${best.sub.split(path.sep).join("/")}` : "";
}
/** The open document of "<repo id>/<path>", also when it was opened by other letters than the disk's (Windows). */
function docOf(p) { const uri = uriOf(p); return (uri && vscode.workspace.textDocuments.find((d) => d.uri.scheme === "file" && under(uri.fsPath, d.uri.fsPath) === "")) || undefined; }
module.exports = { uriOf, pathOf, folders, folderOf, under, docOf };
