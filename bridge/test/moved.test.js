// "Find it..." for a folder that moved: the open tabs show the new place, in the same order, and nothing unsaved is touched.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), Module = require("module");
const uri = (f) => ({ scheme: "file", fsPath: f, toString: () => `file://${f}` }); let folders = [], groups = [], front = 1;
const vscode = {
  Uri: { file: uri }, workspace: { get workspaceFolders() { return folders.map((d) => ({ uri: uri(d), name: path.basename(d) })); }, getWorkspaceFolder: (u) => folders.find((d) => u.fsPath.startsWith(d + path.sep)) }, window: { visibleTextEditors: [], tabGroups: { get all() { return groups; }, close: async (t) => { for (const g of groups) g.tabs = g.tabs.filter((x) => x !== t); } } },
  commands: { executeCommand: async (c, u, ...a) => { const o = a.at(-1), g = groups.find((x) => x.viewColumn === o.viewColumn); let t = g.tabs.find((x) => x.input.uri?.fsPath === u.fsPath); if (!t) { t = tab(u.fsPath, { ...(c === "vscode.openWith" ? { viewType: a[0] } : {}) }); g.tabs.splice(g.tabs.findIndex((x) => x.isActive) + 1, 0, t); } for (const x of g.tabs) x.isActive = x === t; assert.equal(o.preserveFocus, true); } },
};
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? vscode : load.call(this, n, ...a); };
const tab = (f, input = {}, more = {}) => ({ input: { uri: uri(f), ...input }, isActive: false, isDirty: false, isPreview: false, ...more }), M = require("../moved");
const names = (g) => g.tabs.map((t) => `${t.input.uri ? t.input.uri.fsPath.slice(base.length + 1).split(path.sep).join("/") : "-"}${t.isActive ? "*" : ""}`); let base = "";
test.beforeEach(() => { base = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), "kural-moved-")); fs.mkdirSync(path.join(base, "new/src"), { recursive: true }); for (const f of ["a.py", "src/b.py", "c.png", "d.py"]) fs.writeFileSync(path.join(base, "new", f), "1"); }); test.afterEach(() => fs.rmSync(base, { recursive: true, force: true }));
const at = (f) => path.join(base, f), list = () => [{ from: at("old"), to: at("mid") }, { from: at("mid"), to: at("new") }];

test("the tabs of a folder that moved twice show the new place, in their order, the one in front stays in front", async () => {
  folders = [at("new")]; groups = [{ viewColumn: 1, tabs: [tab(at("old/a.py")), tab(at("other/x.py")), tab(at("old/src/b.py"), {}, { isActive: true }), tab(at("old/c.png"), { viewType: "imagePreview.previewEditor" })] }, { viewColumn: 2, tabs: [tab(at("other/y.py"), {}, { isActive: true })] }];
  const said = []; await M((n, a) => said.push([n, a.list.length])).messages.moved({ list: list() });
  assert.deepEqual(names(groups[0]), ["new/a.py", "other/x.py", "new/src/b.py*", "new/c.png"]); assert.equal(groups[0].tabs[3].input.viewType, "imagePreview.previewEditor"); assert.deepEqual(names(groups[1]), ["other/y.py*"]); assert.deepEqual(said, [["moved", 2]]);
});
test("unsaved text, a file that isn't in the new place and a comparison stay as they are", async () => {
  folders = [at("new")]; const cmp = { input: { original: uri(at("old/a.py")), modified: uri(at("old/a.py")) }, isActive: true }; groups = [{ viewColumn: 1, tabs: [tab(at("old/d.py"), {}, { isDirty: true }), tab(at("old/gone.py")), cmp] }];
  assert.equal(await M.follow(list()), true); assert.deepEqual(names(groups[0]), ["old/d.py", "old/gone.py", "-*"]);
});
test("until the project shows the new folder nothing is opened, and Kural isn't told that it is done", async () => { folders = [at("old")]; groups = [{ viewColumn: 1, tabs: [tab(at("old/a.py"), {}, { isActive: true })] }]; assert.equal(await M.follow(list(), 150), false); assert.deepEqual(names(groups[0]), ["old/a.py*"]); });
