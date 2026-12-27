// "<repo id>/<path>" <-> the files of this workbench. The workspace's folders show the repositories' names; where a name
// is not the id (the folder was renamed), the workspace file says which id it is (setting kural.repos, the host writes it).
const vscode = require("vscode"), path = require("path");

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
    const sub = path.relative(f.uri.fsPath, uri.fsPath);
    if (sub && sub !== ".." && !sub.startsWith(".." + path.sep) && !path.isAbsolute(sub) && (!best || sub.length < best.sub.length)) best = { repo: idOf(f), sub };
  }
  return best ? `${best.repo}/${best.sub.split(path.sep).join("/")}` : "";
}
module.exports = { uriOf, pathOf, folders, folderOf };
