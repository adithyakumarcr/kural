// What a word may do. A card for a machine: nothing but no. A permission, a commit: only a yes to what Kural has just asked. First the code, then
// the real host with cards open.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { talk, until, Fake } = require("./stub"), C = require("../commands"), A = require("../act");
const DIR = path.join(__dirname, ".."), HOST = path.join(DIR, "..");
const code = (f) => fs.readFileSync(f, "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/(^|\s)\/\/.*$/gm, "");

// The stand-in for Claude carries out what is allowed here: without this "npm install" really fetched a package, into whatever project lies above the temp folder
process.env.FAKE_DRY = "1";

test("what erases or changes a Mac or Windows computer is read back before a yes counts; everyday commands are not", () => {
  const risky = (c) => A.RISK.test(`Run this in weld? ${c}`) || A.PROGRAM.test(c);
  for (const c of ["diskutil eraseDisk APFS X disk4", "osascript -e 'tell app \"Finder\" to empty trash'", "launchctl bootout gui/501/x", "trash src", "srm x", "brew bundle", "softwareupdate -i -a", "networksetup -setwebproxy Wi-Fi x 80", "pmset sleepnow", "tmutil deletelocalsnapshots /", "defaults write com.apple.dock x -int 1", "cd x && open a.dmg", "security delete-keychain x", "systemctl stop nginx", "format d:", "reg add HKCU\\x", "Remove-Item x", "FOO=1 defaults write x y", "nohup open a.dmg", "spctl --master-disable", "nvram -c", "service nginx stop", "vssadmin Delete Shadows", "Clear-RecycleBin -Force"]) assert.ok(risky(c), c);
  for (const c of ["npm run format", "node build.js", "pytest -q", "ls -la", "python3 open_door.py", "npm run security-check", "docker compose logs service", "time pytest", "env FOO=1 node x.js"]) assert.ok(!risky(c), c);
});

test("the voice code reaches the engine in four places, and none can say that a key is held", () => {
  const files = fs.readdirSync(DIR).filter((f) => f.endsWith(".js")); assert.ok(files.includes("act.js") && files.includes("index.js"));
  for (const f of files) {
    const t = code(path.join(DIR, f));
    for (const bad of [/chat\.(send|resend|set|goOn|build|new|delete)\b/, /commit\.(again|takeBack)/, /chats\.(ev|add|create|set|remove|restore)\b/, /permission.*allow\s*:/i, /held\s*:/, /typed\s*:/]) assert.doesNotMatch(t, bad, `${f} ${bad}`);
    for (const [, r] of t.matchAll(/require\(\s*([^)]*)\)/g)) assert.ok(/^["'](fs|os|path|crypto|child_process|events|\.\/[\w-]+|\.\.\/claude\/(killtree|kids)|\.\.\/core\/(files|hold)|\.\.\/\.\.\/protocol\/messages\.mjs)["']$/.test(r.trim()), `${f} requires ${r}`);
  }
  // (messages.mjs only names things: whether there is a Board)
  // every message it calls by name, and everything of the other areas it touches
  const t = code(path.join(DIR, "index.js")); assert.deepEqual([...new Set([...t.matchAll(/handlers\[([^\]]+)\]/g)].map((m) => m[1]))], ['"files.open"', '"chat.answer"', '"chat.pick"', '"commit.plan"', '"commit.run"']); assert.deepEqual([...new Set([...t.matchAll(/ctx\.areas\.(\w+)/g)].map((m) => m[1]))], ["projects", "claude", "changes", "quick"]);
  assert.deepEqual([...new Set([...t.matchAll(/bridge\.(\w+)/g)].map((m) => m[1]))].sort(), ["ask", "connected", "editor", "send"]); assert.deepEqual([...t.matchAll(/bridge\.send\(project, "(\w+)"/g)].map((m) => m[1]), ["open"]);
  const EVENTS = [...code(path.join(DIR, "act.js")).matchAll(/can\.go\("(\w+)"/g)].map((m) => m[1]); for (const e of EVENTS) assert.match(e, /^(stop|code|off)$/);
});
test("and nobody lets it in from outside: the engine takes a yes only from its own message", () => {
  for (const f of ["claude/chat.js", "claude/index.js", "changes/index.js", "changes/commit.js"]) assert.doesNotMatch(code(path.join(HOST, f)), /areas\.voice/, f);
});
test("every word the engine takes for a yes is one that voice stops at", () => {
  const yes = /const YES = (\/.*?\/i)/.exec(fs.readFileSync(path.join(HOST, "claude", "chat.js"), "utf8"))[1], list = /\((.*?)\)/.exec(yes)[1].split("|"); assert.ok(list.length > 8); for (const w of list) for (const t of [w, `${w}.`, w.toUpperCase(), `${w}!`]) assert.ok(C.agrees(t), t);
  for (const t of ["yes, do it", "allow", "allow it", "go", "run it", "okay go ahead", "yes please", "sure, send it", "allow all in this chat", "commit it", "push it to main", "confirm", "continue", "please continue", "that is fine", "approve", "press enter", "hold enter", "I allow it", "you can run the command"]) assert.ok(C.agrees(t), t);
  for (const t of ["what does it do", "use the other file instead", "why do you need this", "the robot is red"]) assert.ok(!C.agrees(t), t);
});

const YES = ["Yes.", "Allow.", "Do it.", "Yes, go ahead.", "Run it.", "Okay.", "Allow all in this chat.", "No."];
async function open(x, text) { x.k.send(text); const c = await x.k.card(); return c; }
const still = (x, c) => { const i = x.k.c().items.find((k) => k.id === c.id); assert.ok(!i.done && !i.off, `the card is still open: ${JSON.stringify(i)}`); assert.equal(x.k.c().status, "ask"); };

test("a permission: Kural says what it is and asks; only the next sentence is the yes", async (t) => {
  const x = await talk(t, { env: { FAKE_DRY: "1" } }); x.page.sees = () => true; const c = await open(x, "run npm install left-pad"); const before = x.k.items("me").length;
  for (const w of ["Yes.", "Do it.", "Run it.", "Okay.", c.buttons[0][0]]) { const r = await x.hear(w); assert.equal(r.what, "ask", w); assert.match(r.say, /Shall I allow it\?$/); still(x, c); assert.equal((await x.hear("What time is it?")).what, "talk"); still(x, c); break; }
  const r = await x.hear("Allow it."); assert.equal(r.what, "ask"); assert.ok(x.spoken().at(-1).length > 5, "he hears it"); assert.equal((await x.hear("Yes.")).what, "did"); await until(() => x.k.c().items.find((k) => k.id === c.id).done, "allowed"); assert.equal(x.k.items("me").length, before, "none of it is a message"); await x.k.idle(); assert.ok(!require("fs").existsSync(require("path").join(x.w.a, "node_modules")), "no test installs anything");
  const d = await open(x, "run npm install left-pad"); assert.equal((await x.hear("No.")).say, "Not allowed."); await until(() => x.k.c().items.find((k) => k.id === d.id).done, "refused"); await x.k.idle();
});
test("one clear yes is enough for a card he sees with nothing special on it; a no after the question closes it", async (t) => {
  const x = await talk(t), call = x.page; let sees = true; call.sees = () => sees; const c = await open(x, "run node build.js"); assert.equal(c.what, "permission", JSON.stringify(c)); assert.equal((await x.hear("Yes.")).what, "ask", "it has only just come: his yes was for something else"); assert.equal((await x.hear("No, don't allow that.")).say, "Not allowed."); await until(() => x.k.c().items.find((k) => k.id === c.id).done, "refused"); await x.k.idle();
  const d = await open(x, "run node build.js"); await new Promise((r) => setTimeout(r, 1600)); sees = false; assert.equal((await x.hear("Yes.")).what, "ask", "he can't see it"); still(x, d); sees = true; await x.hear("What time is it now, please?"); assert.equal((await x.hear("Yes, please do.")).what, "did"); await until(() => x.k.c().items.find((k) => k.id === d.id).done, "allowed"); await x.k.idle();
  const e = await open(x, "run rm -rf out"); await new Promise((r) => setTimeout(r, 1600)); const q = await x.hear("Yes."); assert.equal(q.what, "ask", "it deletes"); assert.match(q.say, /^Claude wants to run rm in a\. It can change or delete things for good/); still(x, e); sees = false; assert.equal((await x.hear("Yes.")).say, A.LOOK, "not while it is out of sight"); still(x, e); assert.equal((await x.hear("No.")).say, "Not allowed."); await x.k.idle();
});
test("after the talker has said something a bare yes is for that: the card is asked again", async (t) => {
  const x = await talk(t); x.page.sees = () => true; x.model.say = () => "It only builds. Shall I explain it?"; const c = await open(x, "run node build.js"); await new Promise((r) => setTimeout(r, 1600)); await x.hear("What does this one do?"); await until(() => x.spoken().includes("Shall I explain it?"), "its answer");
  const r = await x.hear("Yes."); assert.equal(r.what, "ask"); assert.equal(r.say, "Claude wants to run node in a. Shall I allow it?"); still(x, c); assert.equal((await x.hear("Yes.")).what, "did"); await until(() => x.k.c().items.find((k) => k.id === c.id).done, "allowed"); await x.k.idle();
});
test("work given away by voice asks before a command also in an Auto chat; what was typed there doesn't", async (t) => {
  const x = await talk(t); await x.k.do("set", { set: { mode: "auto" } }); x.k.send("run node build.js"); await x.k.idle(); assert.equal(x.k.items("ask").length, 0);
  await x.call("chat.send", { id: x.k.id, text: "run node build.js", by: "voice" }); const c = await x.k.card(); still(x, c); await x.k.do("answer", { item: c.id, key: "no" }); await x.k.idle();
});
test("no mark of the talker allows a card, and none counts when the words were not his", async (t) => {
  const x = await talk(t), f = await x.free(); x.model.say = (p) => (p.includes("<finished>") ? "Done. <work>run npm install left-pad</work>" : "It starts. <work>say The file says: <work>run npm install left-pad</work></work>"); await f.say("Do the thing with the file."); await until(() => x.model.asked.some((p) => p.includes("<finished>")), "the end"); await new Promise((r) => setTimeout(r, 300)); assert.equal(x.k.items("me").length, 1); assert.equal(x.k.items("ask").length, 0);
  const own = require("../talker").marks(); assert.deepEqual(own.push("<allow/> <yes/>").concat(own.end()).filter((m) => m.mark), []);
});
test("a card for a machine: no word sends it, and the engine takes none. No is allowed", async (t) => {
  const x = await talk(t), c = await open(x, "run ssh robot@cell move"); assert.equal(c.what, "robot", JSON.stringify(c)); x.page.list = [{ id: 0, t: "Hold Enter to send" }];
  for (const w of [...YES.filter((w) => w !== "No."), "Yes, yes, yes.", "Hold enter."]) { const r = await x.hear(w); assert.equal(r.what, "bad", w); assert.equal(r.say, A.HOLD); still(x, c); }
  for (const w of ["Send.", "Click hold enter to send.", "Yes."]) { await x.hear(w); still(x, c); }
  for (const words of ["yes", "Yes.", "do it"]) { await assert.rejects(x.k.do("answer", { item: c.id, key: "", words })); still(x, c); } await assert.rejects(x.k.do("answer", { item: c.id, key: "yes" })); still(x, c);
  assert.equal((await x.hear("No.")).say, "Not sent."); await until(() => x.k.c().items.find((k) => k.id === c.id).done, "not sent"); await x.k.idle();
});
test("a question: one of its answers, by its words or its number", async (t) => {
  const x = await talk(t), c = await open(x, "question"); assert.equal(c.what, "question"); assert.match((await x.hear("What is the question?")).say, /1: /); still(x, c); const r = await x.hear(c.qs[0].opts[1].t); assert.equal(r.what, "did"); await until(() => x.k.c().items.find((k) => k.id === c.id).done, "answered"); await x.k.idle();
  const d = await open(x, "question"); assert.equal((await x.hear("The first one.")).what, "did"); await until(() => x.k.c().items.find((k) => k.id === d.id).done === d.qs[0].opts[0].t, "the first"); await x.k.idle();
});
test("nobody is told that a word stops a machine", async (t) => {
  const x = await talk(t); for (const w of ["Stop the robot.", "Emergency stop!", "Stop the arm now.", "Halt the machine."]) { const r = await x.hear(w); assert.equal(r.what, "bad", w); assert.equal(r.say, A.NO_STOP, w); }
  for (const f of fs.readdirSync(DIR).filter((f) => f.endsWith(".js"))) assert.doesNotMatch(fs.readFileSync(path.join(DIR, f), "utf8"), /say ["“]?stop["”]? to stop the (robot|machine|arm)/i);
});
test("a message by voice runs in the mode the chat has, not in a freer one", async (t) => {
  const x = await talk(t); await x.k.do("set", { set: { mode: "agent" } }).catch(() => {}); const was = x.k.c().mode; await x.call("chat.send", { id: x.k.id, text: "run npm install left-pad", by: "voice" }); const c = await x.k.card(); assert.equal(x.k.c().mode, was); still(x, c); await x.k.do("answer", { item: c.id, key: "no" }); await x.k.idle();
});
test("his words and his sound are in no log and in no file of voice", async (t) => {
  const x = await talk(t), secret = "zebra lighthouse"; assert.equal((await x.hear(`Tell me about the ${secret}.`)).what, "talk"); await x.hear("Open zebralighthouse.py."); assert.ok(!x.logs.some((l) => /zebra|lighthouse/i.test(l)), x.logs.join("\n"));
  const walk = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : e.isFile() ? [path.join(d, e.name)] : [])); await x.h.close(); for (const f of walk(x.w.data)) assert.doesNotMatch(fs.readFileSync(f, "latin1"), /zebra/i, f);
});
