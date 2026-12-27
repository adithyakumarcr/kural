// The bridge's own parts against a stand-in vscode, and its link against the real host.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), Module = require("module");
const { createHost } = require("../../app/host/host");

class Range { constructor(a, b, c, d) { this.start = { line: a, character: b }; this.end = { line: c, character: d }; } }
const stub = { Range, DiagnosticSeverity: { Error: 0, Warning: 1 }, workspace: { workspaceFolders: [{ name: "r", uri: { fsPath: path.resolve("/w/r") } }] } };
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? stub : load.call(this, n, ...a); };
const { connect, infoFile, projectOf } = require("../link"), { pathOf } = require("../paths"), { chipFor, problemDraft } = require("../ask");

const doc = (lines) => ({ uri: { scheme: "file", fsPath: path.resolve("/w/r/src/a.py") }, lineCount: lines.length, getText: (r) => lines.slice(r.start.line, r.end.line + 1).join("\n") });
const until = async (f) => { for (const end = Date.now() + 8000; Date.now() < end; await new Promise((r) => setTimeout(r, 20))) if (f()) return; throw new Error("never: " + f); };

test("the themes are the ones Kural's colours make", async () => {
  const { theme } = await import("../../app/host/projects/look.mjs");
  for (const m of ["dark", "light"]) assert.deepEqual(JSON.parse(fs.readFileSync(path.join(__dirname, "..", "themes", `kural-${m}.json`))), theme(m), "run: node bridge/make-themes.mjs");
});

test("paths, chips and problems", () => {
  assert.equal(pathOf({ scheme: "file", fsPath: path.resolve("/w/r/src/a.py") }), "r/src/a.py"); assert.equal(pathOf({ scheme: "file", fsPath: path.resolve("/w/x") }), "");
  assert.equal(projectOf("/d/workspaces/p-abc/Weld cell.code-workspace"), "p-abc"); assert.equal(projectOf("/d/other/p-abc/x.code-workspace"), ""); assert.equal(projectOf("/d/workspaces/x/x.code-workspace"), ""); assert.equal(projectOf(undefined), "");
  const d = doc(["a", "b", "c"]), sel = new Range(0, 0, 2, 0); sel.isEmpty = false;
  assert.deepEqual(chipFor(d, sel), { k: "lines", t: "a.py L1-L2", data: { path: "r/src/a.py", from: 1, to: 2, text: "a\nb\nc" } });
  assert.equal(chipFor(d, { isEmpty: true }).k, "file");
  const p = problemDraft(d, [{ severity: 0, source: "py", message: "bad", range: new Range(1, 0, 1, 1) }]);
  assert.match(p.text, /Error in r\/src\/a.py, line 2 \(py\): bad\nFix this\./); assert.equal(p.chips[0].data.from, 1);
});

test("the link finds the host from the user data folder, hears the look, and comes back after a restart", async () => {
  const user = fs.mkdtempSync(path.join(os.tmpdir(), "kural-u-")), data = path.join(user, "kural"), storage = path.join(user, "User", "globalStorage", "kural.kural-bridge"), repo = fs.mkdtempSync(path.join(os.tmpdir(), "kural-r-"));
  let h = await createHost({ data, areas: ["projects"] }); const { id } = await h.handlers["project.add"]({ folders: [repo] });
  assert.equal(infoFile(storage), path.join(data, "bridge.json"));
  const got = []; let opened = 0;
  const link = connect({ globalStorage: storage, project: id, onMessage: (n, a) => got.push([n, a]), onOpen: () => opened++ });
  await until(() => got.some(([n]) => n === "look")); const look = got.find(([n]) => n === "look")[1];
  assert.equal(look.mode, "dark"); assert.deepEqual(look.colors.dark, {});
  got.length = 0; h.handlers["look.set"]({ set: { accent: "copper", mode: "light" } });
  await until(() => got.some(([n]) => n === "look")); assert.ok(got[0][1].colors.light["button.background"]); assert.equal(got[0][1].mode, "light");
  await h.close(); await until(() => !link.open);
  h = await createHost({ data, areas: ["projects"] }); await until(() => h.ctx.areas.projects.bridge.connected(id)); assert.ok(opened >= 2);
  link.dispose(); await h.close();
});
