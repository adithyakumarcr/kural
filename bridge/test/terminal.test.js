// The terminal's suggestions: what Kural adds to VS Code's list, when the model is asked, and what never is.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), Module = require("module");
class CancellationTokenSource { constructor() { const l = []; this.token = { isCancellationRequested: false, onCancellationRequested: (f) => { l.push(f); return { dispose() {} }; } }; this.cancel = () => { this.token.isCancellationRequested = true; for (const f of l) f(); }; } dispose() {} }
const on = {}, listen = (n) => (f) => { on[n] = f; return { dispose() {} }; }, set = {}, run = []; let provider, triggers, patched = true;
const vscode = {
  CancellationTokenSource, ThemeIcon: class { constructor(id) { this.id = id; } }, ConfigurationTarget: { Global: 1 }, StatusBarAlignment: {},
  workspace: { isTrusted: true, workspaceFolders: [{ uri: { fsPath: "/p" } }], getConfiguration: () => ({ inspect: (k) => ({ globalValue: set[k] }), update: async (k, v) => { if (v === undefined) delete set[k]; else set[k] = v; } }) },
  commands: { registerCommand: () => ({ dispose() {} }), executeCommand: async (c) => { if (c === "_kural.terminal.suggest" && !patched) throw new Error("not found"); run.push(c); } },
  window: { registerTerminalCompletionProvider: (p, ...t) => { provider = p; triggers = t; return { dispose() {} }; }, onDidStartTerminalShellExecution: listen("start"), onDidEndTerminalShellExecution: listen("end"), onDidCloseTerminal: listen("close") },
};
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? vscode : load.call(this, n, ...a); };
process.env.KURAL_TEST_COPY = "1"; const hist = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kural-h-")), "h"); fs.writeFileSync(hist, "git push origin old\nexport TOKEN=abc123\ngit pull --rebase\n"); process.env.KURAL_TEST_HISTORY = hist;
const terminal = require("../terminal"), { fileOf, linesOf } = require("../used"), { remote } = require("../computers"), { secrets } = require("../status");
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function open(engine = "local", say = () => "") {
  const asked = [], state = {}, hears = []; let is = true; run.length = 0; patched = true;
  const t = { state: { shell: "bash" }, shellIntegration: { cwd: { fsPath: "/p" } } }; vscode.window.activeTerminal = t;
  terminal({ subscriptions: [], globalState: { get: (k) => state[k], update: async (k, v) => { state[k] = v; } } }, { ask: async (n, a, token) => { asked.push({ n, ...a, token }); return { ok: true, v: { text: say(a) } }; } }, { terminal: () => is, engine: () => engine, onHost: (f) => hears.push(f), secrets });
  const type = (line, at = line.length, who = t) => provider.provideTerminalCompletions(who, { commandLine: line, cursorIndex: at }), names = (l) => l.map((x) => x.label.label);
  return { t, asked, type, names, ran: (line, who = t) => { const e = { terminal: who, execution: { commandLine: { value: line } } }; on.start(e); on.end(e); }, turn: async (v) => { is = v; for (const f of hears) f(); await wait(10); } };
}

