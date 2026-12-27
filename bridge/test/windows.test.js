// The bridge as it is on Windows: VS Code writes the drive small ("c:\"), Kural's host, Git and the AI large, or as Git's bash does ("/c/").
const real = require("fs"), { fs, path } = require("../../app/host/claude/test/windows"), test = require("node:test"), assert = require("node:assert/strict"), Module = require("module");
const file = (p) => { p = path.resolve(p).replace(/^[A-Z]:/, (d) => d.toLowerCase()); return { scheme: "file", fsPath: p, toString: () => `file:///${p.replaceAll("\\", "/")}` }; }, P = "C:\\Users\\Ö Ä\\Proj", did = [], said = [], settings = {}, on = {};
for (const f of ["README.md", "docs\\a.md", "api\\src\\a.js", "web\\b.js", "old\\c.js"]) { fs.mkdirSync(path.dirname(`${P}\\${f}`), { recursive: true }); fs.writeFileSync(`${P}\\${f}`, "x\n"); }
const editor = { document: { uri: file(`${P}\\web\\b.js`), lineCount: 1, lineAt: () => ({ text: "x" }) }, selection: { isEmpty: true, active: { line: 0 } } }, off = () => ({ dispose() {} }), folders = ["api", "web"].map((name) => ({ name, uri: file(`${P}\\${name}`) }));
const stub = {
  Uri: { file, joinPath: (u, ...l) => file(path.join(u.fsPath, ...l)) }, Range: class {}, EventEmitter: class { event = () => {}; fire() {} dispose() {} }, CancellationTokenSource: class {}, ThemeIcon: class {}, ThemeColor: class { constructor(id) { this.id = id; } }, FileDecoration: class {},
  window: { activeTextEditor: editor, onDidChangeActiveTextEditor: off, onDidChangeWindowState: off, showTextDocument: async (d) => did.push(d.uri.fsPath), registerFileDecorationProvider: (p) => { on.signs = p; return off(); } },
  commands: { registerCommand: (id, f) => { on[id] = f; return off(); }, executeCommand: async () => {} },
  debug: { onDidTerminateDebugSession: off, registerDebugConfigurationProvider: (_, p) => { on.debug = p; return off(); } },
  extensions: { getExtension: () => ({ activate: async () => ({ getAPI: () => ({ repositories: [{ state: { workingTreeChanges: [{ uri: file(`${P}\\api\\src\\a.js`), status: 5 }], onDidChange: off } }], onDidOpenRepository: off, onDidCloseRepository: off }) }) }) },
  workspace: { workspaceFolders: folders, onDidChangeWorkspaceFolders: off, onDidChangeConfiguration: off, findFiles: async () => [], openTextDocument: async (uri) => ({ ...editor.document, uri }), getConfiguration: () => ({ get: (k) => settings[k], inspect: () => ({}) }), getWorkspaceFolder: (u) => folders.find((f) => u.fsPath.startsWith(`${f.uri.fsPath}\\`)) },
};
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? stub : load.call(this, n, ...a); };
const ui = require("../ui"); ui.say = (t) => said.push(t); const context = { subscriptions: [], workspaceState: { get() {}, update() {} } };

test("Ctrl+P: the files of a folder without Git stand there once, the ones beside it too; the chat gets such a file as the host writes it", async () => {
  const { beside, besidePath } = require("../beside"); assert.deepEqual((await beside(P, [...folders.map((f) => f.uri.fsPath), "C:\\users\\ö ä\\proj\\old"])).sort(), [`${P}\\README.md`, `${P}\\docs\\a.md`]);
  Object.assign(settings, { folder: P, out: [`${P}\\old`] }); assert.equal(besidePath(file(`${P}\\docs\\a.md`)), `${P}\\docs\\a.md`); assert.equal(besidePath(file(`${P}\\old\\c.js`)), ""); assert.equal(besidePath(file("D:\\x.md")), "");
});
test("F5 starts in the folder of the file, not in the project's first one", () => {
  require("../debug")(context); const c = on.debug.resolveDebugConfigurationWithSubstitutedVariables(folders[0], { type: "php", request: "launch", program: `${P}\\web\\b.js`, cwd: `${P}\\api` }); assert.equal(c.cwd, folders[1].uri.fsPath);
  assert.equal(on.debug.resolveDebugConfigurationWithSubstitutedVariables(folders[0], { type: "php", request: "launch", program: `${P}\\web\\b.js`, cwd: `${P}\\api\\src` }).cwd, `${P}\\api\\src`, "his own choice"); assert.equal(require("../paths").under(process.cwd(), "."), null, "no whole path is nowhere");
});
test("a place in an answer of the search opens, however the AI wrote it", async () => {
  require("../find")(context, {}, () => {});
  for (const w of ["api/src/a.js L1", "api\\src\\a.js:1", "src\\a.js", `${P}\\api\\src\\a.js`, "c:/users/Ö ä/proj/API/src/a.js#L1", "/c/Users/Ö Ä/Proj/api/src/a.js", "file:///C:/Users/Ö Ä/Proj/api/src/a.js"]) { did.length = said.length = 0; await on["kuralBridge.find.did"]("open", w); assert.equal(did[0]?.toLowerCase(), `${P}\\api\\src\\a.js`.toLowerCase(), `${w}: ${said}`); }
  did.length = 0; for (const w of [`${P}\\old\\c.js`, "/c/Windows/x.js", "\\\\server\\share\\a.js"]) await on["kuralBridge.find.did"]("open", w); assert.deepEqual(did, []);
});
test("the sign of a folder has Git's colour, also when Git writes its folder in other letters", async () => {
  require("../access")(context, () => {}).messages.access({ folders: [{ dir: "C:\\users\\ö ä\\proj\\API", access: "edit", trusted: true }] }); await new Promise((r) => setTimeout(r, 20));
  assert.equal(on.signs.provideFileDecoration(file("C:\\users\\ö ä\\proj\\API")).color?.id, "gitDecoration.modifiedResourceForeground");
});
test("a file that is open by other letters is the open file: its text is saved before the AI writes, and voice doesn't delete it under him", async () => {
  const was = stub.workspace.textDocuments, doc = { uri: file(`${P}\\API\\src\\A.js`), isDirty: true }, other = { uri: { ...doc.uri, scheme: "git" }, isDirty: true }, { docOf } = require("../paths"); stub.workspace.textDocuments = [other, doc];
  try {
    assert.equal(docOf("api/src/a.js"), doc); assert.equal(docOf("api/src/b.js"), undefined); assert.equal(docOf("gone/a.js"), undefined);
    const t = (f) => real.readFileSync(`${__dirname}/../${f}`, "utf8"); assert.match(t("editor.js"), /const doc = docOf\(p\)/); assert.match(t("marks.js"), /doc = docOf\(path\)/); assert.match(t("voice.js"), /docOf\(p\)\?\.isDirty/);
  } finally { stub.workspace.textDocuments = was; }
});
