// Kural's one way to put text into an open editor: nothing he typed is lost, what another program wrote is never written over.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), Module = require("module");

const events = {}, on = (n) => (f) => ((events[n] = f), { dispose() {} });
const subs = [], shown = [], warned = [], tabs = [], front = [], renewed = [], known = new Map();      // known: what VS Code has of each file (scripts/app/package.py)
let docs = [], lists = 0;
const byUri = (u) => docs.find((d) => d.uri === u);
/** VS Code's own check before it writes: a newer file of another size (or one marked as unknown) is compared, and refused when it differs. */
function refuses(d) {
  const k = known.get(d.uri.fsPath), s = fs.statSync(d.uri.fsPath, { throwIfNoEntry: false });
  if (!k || !s || !(k.mtime < s.mtimeMs) || (!k.poisoned && k.size === s.size)) return false;
  return fs.readFileSync(d.uri.fsPath, "utf8") !== d.text;
}
function apply(d, list) {      // ranges are offsets here
  for (const e of [...list].sort((a, b) => b.range.from - a.range.from)) d.text = d.text.slice(0, e.range.from) + e.text + d.text.slice(e.range.to);
  d.edits.push(...list); d.isDirty = true; d.version++;
}
const stub = {
  workspace: {
    get textDocuments() { return docs; }, onDidOpenTextDocument: on("open"), onDidSaveTextDocument: on("save"), onDidChangeTextDocument: on("change"), onDidCloseTextDocument: on("close"),
    onWillSaveTextDocument: on("will"), encode: async (t) => Buffer.from(t), decode: async (b) => b.toString(),
    applyEdit: async (w) => { for (const [u, list] of w.map) apply(byUri(u), list); return true; },
    fs: {
      readFile: async (u) => { try { return fs.readFileSync(u.fsPath); } catch { throw Object.assign(new Error("gone"), { code: "FileNotFound" }); } },
      stat: async (u) => { const s = fs.statSync(u.fsPath); return { mtime: s.mtimeMs, size: s.size }; },
    },
  },
  window: { activeTextEditor: undefined, onDidChangeActiveTextEditor: on("active"), showTextDocument: async (u) => { front.push(u); }, tabGroups: { get all() { return [{ tabs, viewColumn: 1 }]; }, close: async (l) => { for (const t of l) tabs.splice(tabs.indexOf(t), 1); } }, showWarningMessage: async (m) => { warned.push(m); } },
  Range: class { constructor(from, to) { this.from = from; this.to = to; } }, TextEdit: { replace: (range, text) => ({ range, text }) },
  WorkspaceEdit: class { map = new Map(); replace(u, range, text) { (this.map.get(u) || this.map.set(u, []).get(u)).push({ range, text }); } },
  commands: {
    registerCommand: (n, f) => ((events[n] = f), { dispose() {} }),
    executeCommand: async (name, ...a) => {
      if (name === "_kural.disk") { known.set(a[0].fsPath, a[1] ? { ...a[1] } : { mtime: 0, poisoned: true }); return true; }
      if (name === "notifications.showList") lists++;
      if (name === "vscode.diff") { shown.push(a); if (!tabs.some((t) => t.input.original === a[0])) tabs.push({ label: a[2], isActive: true, group: { isActive: true }, input: { original: a[0], modified: a[1] } }); }
      assert.notEqual(name, "workbench.action.files.revert", "Kural never reverts an editor");
    },
  },
};
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? stub : load.call(this, n, ...a); };
const save = require("../save");

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kural-save-")), START = "DEFAULT_S = 0.5\nb = 1\nc = 2\nd = 3\ne = 4\n";
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function file(name) {
  const f = path.join(dir, name); fs.writeFileSync(f, START);
  const s = fs.statSync(f); known.set(f, { mtime: s.mtimeMs, size: s.size });
  return { uri: { scheme: "file", fsPath: f, toString: () => f }, text: START, isDirty: false, version: 1, eol: 1, edits: [], getText() { return this.text; }, positionAt: (n) => n,
    async save() { if (refuses(this)) return false; fs.writeFileSync(f, this.text); this.isDirty = false; const s = fs.statSync(f); known.set(f, { mtime: s.mtimeMs, size: s.size }); return true; } };
}
/** Files open in editors that have read them, then lines he typed and did not save. */
async function start(names, typed = (t) => t.replace("e = 4", "e = 40")) {
  docs = names.map(file);
  subs.splice(0).forEach((x) => x.dispose()); const kural = save({ subscriptions: subs }, { virtual: Object.assign((p, t) => ({ text: t }), { renew: (u, t) => { u.text = t; renewed.push(t); } }) }); await wait(20);
  for (const d of docs) { d.text = typed(d.text, d); d.isDirty = true; d.version++; events.change({ document: d }); }
  return kural;
}
const read = (d) => fs.readFileSync(d.uri.fsPath, "utf8");
/** Another program writes a new file over it, as vim does. */
const other = async (d, text) => { await wait(20); fs.writeFileSync(d.uri.fsPath + "~", text); fs.renameSync(d.uri.fsPath + "~", d.uri.fsPath); };

