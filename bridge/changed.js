// Files he changes without saving them: made, deleted or renamed in the Explorer, or discarded in Source Control. The host
// hears of each as "saved", so that what he did never counts as a chat's.
const vscode = require("vscode");
const { pathOf } = require("./paths");

const MAX = 500, UNTRACKED = 7;

/** The files of a file or a folder, as URIs. */
async function filesIn(uri, out = []) {
  const stat = await vscode.workspace.fs.stat(uri).then((s) => s, () => null);
  if (!stat || out.length >= MAX) return out;
  if (!(stat.type & vscode.FileType.Directory)) { out.push(uri); return out; }
  for (const [name] of await vscode.workspace.fs.readDirectory(uri)) await filesIn(vscode.Uri.joinPath(uri, name), out);
  return out;
}

module.exports = async (context, send) => {
  const tell = (uri) => { const path = pathOf(uri); if (path) send("saved", { path }); };
  const inside = new Map();     // what a folder held before it went away or got another name
  const before = (uri) => { const p = filesIn(uri); inside.set(uri.toString(), p); return p; };
  const held = async (uri) => { const p = inside.get(uri.toString()); inside.delete(uri.toString()); return p ? p : [uri]; };
  const moved = (from, to, file) => vscode.Uri.joinPath(to, file.path.slice(from.path.length));
  context.subscriptions.push(
    vscode.workspace.onDidCreateFiles((e) => { for (const u of e.files) filesIn(u).then((l) => l.forEach(tell)); }),
    vscode.workspace.onWillDeleteFiles((e) => e.waitUntil(Promise.all(e.files.map(before)))),
    vscode.workspace.onDidDeleteFiles(async (e) => { for (const u of e.files) (await held(u)).forEach(tell); }),
    vscode.workspace.onWillRenameFiles((e) => e.waitUntil(Promise.all(e.files.map((f) => before(f.oldUri))))),
    vscode.workspace.onDidRenameFiles(async (e) => {
      for (const { oldUri, newUri } of e.files) for (const file of await held(oldUri)) { tell(file); tell(moved(oldUri, newUri, file)); }
    }),
  );

  // Discarding has no event of its own. It shows as a file that leaves Git's list of changes although no commit was made.
  const git = vscode.extensions.getExtension("vscode.git"); if (!git) return;
  const api = (await git.activate()).getAPI(1);
  const follow = (repo) => {
    let head, listed = new Map();
    const read = async () => {
      const s = repo.state, now = new Map(), was = listed, same = !!head && s.HEAD?.commit === head;
      for (const list of [s.mergeChanges, s.indexChanges, s.workingTreeChanges, s.untrackedChanges || []]) for (const c of list) now.set(c.uri.toString(), c);
      head = s.HEAD?.commit; listed = now;
      if (!same) return;
      for (const [k, c] of was) {
        if (now.has(k)) continue;
        // a new file also leaves the list when .gitignore starts to cover it: then nothing happened to it
        if (c.status === UNTRACKED && await vscode.workspace.fs.stat(c.uri).then(() => true, () => false)) continue;
        tell(c.uri);
      }
    };
    context.subscriptions.push(repo.state.onDidChange(() => read().catch(() => {}))); read().catch(() => {});
  };
  api.repositories.forEach(follow); context.subscriptions.push(api.onDidOpenRepository(follow));
};
