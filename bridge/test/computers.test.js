// Other computers in Code: the terminal says what can move, the sign is there only while he has one, and the list is Kural's.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), Module = require("module");
const made = [], shown = [], cmds = {}, item = { show: () => (item.on = true), hide: () => (item.on = false), dispose() {} };
const stub = { StatusBarAlignment: { Left: 1 }, ThemeIcon: class { constructor(id) { this.id = id; } }, ThemeColor: class { constructor(id) { this.id = id; } }, window: { createStatusBarItem: () => item, createTerminal: (o) => (made.push(o), { show: () => shown.push(o.name) }), showInformationMessage() {} }, commands: { registerCommand: (n, f) => ((cmds[n] = f), { dispose() {} }) } };
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? stub : load.call(this, n, ...a); };

test("a terminal, the sign, the list", (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "kural-pc-")), context = { subscriptions: [], globalStorageUri: { fsPath: path.join(d, "User/globalStorage/x") } }; t.after(() => { context.subscriptions.forEach((x) => x.dispose()); fs.rmSync(d, { recursive: true, force: true }); });
  const file = path.join(path.dirname(require("../link").infoFile(context.globalStorageUri.fsPath)), "devices.json"), sent = []; const c = require("../computers")(context, (...a) => sent.push(a)); assert.ok(!item.on); context.subscriptions.forEach((x) => x.dispose());
  fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify([{ id: "d" }])); require("../computers")(context, (...a) => sent.push(a)); assert.ok(item.on); cmds[item.command](); assert.deepEqual(sent, [["do", { name: "devices" }]]); assert.ok(JSON.parse(fs.readFileSync(path.join(__dirname, "../package.json"))).contributes.commands.some((x) => x.command === item.command));
  c.messages.shell({ name: "cell-robot\x1b]0;x", file: "ssh", args: ["-t", "a@b"], moves: true }); c.messages.shell({ name: "pi", file: "ssh", args: ["a@b"], moves: false });
  assert.match(made[0].message, /can move something\. Only your Enter starts something there/); assert.ok(!made[0].message.includes("\x1b]")); assert.equal(made[0].color.id, "terminal.ansiYellow"); assert.ok(made.every((x) => x.isTransient)); assert.ok(!made[1].message && !made[1].color); assert.equal(shown.length, 2);
});
