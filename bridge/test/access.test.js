// The sign at a folder of the project in the Explorer, and what "Access" sends.
const test = require("node:test"), assert = require("node:assert/strict"), Module = require("module");

const commands = new Map(), context = {}, sent = []; let provider, fired = [], repo;
const at = (p) => p.replaceAll("/", require("path").sep);      // as VS Code writes a path on this system
class FileDecoration { constructor(badge, tooltip) { this.badge = badge; this.tooltip = tooltip; } }
const vscode = {
  Uri: { file: (p) => ({ scheme: "file", fsPath: at(p) }) },
  EventEmitter: class { constructor() { this.event = () => {}; } fire(x) { fired.push(...x.map((u) => u.fsPath)); } dispose() {} },
  ThemeIcon: class { constructor(id, color) { this.id = id; this.color = color; } }, ThemeColor: class { constructor(id) { this.id = id; } }, FileDecoration,
  window: { registerFileDecorationProvider: (p) => { provider = p; return { dispose() {} }; } },
  commands: { registerCommand: (id, f) => commands.set(id, f), executeCommand: (_, k, v) => { context[k] = v; } },
  extensions: { getExtension: () => ({ activate: async () => ({ getAPI: () => ({ repositories: [repo], onDidOpenRepository: () => {}, onDidCloseRepository: () => {} }) }) }) },
};
const load = Module._load; Module._load = (name, ...rest) => (name === "vscode" ? vscode : load(name, ...rest));
repo = { state: { mergeChanges: [], indexChanges: [], workingTreeChanges: [{ uri: { fsPath: at("/p/api/a.js") }, status: 5 }], untrackedChanges: [{ uri: { fsPath: at("/p/web/new.js") }, status: 7 }], onDidChange: () => ({ dispose() {} }) } };

test("a sign for each folder, in Git's colour; the menu's choice goes to the host", async () => {
  const access = require("../access")({ subscriptions: [] }, (name, args) => sent.push([name, args]));
  access.messages.access({ folders: [{ dir: "/p/api", access: "edit", trusted: true }, { dir: "/p/web", access: "context", trusted: false }, { dir: "/p/doc", access: "ask", trusted: true }] });
  await new Promise((r) => setTimeout(r, 20));
  const of = (p) => provider.provideFileDecoration(vscode.Uri.file(p));
  assert.deepEqual([of("/p/api").badge.id, of("/p/api").tooltip, of("/p/api").color.id], ["edit", "Can edit, has changes", "gitDecoration.modifiedResourceForeground"]);
  assert.deepEqual([of("/p/web").badge.id, of("/p/web").tooltip, of("/p/web").color.id], ["eye", "Not trusted: Kural only reads it, has changes", "gitDecoration.untrackedResourceForeground"]);
  assert.deepEqual([of("/p/doc").badge.id, of("/p/doc").badge.color.id, of("/p/doc").color], ["question", "descriptionForeground", undefined]);
  assert.equal(of("/p/api/a.js"), undefined);
  assert.deepEqual(context["kuralBridge.can.context"], [at("/p/web")]);
  commands.get("kuralBridge.access.ask.on")(vscode.Uri.file("/p/api")); assert.deepEqual(sent, [["access", { dir: at("/p/api"), access: "ask" }]]);
  fired = []; access.messages.access({ folders: [] }); assert.deepEqual(fired.sort(), ["/p/api", "/p/doc", "/p/web"].map(at)); assert.equal(of("/p/api"), undefined);
});

test("on Windows VS Code writes the drive small, the host large: the signs, the ticks and the choice are there all the same", () => {
  const was = vscode.Uri.file; vscode.Uri.file = (p) => ({ scheme: "file", fsPath: p.replace(/^[A-Z]:/, (d) => d.toLowerCase()) });
  try {
    const access = require("../access")({ subscriptions: [] }, () => {}); access.messages.access({ folders: [{ dir: "C:\\work\\api", access: "context", trusted: true }] });
    assert.equal(provider.provideFileDecoration({ scheme: "file", fsPath: "c:\\work\\api" })?.tooltip, "Context only"); assert.deepEqual(context["kuralBridge.can.context"], ["c:\\work\\api"]);
  } finally { vscode.Uri.file = was; }
  const { samePlace } = require("../../app/host/projects/paths"), { win32, posix } = require("path"); assert.ok(samePlace("C:\\work\\api", "c:\\work\\api", win32)); assert.ok(!samePlace("C:\\work\\api", "c:\\work\\api2", win32)); assert.ok(!samePlace("/p/Api", "/p/api", posix)); assert.ok(!samePlace("/p/api", undefined, posix));
});

test("Remove folder from project: its place goes to the host, only for a folder of the project", async () => {
  vscode.workspace = { workspaceFolders: [] }; sent.length = 0; await require("../explorer")({ subscriptions: [], workspaceState: { get: () => true } }, (name, args) => sent.push([name, args]));
  commands.get("kuralBridge.removeFolder")(vscode.Uri.file("/p/api")); assert.deepEqual(sent, [["do", { name: "removeFolder", dir: at("/p/api") }]]);
  vscode.window = { ...vscode.window, showWorkspaceFolderPick: async () => ({ uri: vscode.Uri.file("/p/web") }) }; await commands.get("kuralBridge.removeFolder")({}); assert.deepEqual(sent[1], ["do", { name: "removeFolder", dir: at("/p/web") }], "on the empty place it asks which");
  const m = require("../package.json").contributes.menus, i = m["explorer/context"].find((x) => x.command === "kuralBridge.removeFolder"); assert.match(i.when, /explorerResourceIsRoot/); assert.equal(m.commandPalette.find((x) => x.command === "kuralBridge.removeFolder").when, "false");
});