test("the list never waits: what he used before at once, the model's line comes into the open list", async () => {
  const k = open("local", () => "git push origin main"); for (let i = 0; i < 200 && k.type("git push").length === 0; i++) await wait(10); k.asked.length = 0; k.ran("git push -u origin feat");
  const at = k.type("git pu"); assert.deepEqual(k.names(at), ["git push -u origin feat", "git pull --rebase", "git push origin old"]); assert.equal(at[0].replacementRange[1], 6); assert.equal(at[0].inputData, undefined);
  await wait(220); assert.equal(k.asked.length, 1); assert.deepEqual([k.asked[0].line, k.asked[0].cwd, k.asked[0].shell, k.asked[0].last], ["git pu", "/p", "bash", ["git push -u origin feat"]]); assert.deepEqual(run, ["_kural.terminal.suggest"]);
  assert.ok(k.names(k.type("git pu")).includes("git push origin main")); assert.ok(k.names(k.type("git push o")).includes("git push origin main"), "typing on what it says"); assert.equal(k.asked.length, 1);
  k.ran("ls"); k.type("git pu"); await wait(220); assert.equal(k.asked.length, 2, "after a command it is asked anew");
});
test("without the patch the old way opens the list", async () => { const k = open("local", () => "make all"); patched = false; k.type("make "); await wait(120); assert.deepEqual(run, ["workbench.action.terminal.triggerSuggest"]); });
test("a line he has typed past, or run, is not shown any more", async () => {
  const k = open("local", () => "npm test"); k.type("npm "); k.type("npm t"); await wait(200); assert.deepEqual(k.asked.map((a) => a.line), ["npm t"]);
  run.length = 0; k.type("npm te"); k.ran("npm te"); await wait(220); assert.deepEqual(run, []);
});
test("plain words become a command that takes their place, first in the list", async () => {
  const k = open("claude", () => "git push origin main"); k.type("push this to main"); await wait(500); assert.equal(k.asked[0].words, true);
  const [i] = k.type("push this to main"); assert.equal(i.label.label, "git push origin main"); assert.deepEqual(i.replacementRange, [17, 17]); assert.equal(i.inputData, "\x7f".repeat(17) + "git push origin main"); assert.equal(i.kind, 101); assert.ok(!/[\r\n]/.test(i.inputData), "never with an Enter");
  const has = (w) => /^(git|npm|make|cp|find)$/.test(w), p = (t) => terminal.plainWords(t, has);
  for (const t of ["push this to main", "delete the file install.sh", "rename a.txt to b.txt", "what's the size of this folder", "git push this to the main branch"]) assert.ok(p(t), t);
  for (const t of ["git push origin main", "npm run build", "./run.sh the file", "make all", "git commit -m \"add the file\"", "cp a to", "find . -name x", "ls | wc", "foo bar baz", "git merge the-branch"]) assert.ok(!p(t), t);
  assert.ok(triggers.includes("n") && triggers.includes(" "));
});
test("Claude is only asked between two words", async () => { const k = open("claude"); k.type("npm ru"); await wait(500); assert.equal(k.asked.length, 0); k.type("ls "); await wait(300); assert.equal(k.asked.length, 0, "files: VS Code has the real ones"); k.type("npm run "); await wait(300); assert.equal(k.asked.length, 1); });
test("nothing of a line that may hold a password; nothing on another computer; nothing in the middle of a line; nothing when it is off", async () => {
  const k = open("local", () => "x"), far = { ...k.t }; remote.add(far);
  for (const l of ["export API_KEY=abc", "mysql -u me -phunter2 ", "curl -u me:pw https://x ", "git clone https://me:tok@host/x ", "docker login --password abc "]) assert.deepEqual(k.type(l), [], l);
  k.ran("export TOKEN=abc123"); assert.deepEqual(k.type("git push ", 9, far), []); assert.deepEqual(k.type("git push origin", 4), []); await wait(100); assert.deepEqual(k.type("export"), []); await wait(200); assert.deepEqual(k.asked.map((a) => a.line), ["export"]); assert.deepEqual(k.asked[0].last, []);
  on.start({ terminal: k.t, execution: { commandLine: { value: "ssh pi@robot" } } }); assert.deepEqual(k.type("git pull"), []); on.end({ terminal: k.t, execution: { commandLine: { value: "ssh pi@robot" } } });
  await k.turn(false); assert.deepEqual(k.type("git pu"), []); assert.equal(set["terminal.integrated.suggest.enabled"], false, "VS Code's own list too"); await k.turn(true); assert.ok(!("terminal.integrated.suggest.enabled" in set));
  set["terminal.integrated.suggest.enabled"] = false; await k.turn(false); await k.turn(true); assert.equal(set["terminal.integrated.suggest.enabled"], false, "what he set himself stays"); delete set["terminal.integrated.suggest.enabled"];
});
test("where each shell keeps its commands, and how", () => {
  const o = { env: {}, home: "/h", win: false }; assert.equal(fileOf("zsh", o), path.join("/h", ".zsh_history")); assert.equal(fileOf("nu", o), ""); assert.match(fileOf("pwsh", { env: { APPDATA: "A" }, home: "/h", win: true }), /^A.*PSReadLine/);
  assert.deepEqual(linesOf("zsh", ": 1700000000:0;git status\nls\\\n: 1700000001:0;export TOKEN=a\n"), ["git status"]); assert.deepEqual(linesOf("fish", "- cmd: make\n  when: 1\n"), ["make"]); assert.deepEqual(linesOf("bash", "#1700000000\nls -la\n"), ["ls -la"]);
});
