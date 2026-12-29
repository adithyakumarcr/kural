// The other computer a chat works on: the whole table of policy/computer.js, and the chat with the real tools, the real cards and a stand-in ssh.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), H = require("./help"), { decide } = require("../policy/permission-policy");
const FAKE = path.join(__dirname, "../../devices/test/fake-ssh.js"), it = (moves, more) => ({ id: "d-1", name: "cell-robot", moves, ...more }), ask = (tool, input, mode, computer, more) => decide({ tool: `mcp__device__${tool}`, input, mode, plain: true, computer, cwd: "/w", writeRoots: ["/w"], readRoots: ["/w"], allowAll: ["command", "web", "connector:device"], ...more });
const word = (v) => (v.deny ? "refused" : v.allow ? "runs" : v.remote ? "held" : v.once ? "once" : "card");

test("what may run on another computer: the whole table", () => {
  const T = [["run_command", { command: "ls" }], ["write_file", { path: "/etc/x", content: "1" }], ["read_file", { path: "/var/log/syslog" }], ["list_dir", {}]], all = (c) => Object.fromEntries(["agent", "auto", "plan", "ask"].map((m) => [m, T.map(([t, i]) => word(ask(t, i, m, c))).join(" ")]));
  assert.deepEqual(all(it(true)), { agent: "held held card card", auto: "held held card card", plan: "held held card card", ask: "refused refused card card" });
  assert.deepEqual(all(it(false)), { agent: "card card once once", auto: "runs runs runs runs", plan: "card card once once", ask: "refused refused once once" });
  assert.deepEqual(all(it(false, { read: true })), { agent: "card card runs runs", auto: "runs runs runs runs", plan: "card card runs runs", ask: "refused refused runs runs" }); assert.deepEqual(all(it(true, { read: true })), all(it(true)), "a yes for reading says nothing once something can move");
  assert.deepEqual(all(it(undefined)), all(it(true)), "not said: it can move"); for (const m of ["agent", "auto", "plan"]) assert.equal(word(ask("run_command", { command: "ls" }, m, null)), "refused");
});
test("device files are commands, secret files have a card each time, a dangerous command says so", () => {
  for (const p of ["/dev/ttyUSB0", "../../dev/ttyACM0", "/tmp/../dev/x", "/proc/self/root/dev/x"]) { assert.equal(word(ask("read_file", { path: p }, "auto", it(true))), "held", p); assert.equal(word(ask("read_file", { path: p }, "plan", it(true))), "held", p); } assert.equal(word(ask("read_file", { path: "/home/pi/develop/x" }, "auto", it(true))), "card");
  assert.equal(word(ask("read_file", { path: "~/.ssh/id_ed25519" }, "agent", it(false, { read: true }))), "card"); assert.match(ask("run_command", { command: "sudo rm -rf /" }, "agent", it(true)).risky.why, /can move something\. .+/); assert.ok(ask("run_command", { command: "sudo rm -rf /" }, "agent", it(false)).risky.why);
  // an ordinary ssh stays what it was
  assert.equal(word(decide({ tool: "Bash", input: { command: "ssh cell-robot ls" }, mode: "auto", plain: true, cwd: "/w", computer: it(false) })), "held");
});

async function there(t, moves) {
  const w = H.place(t), home = path.join(w.base, "home"); fs.mkdirSync(home); process.env.FAKE_SSH_HOME = home; process.env.KURAL_TEST_SSH = FAKE; const x = await H.make(t, { w }); const { print } = await x.call("device.look", { host: "cell" }), { id } = await x.call("device.add", { name: "cell-robot", host: "cell", user: "pi", password: "secret", print, moves }); await x.k.do("set", { set: { device: id } }); return { ...x, home, dev: id };
}
const D = (tool, input) => `device ${tool} ${JSON.stringify(input)}`, WIN = { skip: process.platform === "win32" && "the stand-in is a script" };

