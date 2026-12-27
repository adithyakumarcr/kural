// What he changes without saving is told as "saved"; F5 without a launch.json starts in the folder of the file.
const test = require("node:test"), assert = require("node:assert"), Module = require("node:module"), path = require("node:path");

const on = {}, event = (name) => (f) => { on[name] = f; return { dispose() {} }; };
const own = (p) => p.replaceAll("/", path.sep), plain = (p) => p.replace(/^[A-Z]:/, "").replaceAll("\\", "/");      // a path as VS Code writes it on this system, and as it stands here
const uri = (p) => ((p = plain(p)), { path: p, fsPath: own(p), toString: () => p });
const tree = new Map();     // path -> "file" | [names]
const repo = { state: { HEAD: { commit: "a" }, mergeChanges: [], indexChanges: [], workingTreeChanges: [], untrackedChanges: [], onDidChange: event("git") } };
let launch = [], provider = null, active = null;
const vscode = {
  FileType: { File: 1, Directory: 2 },
  Uri: { joinPath: (u, p) => uri(path.posix.join(u.path, p)), file: uri },
  workspace: {
    workspaceFolders: [{ uri: uri("/w/one") }, { uri: uri("/w/two") }],
    getWorkspaceFolder: (u) => vscode.workspace.workspaceFolders.find((f) => u.path.startsWith(f.uri.path + "/")),
    getConfiguration: () => ({ inspect: () => ({ workspaceFolderValue: launch }) }),
    fs: {
      stat: async (u) => { const t = tree.get(u.path); if (!t) throw new Error("gone"); return { type: Array.isArray(t) ? 2 : 1 }; },
      readDirectory: async (u) => tree.get(u.path).map((n) => [n]),
    },
    onDidCreateFiles: event("created"), onWillDeleteFiles: event("willDelete"), onDidDeleteFiles: event("deleted"), onWillRenameFiles: event("willRename"), onDidRenameFiles: event("renamed"),
  },
  window: { get activeTextEditor() { return active && { document: { uri: uri(active) } }; } },
  debug: { onDidTerminateDebugSession: () => ({ dispose() {} }), registerDebugConfigurationProvider: (_, p) => { provider = p; return { dispose() {} }; } },
  extensions: { getExtension: () => ({ activate: async () => ({ getAPI: () => ({ repositories: [repo], onDidOpenRepository: event("repo") }) }) }) },
};
const load = Module._load;
Module._load = function (name, ...rest) {
  if (name === "vscode") return vscode;
  if (name === "./paths" && rest[0]?.filename.endsWith("changed.js")) return { pathOf: (u) => (u.path.startsWith("/w/") ? u.path.slice(3) : undefined) };
  return load.call(this, name, ...rest);
};
const told = [], settle = () => new Promise((r) => setTimeout(r, 20));
const take = async () => { await settle(); return told.splice(0).sort(); };
const wait = async (e) => { let p; e({ waitUntil: (x) => { p = x; } }); await p; };

test("made, deleted and renamed in the Explorer", async () => {
  await require("../changed")({ subscriptions: [] }, (name, a) => { assert.equal(name, "saved"); told.push(a.path); });
  tree.set("/w/one/new.js", "file"); on.created({ files: [uri("/w/one/new.js")] });
  assert.deepEqual(await take(), ["one/new.js"]);
  tree.set("/w/one/dir", ["a.js", "sub"]); tree.set("/w/one/dir/a.js", "file"); tree.set("/w/one/dir/sub", ["b.js"]); tree.set("/w/one/dir/sub/b.js", "file");
  await wait((e) => on.willDelete({ files: [uri("/w/one/dir")], ...e }));
  on.deleted({ files: [uri("/w/one/dir")] });
  assert.deepEqual(await take(), ["one/dir/a.js", "one/dir/sub/b.js"]);
  await wait((e) => on.willRename({ files: [{ oldUri: uri("/w/one/dir") }], ...e }));
  on.renamed({ files: [{ oldUri: uri("/w/one/dir"), newUri: uri("/w/two/moved") }] });
  assert.deepEqual(await take(), ["one/dir/a.js", "one/dir/sub/b.js", "two/moved/a.js", "two/moved/sub/b.js"]);
});

test("discarded in Source Control, and nothing for a commit or a new .gitignore", async () => {
  const change = (p, status = 5) => ({ uri: uri(p), status });
  repo.state.workingTreeChanges = [change("/w/one/a.js")]; repo.state.untrackedChanges = [change("/w/one/new.js", 7), change("/w/one/ignored.js", 7)];
  on.git(); await settle(); told.length = 0;
  tree.set("/w/one/ignored.js", "file"); tree.delete("/w/one/new.js");
  repo.state.workingTreeChanges = []; repo.state.untrackedChanges = []; on.git();
  assert.deepEqual(await take(), ["one/a.js", "one/new.js"]);
  repo.state.workingTreeChanges = [change("/w/one/a.js")]; on.git(); await settle();
  repo.state.HEAD = { commit: "b" }; repo.state.workingTreeChanges = []; on.git();
  assert.deepEqual(await take(), []);
});

/** The debugger's paths are the system's own; here they stand as everywhere in this file. */
const debug = (config) => { const all = (c, f) => ({ ...c, ...Object.fromEntries(["program", "cwd"].filter((k) => c[k]).map((k) => [k, f(c[k])])) }); return all(provider.resolveDebugConfigurationWithSubstitutedVariables(vscode.workspace.workspaceFolders[0], all(config, own)), plain); };
test("F5 without a launch.json starts in the folder of the file; a written one stays", () => {
  require("../debug")({ subscriptions: [] });
  const resolve = (config) => debug(config).cwd;
  assert.equal(resolve({ request: "launch", cwd: "/w/one", program: "/w/two/src/s.js" }), "/w/two");
  assert.equal(resolve({ request: "launch", cwd: "/w/one", program: "/w/one/../two/s.js" }), "/w/two");
  active = "/w/two/main.py";
  assert.equal(resolve({ request: "launch" }), "/w/two");
  assert.equal(resolve({ request: "launch", cwd: "/elsewhere" }), "/elsewhere");
  assert.equal(resolve({ request: "attach" }), undefined);
  launch = [{}];
  assert.equal(resolve({ request: "launch", program: "/w/two/s.js" }), undefined);
});

test("F5 starts the open file, not the program of another folder's package.json", () => {
  require("../debug")({ subscriptions: [] }); launch = [];
  const run = debug;
  active = "/w/two/serve.js";
  const c = run({ type: "pwa-node", request: "launch", program: "/w/one/src/server.js", cwd: "/w/one", preLaunchTask: "build" });
  assert.deepEqual([c.program, c.cwd, c.preLaunchTask], ["/w/two/serve.js", "/w/two", undefined]);
  // the package of the open file's own folder stays, and so does a runner outside the project or a file the debugger can't run
  assert.equal(run({ type: "pwa-node", request: "launch", program: "/w/two/main.js" }).program, "/w/two/main.js");
  assert.equal(run({ type: "debugpy", request: "launch", program: "/ext/runner.py", cwd: "/w/one" }).program, "/ext/runner.py");
  active = "/w/two/README.md";
  assert.equal(run({ type: "pwa-node", request: "launch", program: "/w/one/src/server.js", cwd: "/w/one" }).program, "/w/one/src/server.js");
});
