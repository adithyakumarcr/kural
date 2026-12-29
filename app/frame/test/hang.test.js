// Kural's page and the workbenches: what hangs or crashes is written down, ended and there again; and none of it for ever. What goes wrong stands in Kural's log without his words.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), start = require("./start"), { clean } = require("../errors"), errors = require("../errors");
os.loadavg = () => [0, 0, 0];      // how much this computer has to do now is not part of it: a crowded one gives three times as long
const turn = async (n = 6) => { for (let i = 0; i < n; i++) await new Promise((r) => setImmediate(r)); }, clock = (t) => { t.mock.timers.enable({ apis: ["setTimeout", "setInterval", "Date"], now: 1e6 }); return async (ms, step = 500) => { for (let i = 0; i < ms; i += step) { t.mock.timers.tick(step); await turn(2); } }; };
const PAGE = /^kural:\/\/app\/(frame\/plain\.html)?$/, rect = { x: 0, y: 0, w: 800, h: 600 };
/** the frame with projects: open(id) shows Code, code(id) is its workbench. ready: false: it never gets ready */
async function withCode(more = {}) {
  const f = await start((electron, did) => ({ trust: async () => {}, close: async (id) => { did.push(`close ${id}`); [...f.all].find((w) => w.id === id)?.destroy(); return true; }, open: (file) => new Promise((ok, bad) => { if (more.hangs?.(file)) return more.late?.(file) ? undefined : void f.all.push(f.api.createWindow({}, false)); f.all.push(f.api.createWindow({}, false)); ok(); }), ...more.vs })); f.all = []; const dir = f.log.data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-code-"));
  f.open = (id) => { const file = path.join(dir, `${id}.code-workspace`); fs.writeFileSync(file, '{"folders":[]}'); return f.call("code.show", { project: id, file, rect, trust: [] }); }; f.states = (id) => f.page.sent.filter(([, n, a]) => n === "code.state" && a.project === id).map(([, , a]) => a.state); const end = f.end; f.end = () => { end(); fs.rmSync(dir, { recursive: true, force: true }); }; return f;
}
test("the page hangs: written down, ended after a while, and loaded again", async (t) => {
  const f = await start(), go = clock(t), n = f.page.loads.length; f.page.emit("unresponsive"); await go(6000); assert.ok(!f.page.crashed, "it still has time"); await go(6000); assert.equal(f.page.crashed, 1); await go(1000); assert.equal(f.page.loads.length, n + 1); assert.match(f.page.loads.at(-1), PAGE); assert.ok(f.log.some((l) => /page: doesn't answer/.test(l)) && f.log.some((l) => /page: no answer for .* ended/.test(l))); f.end();
});
test("the same on a computer that has far too much to do: three times as long, not for ever", async (t) => {
  const was = os.loadavg; os.loadavg = () => [1e3, 0, 0]; t.after(() => { os.loadavg = was; }); const f = await start(), go = clock(t); f.page.emit("unresponsive"); await go(28000); assert.ok(!f.page.crashed); await go(6000); assert.equal(f.page.crashed, 1); f.end();
});
test("it answers again in time: nothing happens. Nor with the developer tools open (sleep and load: host.test.js)", async (t) => {
  const f = await start(), go = clock(t); f.page.emit("unresponsive"); await go(6000); f.page.emit("responsive"); await go(60000); assert.ok(!f.page.crashed);
  f.page.isDevToolsOpened = () => true; f.page.emit("unresponsive"); await go(60000); assert.ok(!f.page.crashed); f.end();
});
test("a page that crashes at every load: longer and longer pauses, then a small page stands there, and he decides", async (t) => {
  const f = await start(), go = clock(t); f.page.on("render-process-gone", () => {}); const loads = f.page.loads; loads.length = 0; const real = f.page.loadURL; f.page.loadURL = function (u) { const r = real.call(this, u); this.emit("did-start-navigation", { isMainFrame: true, url: u }); if (!/stopped/.test(u)) setTimeout(() => this.emit("render-process-gone", {}, { reason: "crashed" }), 100); return r; };
  f.page.emit("render-process-gone", {}, { reason: "crashed" }); await go(3600e3, 5000); assert.equal(loads.filter((u) => PAGE.test(u)).length, 4); assert.equal(loads.at(-1), "kural://app/stopped.html"); assert.equal(loads.length, 5);
  const sent = f.page.sent.length; f.page.ipc.emit("kural:page"); assert.equal(f.page.sent.length, sent, "the small page gets nothing, and isn't asked anything"); f.page.loadURL = real; f.page.emit("did-start-navigation", { isMainFrame: true, url: "kural://app/" }); f.page.ipc.emit("kural:page"); assert.ok(f.page.sent.length > sent, "Open it again"); f.end();
});
test("one crash now and then is no such page", async (t) => { const f = await start(), go = clock(t), loads = f.page.loads; loads.length = 0; for (let i = 0; i < 12; i++) { f.page.emit("render-process-gone", {}, { reason: "oom" }); await go(1000); await go(120000, 5000); } assert.equal(loads.length, 12); assert.ok(loads.every((u) => PAGE.test(u))); f.end(); });
test("he closes Kural while its page hangs: a new page asks him about the chats that work", async (t) => {
  let quitting = false; const f = await start(() => ({ quitting: () => quitting })), go = clock(t); f.host.working = { run: ["c1"], ask: [] }; f.page.executeJavaScript = () => new Promise(() => {}); quitting = true; f.win.close(); await go(5000); assert.equal(f.page.crashed, 1); f.page.executeJavaScript = async () => 1; f.page.sent.length = 0; f.page.ipc.emit("kural:page"); await go(1000); assert.ok(f.page.sent.some(([, n]) => n === "close.ask")); assert.ok(!f.win.gone); f.end();
});
test("a workbench crashes: Kural's page says so, and VS Code's own box doesn't appear", async () => {
  const f = await withCode(); await f.open("p1"); const w = f.all[0], theirs = []; w.webContents.on("render-process-gone", () => theirs.push(w.isDestroyed())); const closed = new Promise((r) => w.once("closed", r)); w.on("unresponsive", () => theirs.push("box")); w.webContents.emit("render-process-gone", {}, { reason: "killed" }); await closed; assert.deepEqual(theirs, [true], "it is closed before VS Code hears of the crash"); assert.equal(f.states("p1").at(-1), "gone"); await f.open("p1"); assert.equal(f.states("p1").at(-1), "ready"); f.end();
});
test("a workbench hangs: ended after a while, without a box of the system", async (t) => {
  const f = await withCode(); await f.open("p1"); const go = clock(t), w = f.all[0]; let box = 0; w.on("unresponsive", () => box++); w.webContents.emit("unresponsive"); await go(10000); assert.equal(f.states("p1").at(-1), "ready"); await go(16000); assert.equal(f.states("p1").at(-1), "gone"); assert.equal(box, 0); f.end();
});
test("he closes Kural and a workbench never answers the question: it is ended, and Kural closes", async (t) => {
  let quitting = false, quit = 0; const f = await withCode({ vs: { quitting: () => quitting, isDirty: () => true, ask: () => new Promise(() => {}) } }); await f.open("p1"); f.electron.app.quit = () => quit++; f.all[0].webContents.executeJavaScript = () => new Promise(() => {}); const go = clock(t); quitting = true; f.win.close(); await go(15000); assert.equal(quit, 0); await go(15000); assert.equal(quit, 1); f.end();
});
test("while he thinks about the question nothing is ended", async (t) => {
  let quitting = false, quit = 0, yes; const f = await withCode({ vs: { quitting: () => quitting, isDirty: () => true, ask: () => new Promise((r) => (yes = r)) } }); await f.open("p1"); f.electron.app.quit = () => quit++; const go = clock(t); quitting = true; f.win.close(); await go(600e3, 1000); assert.equal(quit, 0); assert.equal(f.all[0].isDestroyed(), false); yes(true); await go(2000); assert.equal(quit, 1); f.end();
});
test("a project whose editor doesn't get ready holds up no other one", async () => { const f = await withCode({ hangs: (x) => /p1/.test(x) }); f.open("p1"); await turn(); let done = false; f.open("p2").then(() => (done = true)); await turn(20); assert.ok(done); assert.deepEqual(f.states("p2"), ["starting", "ready"]); assert.deepEqual(f.states("p1"), ["starting"]); f.end(); });
test("errors stand in the log without his words, and only a few a minute", async () => {
  assert.equal(clean('Uncaught SyntaxError: Unexpected token \'h\', "hunter2 is my "best" password" is not valid JSON\n    at JSON.parse (<anonymous>)\n    at f (kural://app/assets/index-1a.js?x=secret:3:7)\nprops: his words'), "Uncaught SyntaxError: Unexpected token 'h', “…” is not valid JSON\n    at JSON.parse (<anonymous>)\n    at f (kural://app/assets/index-1a.js:3:7)");
  assert.equal(clean("TypeError: Cannot read properties of undefined (reading 'items')"), "TypeError: Cannot read properties of undefined (reading 'items')"); assert.doesNotMatch(clean("Error: https://me:tok@host.org/a?key=1 sk-ant-REDACTED 'what he said to it' x@y.de"), /tok|key=|sk-ant|he said|x@y/); assert.doesNotMatch(clean("what he wrote to Claude", "a.js:3"), /wrote/); assert.match(clean("what he wrote", "a.js:3"), /at a\.js:3/);
  let now = 0; const data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-frame-")), log = [], wrong = errors({ data, log: (l) => log.push(l), now: () => now }); for (let i = 0; i < 500; i++) wrong("page", "Error: again"); assert.equal(log.length, 10); now = 61000; wrong("page", "Error: later"); assert.equal(log.length, 12); assert.match(log[10], /490 more/); await new Promise((r) => setTimeout(r, 50)); assert.match(fs.readFileSync(path.join(data, "host.log"), "utf8"), /page: Error: again/); fs.rmSync(data, { recursive: true, force: true });
});
test("the frame takes them from the page and from itself", async () => {
  const f = await start(); f.page.emit("console-message", { level: "error", message: "Uncaught TypeError: a is not a function", sourceId: "kural://app/x.js?1", lineNumber: 4 }); f.page.emit("console-message", { level: "warning", message: "TypeError: only a warning" }); assert.ok(f.log.some((l) => /page: Uncaught TypeError: a is not a function\n    at kural:\/\/app\/x\.js:4/.test(l))); assert.ok(!f.log.some((l) => /only a warning/.test(l)));
  const e = new Error("inside"); e.stack = `Error: inside\n    at x (${path.join(__dirname, "../..")}/frame/main.js:1:1)`; const before = f.log.length, listeners = process.listeners("unhandledRejection").filter((l) => l.name === "mine"); listeners.at(-1)(e); assert.equal(f.log.length, before + 1); listeners.at(-1)(new Error("VS Code's own", {})); f.end();
});
test("Open it again, and it stops at once again: the small page is back by itself, not an empty window until he clicks elsewhere", async (t) => {
  const f = await start(), go = clock(t), loads = f.page.loads, real = f.page.loadURL; let bad = true; f.page.loadURL = function (u) { const r = real.call(this, u); this.emit("did-start-navigation", { isMainFrame: true, url: u }); if (bad && !/stopped/.test(u)) setTimeout(() => this.emit("render-process-gone", {}, { reason: "crashed" }), 100); return r; };
  f.page.emit("render-process-gone", {}, { reason: "crashed" }); await go(30000); assert.match(loads.at(-1), /stopped/); for (let i = 0; i < 3; i++) { await go(2000); f.page.loadURL("kural://app/"); await go(2000); assert.match(loads.at(-1), /stopped/); }
  const n = loads.length; f.page.emit("render-process-gone", {}, { reason: "crashed" }); await go(15000); assert.equal(loads.length, n, "the small one stops too: a pause, or it would go round without an end"); await go(6000); assert.equal(loads.length, n + 1, "then it is back by itself");
  f.page.emit("render-process-gone", {}, { reason: "crashed" }); await go(2000); assert.equal(loads.length, n + 1); f.win.emit("focus"); assert.equal(loads.length, n + 2, "at once when he comes to the window"); await go(30000); assert.equal(loads.length, n + 2, "and only once"); f.end();
});
test("he closes Kural while the computer has far too much to do: a page that needs six seconds is not ended", async (t) => {
  const { answers } = require("../hang"), watch = require("../alive"), was = watch.crowded, go = clock(t), slow = { executeJavaScript: () => new Promise((r) => setTimeout(r, 6000)) }; t.after(() => { watch.crowded = was; }); const said = []; watch.crowded = () => true; answers(slow).then((v) => said.push(v)); await go(7000); watch.crowded = () => false; answers(slow).then((v) => said.push(v)); await go(7000); assert.deepEqual(said, [true, false]);
});
test("his words are left out of the log also when they go over several lines", () => {
  const say = (t) => { try { JSON.parse(t); } catch (e) { return e.stack; } }; for (const t of ["swordfish\nis my password", "{\"a\": swordfish\n}"]) { assert.doesNotMatch(clean(say(t)), /swordfish/); assert.match(clean(say(t)), /^SyntaxError.*\n    at JSON.parse/); }
  assert.doesNotMatch(clean('Error: not closed "swordfish\nand more'), /swordfish/); assert.equal(clean("Error: one\nswordfish\n    at x (a.js:1:2)"), "Error: one\n    at x (a.js:1:2)");
});
test("the page can ask how long ago he pressed a key in an editor", async () => { const f = await withCode(); await f.open("p1"); assert.ok((await f.call("ui.typed")).ms > 1e6); f.all[0].webContents.key({ key: "a" }); assert.ok((await f.call("ui.typed")).ms < 5000); f.end(); });
test("he closes the window while something of the chats is not written because the disk is full: he is asked, also when no chat works", async () => {
  let quitting = false, quit = 0; const f = await start(() => ({ quitting: () => quitting })); f.electron.app.quit = () => quit++; f.page.executeJavaScript = async () => 1; f.page.ipc.emit("kural:page"); f.host.working = { run: [], ask: [], unsaved: true }; quitting = true; const asked = () => f.page.sent.filter(([, n]) => n === "close.ask").map(([, , a]) => a);
  f.win.close(); await turn(); assert.deepEqual(asked(), [{ chats: [], unsaved: true }]); await f.call("win.close", { how: "keep" }); await turn(); assert.equal(quit, 0); f.win.close(); await turn(); assert.equal(asked().length, 2); await f.call("win.close", { how: "stop" }); await turn(12); assert.equal(quit, 1); f.end();
});
test("sizes that go on changing on the page are no error for his log, a real one is", () => {
  const said = [], say = require("../errors")({ data: require("fs").mkdtempSync(path.join(require("os").tmpdir(), "kural-log-")), log: (t) => said.push(t) });
  say("page", "ResizeObserver loop completed with undelivered notifications.", "kural://app/:0"); assert.deepEqual(said, []); say("page", "Uncaught Error: x", "kural://app/:0"); assert.equal(said.length, 1);
});
test("a press on the page took the keyboard out of the editor and opened a menu: after Escape it is in the editor again, else in the page", () => {
  const e = require("./electron")(), { FrameWindow } = require("../window"), w = new FrameWindow(e, {}), code = new e.WebContentsView(), at = () => (w.focused === code ? "code" : "page"); w.add(code, 1); w.views.get(code).shown = true; const menu = (back) => { w.lift(true); w.lift(false, back); return at(); };
  code.webContents.focus(); w.wc.focus(); assert.equal(menu(true), "code"); w.wc.focus(); assert.equal(menu(false), "page", "he pressed elsewhere"); assert.equal(menu(true), "page", "that was another press");
  code.webContents.focus(); assert.equal(menu(false), "code", "opened with keys"); w.wc.focus(); w.win.emit("focus"); assert.equal(menu(true), "page", "he was in another program meanwhile"); code.webContents.focus(); w.keyboard(); assert.equal(menu(true), "page", "the page asked for it");
  w.place(code, { x: 0, y: 40, w: 800, h: 600 }); w.wc.focus(); w.lift(true); w.lift(false, false, { x: 0, y: 40, w: 800, h: 600 }); assert.equal(at(), "code", "he closed it with a click into the code"); w.wc.focus(); w.lift(true); w.lift(false, false, { x: 820, y: 40, w: 90, h: 90 }); assert.equal(at(), "page");
});
test("a click into an editor, or the keyboard back in it: Tab completion hears of it (bridge/tab.js); not from the side bar, nor for another button", async () => {
  const f = await withCode(); await f.open("p1"); const wc = f.all[0].webContents, heard = async () => { await turn(); const n = wc.sent.filter(([c, a]) => c === "vscode:runAction" && a.id === "kuralBridge.here").length; wc.sent.length = 0; return n; }; await heard();
  const up = (button) => wc.emit("input-event", {}, { type: "mouseUp", button }); up("left"); assert.equal(await heard(), 1); up("right"); assert.equal(await heard(), 0); f.page.focus(); wc.focus(); assert.equal(await heard(), 1);
  wc.executeJavaScript = async () => false; up("left"); assert.equal(await heard(), 0, "the keyboard is in the side bar"); f.end();
});