test("it can move: the held key for a command and a write, also in Auto; words, a click and an old yes send nothing", WIN, async (t) => {
  const x = await there(t, true), { k } = x; await k.do("set", { set: { mode: "auto" } }); await k.send(D("run_command", { command: "echo moved > arm; echo ok" })); let c = await k.card(); assert.equal(c.what, "robot"); assert.equal(c.t, "Send this to cell-robot?"); assert.equal(c.code, "echo moved > arm; echo ok"); assert.deepEqual(c.buttons.map((b) => b[1]), ["yes", "no"]);
  for (const a of [{ key: "yes" }, { key: "yes", words: "yes" }, { key: "yes", words: "yes", held: true }, { key: "always", held: true }]) await assert.rejects(async () => k.do("answer", { item: c.id, ...a })); assert.ok(!fs.existsSync(path.join(x.home, "arm"))); await k.do("answer", { item: c.id, key: "yes", held: true }); await k.idle(); assert.equal(fs.readFileSync(path.join(x.home, "arm"), "utf8"), "moved\n");
  const term = k.last("term"); assert.deepEqual([term.repo, term.state, term.out], ["cell-robot", "ok", ["ok"]]); assert.ok(k.items("line").some((l) => /^Sent to cell-robot at \d\d:\d\d: `echo moved/.test(l.t)));
  // the next one asks again, a no stays a no, and reading is an ordinary card
  await k.send(D("write_file", { path: "~/plan.txt", content: "a\nb" })); c = await k.card(); assert.equal(c.what, "robot"); assert.match(c.t, /Write `~\/plan\.txt` on cell-robot/); await k.do("answer", { item: c.id, key: "no" }); await k.idle(); assert.ok(!fs.existsSync(path.join(x.home, "plan.txt")));
  await k.send(D("read_file", { path: "arm" })); c = await k.card(); assert.equal(c.what, "permission"); assert.deepEqual(c.buttons.map((b) => b[1]), ["yes", "no"]); await k.do("answer", { item: c.id, key: "yes" }); await k.idle(); assert.match(x.log().filter((l) => l.device).at(-1).device, /moved/);
  await k.do("set", { set: { mode: "plan" } }); await k.send(D("run_command", { command: "echo no > arm" })); c = await k.card(); assert.equal(c.what, "robot", "Plan: the held key as in Agent"); await k.do("answer", { item: c.id, key: "no" }); await k.idle(); assert.equal(fs.readFileSync(path.join(x.home, "arm"), "utf8"), "moved\n");
  assert.ok(x.log().filter((l) => l.start).every((l) => !JSON.stringify(l.start).includes("TOKEN")), "the token is in no command line"); // another computer answers there now: nothing was sent, and the chat doesn't say it was
  await k.do("set", { set: { mode: "agent" } }); fs.writeFileSync(path.join(x.home, "hostkey"), "other"); await k.send(D("run_command", { command: "echo bad > arm" })); c = await k.card(); await k.do("answer", { item: c.id, key: "yes", held: true }); await k.idle(); assert.equal(fs.readFileSync(path.join(x.home, "arm"), "utf8"), "moved\n"); assert.equal(k.last("line").t, "Not sent: cell-robot was not reached."); assert.match(k.last("term").why, /looks like a different PC/);
  assert.match(x.got()[0], /lets you work on the remote PC "cell-robot"[^]*holds a key/);
});
test("nothing can move: Agent asks each time, reading once, Auto runs; turned on again under an open card, a yes sends nothing", WIN, async (t) => {
  const x = await there(t, false), { k } = x; await k.send(`${D("read_file", { path: ".ssh/x" })};;${D("list_dir", { path: "." })};;${D("read_file", { path: "log.jsonl" })}`); let c = await k.card(); assert.match(c.t, /Read `\.ssh\/x`/); await k.do("answer", { item: c.id, key: "no" }); c = await k.card(); assert.equal(c.t, "Read files on cell-robot?"); await k.do("answer", { item: c.id, key: "always" }); await k.idle(); assert.equal(k.items("ask").length, 2);
  await k.send(D("run_command", { command: "echo 1 > a; exit 2" })); c = await k.card(); assert.equal(c.what, "permission"); await k.do("answer", { item: c.id, key: "yes" }); await k.idle(); assert.deepEqual([k.last("term").state, k.last("term").why], ["err", "Exit code 2"]);
  await k.do("set", { set: { mode: "auto" } }); const n = k.items("ask").length; await k.say(D("run_command", { command: "echo 2 > a" })); assert.equal(k.items("ask").length, n); assert.equal(fs.readFileSync(path.join(x.home, "a"), "utf8"), "2\n");
  await k.do("set", { set: { mode: "agent" } }); await k.send(D("run_command", { command: "echo 3 > a" })); c = await k.card(); await x.call("device.set", { id: x.dev, set: { moves: true } }); await assert.rejects(async () => k.do("answer", { item: c.id, key: "yes" })); await H.until(() => k.items("ask").at(-1).what === "robot" && !k.items("ask").at(-1).off); await k.do("answer", { item: k.items("ask").at(-1).id, key: "no" }); await k.idle(); assert.equal(fs.readFileSync(path.join(x.home, "a"), "utf8"), "2\n");
});
test("Stop and the chip end what runs there; without the chip there are no tools; a removed computer leaves the chat", WIN, async (t) => {
  const x = await there(t, false), { k } = x, pid = path.join(x.home, "pid"), up = () => { try { process.kill(+fs.readFileSync(pid, "utf8"), 0); return true; } catch { return false; } }, slow = D("run_command", { command: "echo $$ > pid; sleep 60" }), runs = () => H.until(() => fs.existsSync(pid) && fs.readFileSync(pid, "utf8").trim() && up(), `the command ${JSON.stringify([k.c().items.slice(-3), x.log().slice(-2), x.logs.slice(-6)])}`); await k.do("set", { set: { mode: "auto" } });
  await k.send(slow); await runs(); await k.do("stop", {}); await H.until(() => !up(), "its end"); assert.equal(k.last("term").state, "stopped"); assert.equal(k.c().status, "idle"); fs.rmSync(pid);
  await k.send(slow); await runs(); await k.do("set", { set: { device: "" } }); await H.until(() => !up(), "its end"); await k.idle(); await k.say(D("run_command", { command: "echo 9 > a" })); assert.ok(!fs.existsSync(path.join(x.home, "a"))); assert.match(x.got().at(-1), /its tools are gone/); assert.deepEqual(x.starts().at(-1).mcp, ["kural"]);
  await assert.rejects(async () => k.do("set", { set: { device: "d-none" } })); await k.do("set", { set: { device: x.dev } }); await x.call("device.remove", { id: x.dev }); assert.equal(k.c().device, "");
});
test("a computer that is taken out while its card waits: one line says so, the AI hears why, nothing goes there", WIN, async (t) => {
  const x = await there(t, true), { k } = x; await k.send(D("run_command", { command: "echo 1 > a" })); const c = await k.card(); await x.call("device.remove", { id: x.dev }); await k.idle(); assert.ok(k.items("ask").find((i) => i.id === c.id).off); assert.ok(!fs.existsSync(path.join(x.home, "a")));
  assert.deepEqual(k.items("line").map((l) => l.t), ["Not done: this chat doesn’t work on cell-robot any more."]); assert.match(JSON.stringify(x.log()), /took cell-robot out of this chat/);
});
test("in a folder he doesn't trust only Kural's own server is there", WIN, async (t) => {
  const w = H.place(t), home = path.join(w.base, "home"); fs.mkdirSync(home); process.env.FAKE_SSH_HOME = home; process.env.KURAL_TEST_SSH = FAKE; const x = await H.make(t, { w, trust: false }), { print } = await x.call("device.look", { host: "cell" }), { id } = await x.call("device.add", { name: "pi", host: "cell", user: "pi", password: "secret", print, moves: false }); await x.k.do("set", { set: { device: id, mode: "auto" } }); await x.k.say(D("run_command", { command: "echo 1 > a" }));
  const s = x.starts().at(-1).start; assert.ok(s.includes("--strict-mcp-config")); assert.equal(s.filter((a) => a === "--mcp-config").length, 1); assert.deepEqual(x.starts().at(-1).mcp, ["device", "kural"]); assert.equal(fs.readFileSync(path.join(home, "a"), "utf8"), "1\n");
});