test("seen on disk while he types: only the line that differs is changed, nothing is written until he saves", async () => {
  await start(["live.py"]); const [d] = docs; await other(d, START.replace("0.5", "0.6")); await wait(900);
  assert.equal(d.text, START.replace("0.5", "0.6").replace("e = 4", "e = 40")); assert.equal(read(d), START.replace("0.5", "0.6")); assert.equal(d.isDirty, true);
  assert.deepEqual(d.edits.map((e) => [e.range.from, e.range.to, e.text]), [[14, 15, "6"]]);      // the cursor elsewhere doesn't move
  assert.equal(await d.save(), true); assert.equal(read(d), d.text);
});
for (const n of [2, 3, 10]) test(`${n} unsaved files change on disk at once, some in his own lines: every one keeps his text`, async () => {
  const kural = await start(Array.from({ length: n }, (_, i) => `many${n}-${i}.py`), (t, d) => (docs.indexOf(d) % 2 ? t.replace("0.5", "0.7") : t.replace("e = 4", "e = 40")));
  for (const d of docs) await other(d, START.replace("0.5", "0.6"));
  await wait(1000);
  for (const [i, d] of docs.entries()) {
    assert.equal(d.isDirty, true);
    if (i % 2) { assert.match(d.text, /0\.7/, "his"); assert.equal(await d.save(), false, "Save All is refused"); assert.match(read(d), /0\.6/); assert.equal(kural.stale(d.uri), true); }
    else { assert.match(d.text, /0\.6[^]*e = 40/, "both"); assert.equal(await d.save(), true); }
  }
});
test("a change in his own lines, same length: every way of saving is refused, his Ctrl+S asks, his answer counts", async () => {
  const kural = await start(["s.py"], (t) => t.replace("0.5", "0.7")), [d] = docs, n = warned.length; await other(d, START.replace("0.5", "0.6")); await wait(2500);
  assert.equal(kural.stale(d.uri), true); assert.equal(warned.length, n + 1); assert.equal(shown.length, 0, "no compare opens by itself");
  assert.equal(await d.save(), false); assert.match(read(d), /0\.6/);
  stub.window.activeTextEditor = { document: d }; await events["kuralBridge.clashSave"]();
  assert.match(read(d), /0\.6/); assert.match(d.text, /0\.7/);
  stub.window.showWarningMessage = async (m) => { warned.push(m); return "Save my text"; }; await events["kuralBridge.clashSave"]();
  assert.equal(read(d), START.replace("0.5", "0.7")); assert.equal(kural.stale(d.uri), false);
  assert.equal(shown.length, 0, "and none for his Ctrl+S");
  stub.window.showWarningMessage = async (m) => { warned.push(m); }; stub.window.activeTextEditor = undefined;
});
test("the question that comes by itself waits until he doesn't type any more; his Ctrl+S asks at once", async () => {
  await start(["q.py", "r.py"], (t) => t.replace("0.5", "0.7")); const [d, r] = docs, n = warned.length, type = async (ms) => { for (const end = Date.now() + ms; Date.now() < end;) { events.change({ document: d }); await wait(50); } };
  await other(d, START.replace("0.5", "0.6")); await type(2500); assert.equal(warned.length, n, "he types"); await wait(900); assert.equal(warned.length, n); await wait(1000); assert.equal(warned.length, n + 1);
  events.change({ document: r }); await other(r, START.replace("0.5", "0.6")); await wait(900); assert.equal(warned.length, n + 1); stub.window.activeTextEditor = { document: r }; const was = shown.length; events["kuralBridge.clashSave"](); await wait(150); assert.equal(warned.length, n + 2); assert.equal(shown.length, was); stub.window.activeTextEditor = undefined; await wait(1700); assert.equal(warned.length, n + 2, "once");
});
test("an open compare: a new text on disk comes into it where it stands, nothing moves while he types; then no question lies over it until he saves", async () => {
  await start(["w.py"], (t) => t.replace("0.5", "0.7")); const [d] = docs, say = (a) => { stub.window.showWarningMessage = async (m) => { warned.push(m); return a; }; };
  await other(d, START.replace("0.5", "0.6")); await wait(900); stub.window.activeTextEditor = { document: d }; say("Compare"); await events["kuralBridge.clashSave"](); say();
  assert.equal(tabs.length, 1); assert.equal(shown.at(-1)[3].preserveFocus, undefined, "his to read and scroll"); const n = warned.length, s = shown.length;
  await events["kuralBridge.clashSave"](d.uri.fsPath, 2); await wait(1800); assert.equal(warned.length, n, "auto save doesn't ask over it");
  await other(d, START.replace("0.5", "0.8")); for (const end = Date.now() + 1500; Date.now() < end; await wait(50)) events.change({ document: d });
  assert.equal(shown.length, s); assert.equal(front.length, 0); assert.equal(warned.length, n); assert.equal(renewed.at(-1), START.replace("0.5", "0.8")); assert.equal(tabs.length, 1);
  await wait(1800); assert.equal(warned.length, n + 1, "asked about the new text, once he is calm"); assert.equal(shown.length, s);
  say("Save my text"); await events["kuralBridge.clashSave"](); assert.equal(read(d), START.replace("0.5", "0.7")); assert.equal(tabs.length, 0); assert.deepEqual(front, [d.uri], "the keyboard is back in his file");
  stub.window.showWarningMessage = async (m) => { warned.push(m); }; stub.window.activeTextEditor = undefined;
});
test("he closed the compare without an answer: auto save asks again, it doesn't refuse without a word", async () => {
  await start(["z.py"], (t) => t.replace("0.5", "0.7")); const [d] = docs; await other(d, START.replace("0.5", "0.6")); await wait(900); stub.window.activeTextEditor = { document: d };
  stub.window.showWarningMessage = async (m) => { warned.push(m); return "Compare"; }; await events["kuralBridge.clashSave"](); stub.window.showWarningMessage = async (m) => { warned.push(m); }; stub.window.activeTextEditor = undefined;
  tabs.length = 0; await wait(1600); const n = warned.length; await events["kuralBridge.clashSave"](d.uri.fsPath, 2); assert.equal(warned.length, n + 1);
});
test("the file is deleted, or as it was again, while it is in clash: his text can still be saved", async () => {
  await start(["g.py", "h.py", "i.py", "j.py"], (t) => t.replace("0.5", "0.7")); const mine = START.replace("0.5", "0.7"), [g, h, i, j] = docs; for (const d of docs) await other(d, START.replace("0.5", "0.6")); await wait(900); const n = warned.length;
  fs.unlinkSync(g.uri.fsPath); stub.window.activeTextEditor = { document: g }; await events["kuralBridge.clashSave"](); assert.equal(read(g), mine, "written anew, as VS Code does"); assert.equal(warned.length, n, "nothing to ask about");
  const during = async (d, f, a) => { stub.window.showWarningMessage = async (m) => { warned.push(m); if (/same lines/.test(m)) { await f(); return a; } }; stub.window.activeTextEditor = { document: d }; await events["kuralBridge.clashSave"](); };
  await during(h, () => fs.unlinkSync(h.uri.fsPath), "Save my text"); assert.equal(read(h), mine);
  await during(i, async () => { fs.unlinkSync(i.uri.fsPath); }, "Use the file on disk"); assert.match(warned.at(-1), /deleted on disk/); assert.equal(i.text, mine);
  await during(j, async () => { fs.writeFileSync(j.uri.fsPath, START); await wait(900); }, "Save my text"); assert.equal(read(j), mine);
  stub.window.showWarningMessage = async (m) => { warned.push(m); }; stub.window.activeTextEditor = undefined;
});
test("Kural is started again while a file is in clash: saving asks, it isn't refused without a word", async () => {
  await start(["s.py", "v.py"], (t) => t.replace("0.5", "0.7")); const [d, v] = docs; for (const x of docs) await other(x, START.replace("0.5", "0.6")); await wait(900);
  subs.splice(0).forEach((x) => x.dispose()); const kural = save({ subscriptions: subs }, { virtual: (p, t) => ({ text: t }) }); await wait(900); assert.equal(await d.save(), false, "VS Code still refuses");
  stub.window.showWarningMessage = async (m) => { warned.push(m); return "Save my text"; }; await events["kuralBridge.clashSave"](d.uri.fsPath, 1); assert.equal(read(d), START.replace("0.5", "0.7")); assert.equal(kural.stale(d.uri), false);
  fs.unlinkSync(v.uri.fsPath); await events["kuralBridge.clashSave"](v.uri.fsPath, 1); assert.equal(read(v), START.replace("0.5", "0.7"));
  stub.window.showWarningMessage = async (m) => { warned.push(m); };
});
test("Ctrl+S while the page is about to ask: no list of VS Code takes the keyboard", async () => {
  await start(["l.py"], (t) => t.replace("0.5", "0.7")); const [d] = docs, ui = require("../ui"), was = lists; let answer; ui.init({ ask: () => new Promise((r) => { answer = r; }) });
  await other(d, START.replace("0.5", "0.6")); await wait(2500); assert.ok(answer); stub.window.activeTextEditor = { document: d }; await events["kuralBridge.clashSave"](); assert.equal(lists, was);
  answer({ ok: true }); await wait(20); ui.init(null); stub.window.showWarningMessage = () => new Promise((r) => { answer = r; }); events["kuralBridge.clashSave"](); await wait(20); await events["kuralBridge.clashSave"](); assert.equal(lists, was + 1, "in VS Code's look it can be in the list");
  answer(); stub.window.showWarningMessage = async (m) => { warned.push(m); }; stub.window.activeTextEditor = undefined;
});
test("Use the file on disk", async () => {
  await start(["u.py"], (t) => t.replace("0.5", "0.7")); const [d] = docs; await other(d, START.replace("0.5", "0.6")); await wait(900);
  stub.window.activeTextEditor = { document: d }; stub.window.showWarningMessage = async (m) => (/Compare|Save/.test(m), "Use the file on disk"); await events["kuralBridge.clashSave"]();
  assert.equal(d.text, START.replace("0.5", "0.6")); assert.equal(d.isDirty, false);
  stub.window.showWarningMessage = async (m) => { warned.push(m); }; stub.window.activeTextEditor = undefined;
});
test("nothing changed on disk: saved", async () => { const k = await start(["a.py"]); assert.equal(await k.save(docs[0]), ""); assert.match(read(docs[0]), /0\.5\n[^]*e = 40/); assert.equal(docs[0].isDirty, false); });
test("only the mode changed: saved", async () => { const k = await start(["m.py"]), [d] = docs; fs.chmodSync(d.uri.fsPath, 0o755); assert.equal(await k.save(d), ""); assert.match(read(d), /e = 40/); });
for (const [what, value] of [["the same length", "0.6"], ["another length", "0.625"]]) test(`changed on disk, ${what}, then saved for him: both are kept`, async () => {
  const k = await start([`${value}.py`]), [d] = docs; await other(d, START.replace("0.5", value));
  assert.equal(await k.save(d), ""); assert.equal(read(d), START.replace("0.5", value).replace("e = 4", "e = 40")); assert.equal(d.text, read(d)); assert.equal(d.isDirty, false);
});
test("changed on disk in the line he changed: nothing is saved", async () => {
  const k = await start(["c.py"], (t) => t.replace("0.5", "0.7")), [d] = docs; await other(d, START.replace("0.5", "0.6"));
  assert.match(await k.save(d), /same lines/); assert.match(read(d), /0\.6/); assert.match(d.text, /0\.7/); assert.equal(d.isDirty, true);
});
test("deleted on disk: it stays deleted", async () => { const k = await start(["d.py"]), [d] = docs; fs.rmSync(d.uri.fsPath); assert.match(await k.save(d), /deleted/); assert.equal(fs.existsSync(d.uri.fsPath), false); assert.equal(d.isDirty, true); });
test.after(() => { subs.splice(0).forEach((x) => x.dispose()); fs.rmSync(dir, { recursive: true, force: true }); });
