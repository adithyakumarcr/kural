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
  assert.ok(made[1].shellPath !== "ssh" && String(made[1].shellArgs).includes("ssh") && /No connection to cell-robot\]0;x\. Press/.test(JSON.stringify(made[0])), "in a shell that ends well");
  assert.match(made[0].message, /can move something\. Only your Enter starts something there/); assert.ok(!made[0].message.includes("\x1b]")); assert.equal(made[0].color.id, "terminal.ansiYellow"); assert.ok(made.every((x) => x.isTransient)); assert.ok(!made[1].message && !made[1].color); assert.equal(shown.length, 2);
});

/** The way the editor starts it, with a stand-in for ssh that shows its arguments and ends as it is told. */
function run(t, end, args = [], more = {}) {
  const { spawnSync } = require("child_process"), { wrapped } = require("../computers"), d = fs.mkdtempSync(path.join(os.tmpdir(), "kural pc-")), f = path.join(d, "ssh.js"), out = path.join(d, "out"); t.after(() => fs.rmSync(d, { recursive: true, force: true }));
  fs.writeFileSync(f, "require('fs').writeFileSync(process.argv[2], JSON.stringify(process.argv.slice(4))); process.exit(+process.argv[3])"); const w = wrapped("pi & co", more.file || process.execPath, [f, out, String(end), ...args], undefined);
  const r = spawnSync(w.shellPath, [].concat(w.shellArgs), { env: { ...process.env, ...w.env }, input: "\r\n", encoding: "utf8", windowsVerbatimArguments: true, timeout: 20000 }); return { code: r.status, says: r.stdout, args: fs.existsSync(out) ? JSON.parse(fs.readFileSync(out)) : null };
}
test("an ssh that ends with an error is one sentence, never the editor's window with its command", (t) => {
  const args = ["-o", 'UserKnownHostsFile="/x y/%%C/a & b/known"', "$HOME `id` !x! ^", "it's", "C:\\a b\\", "a@b"], r = run(t, 255, args); assert.equal(r.code, 0); assert.match(r.says, /No connection to pi & co\. Press/); assert.deepEqual(r.args, args);
  for (const n of [0, 1, 127, 130]) { const x = run(t, n); assert.equal(x.code, 0); assert.ok(!/No connection/.test(x.says), `the last command there ended with ${n}`); }
  const none = run(t, 0, [], { file: "no-ssh-here" }); assert.equal(none.code, 0); assert.match(none.says, /No connection/);
});
test("Windows: ssh's words are in a variable, so cmd.exe reads nothing in them", () => {
  const w = require("../computers").wrapped("a\x1b", "ssh.exe", ["-p", "22", 'F="C:\\Jo & Co\\k"', "a@b"], undefined, { win: true, comspec: "C:\\cmd.exe" }); assert.equal(w.shellPath, "C:\\cmd.exe"); assert.match(w.shellArgs, /^\/d \/v:on \/s \/c "ssh\.exe !KURAL_SSH! & .* & exit 0"$/); assert.equal(w.env.KURAL_SSH, '-p 22 "F=\\"C:\\Jo & Co\\k\\"" a@b'); assert.match(w.env.KURAL_SAYS, /^No connection to a\. Press any key/);
});
