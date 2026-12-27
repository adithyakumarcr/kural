// Other computers over SSH, against the stand-in ssh. (test/devices.test.js of 1.x is where most of this comes from.)
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), net = require("net"), { spawn } = require("child_process");
const { address, explain } = require("../ssh"), { desktop, programs } = require("../desktop"), { createHost } = require("../../host"), FAKE = path.join(__dirname, "fake-ssh.js");
const wait = (ms) => new Promise((r) => setTimeout(r, ms)), bad = (why) => (e) => (assert.equal(e.why, why, e.message), true);
async function make(t, more = {}) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), "kural dev ")), home = path.join(base, "home"); fs.mkdirSync(home); process.env.FAKE_SSH_HOME = home; const logs = [], sent = [], out = [];
  const open = () => createHost({ data: path.join(base, "da ta"), areas: ["projects", "devices"], log: (l) => logs.push(l), options: { devices: { bin: FAKE, ...more } } }); let h = await open(); t.after(async () => { await h.close(); fs.rmSync(base, { recursive: true, force: true }); });
  const x = { base, home, logs, out, sent, get h() { return h; }, do: (n, a) => h.handlers[`device.${n}`](a), S: () => h.ctx.S.devices, log: () => fs.readFileSync(path.join(home, "log.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)), again: async () => { await h.close(); h = await open(); } };
  x.add = async (o = {}) => { const { print } = await x.do("look", { host: "cell.local" }); return (await x.do("add", { name: "cell-robot", host: "cell.local", user: "pi", password: "secret", print, moves: true, ...o })).id; }; return x;
}
const DAY = { skip: process.platform === "win32" && "the stand-in is a script" };

test("an address with everything in it is taken apart, and nothing in it can be an option of ssh", () => {
  assert.deepEqual(address({ host: " pi@rpi.local:2222 " }), { host: "rpi.local", port: 2222, user: "pi", bad: "" }); assert.equal(address({ host: "[fe80::1%eth0]:23", user: "a" }).host, "fe80::1%eth0"); assert.equal(address({ host: "fe80::1" }).port, 22);
  for (const host of ["-oProxyCommand=x", "a b", "a;b", "$(x)", "", "a`b`", "a/b"]) assert.ok(address({ host }).bad, host); for (const user of ["-l", "a b", "a;b", "a@b"]) assert.ok(address({ host: "a", user }).bad, user); assert.ok(address({ host: "a", port: 70000 }).bad);
});
test("ssh's errors in plain words", () => {
  const s = (stderr, o) => explain({ stderr, ...o }); assert.equal(s("x: Permission denied (password).", { pw: true }).t, "The password or the user name is wrong."); assert.equal(s("x: Permission denied (publickey).").state, "setup"); assert.match(s("Connection refused").t, /SSH is not on/); assert.match(s("Could not resolve hostname x").t, /no computer with this name/); assert.match(s("", { timedOut: true }).t, /doesn’t answer/); assert.equal(s("Host key verification failed.").state, "changed");
});
test("the fingerprint comes first: without it, or with another one, no password leaves", DAY, async (t) => {
  const x = await make(t), a = { name: "cell-robot", host: "cell.local", user: "pi", password: "secret", moves: true }, l = await x.do("look", { host: "cell.local" }); assert.match(l.print, /^SHA256:[A-Za-z0-9+/]{43}$/);
  await assert.rejects(x.do("add", a), bad("look")); fs.writeFileSync(path.join(x.home, "hostkey"), "somebody else"); await assert.rejects(x.do("add", { ...a, print: l.print }), bad("changed")); assert.ok(!fs.existsSync(path.join(x.home, "log.jsonl")), "no login was tried at all"); assert.deepEqual(x.S(), []); assert.deepEqual(fs.readdirSync(path.join(x.base, "da ta/ssh/known")), []);
});
test("the password is used once and is nowhere afterwards; then the key works, also after a new start", DAY, async (t) => {
  const x = await make(t); await assert.rejects(x.add({ password: "nope" }), (e) => /password or the user name is wrong/.test(e.message)); assert.deepEqual(x.S(), []); assert.deepEqual(fs.readdirSync(path.join(x.base, "da ta/ssh/known")), []);
  const id = await x.add(); assert.deepEqual({ ...x.S()[0], at: 0, t: "" }, { id, name: "cell-robot", host: "cell.local", port: 22, user: "pi", moves: true, state: "ok", t: "", at: 0 }); assert.equal(fs.readFileSync(path.join(x.home, ".ssh/authorized_keys"), "utf8").trim().split("\n").length, 1);
  assert.equal(x.log().filter((l) => l.password).length, 2); assert.ok(!JSON.stringify(x.log()).includes("secret")); const all = (d) => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? all(path.join(d, e.name)) : e.isFile() ? [fs.readFileSync(path.join(d, e.name), "utf8")] : [])); assert.ok(!all(path.join(x.base, "da ta")).join("\n").includes("secret")); assert.ok(!x.logs.join("\n").includes("secret"));
  assert.equal(fs.statSync(path.join(x.base, "da ta/ssh/id_ed25519")).mode & 0o77, 0); await assert.rejects(x.add(), /already a computer/);
  await x.again(); assert.equal(x.S()[0].state, ""); await x.do("check", { id }); assert.equal(x.S()[0].state, "ok"); await x.do("set", { id, set: { moves: false, name: "Pi" } }); assert.equal(x.S()[0].name, "Pi"); await assert.rejects(async () => x.do("set", { id, set: { host: "x" } }), bad("wrong"));
});
test("no password: a key of his own, else it says so. Clear words for the rest", DAY, async (t) => {
  const x = await make(t), l = await x.do("look", { host: "cell.local" }), a = { name: "a", host: "cell.local", user: "pi", print: l.print, moves: false }; await assert.rejects(x.do("add", a), /None of your own SSH keys/); fs.writeFileSync(path.join(x.home, "ownkey"), "x"); await x.do("add", a); assert.equal(x.S()[0].state, "ok"); assert.ok(!x.h.ctx.areas.devices.ssh.args(x.h.ctx.areas.devices.get(x.S()[0].id)).includes("-i"));
  for (const [host, re] of [["nowhere", /no computer with this name/], ["refused", /SSH is not on/], ["silent", /doesn’t answer/]]) await assert.rejects(x.do("look", { host }), re);
});
test("another computer at the address: nothing is sent, until he forgets the old one and sees the new fingerprint", DAY, async (t) => {
  const x = await make(t), id = await x.add(); fs.writeFileSync(path.join(x.home, "hostkey"), "new"); fs.rmSync(path.join(x.home, ".ssh"), { recursive: true }); await x.do("check", { id }); assert.equal(x.S()[0].state, "changed"); const l = await x.do("look", { host: "cell.local" });
  await assert.rejects(x.do("setUp", { id, password: "secret", print: l.print }), bad("changed")); await x.do("forget", { id }); assert.equal(x.S()[0].state, "setup"); await assert.rejects(x.do("setUp", { id, password: "secret" }), bad("look")); await x.do("setUp", { id, password: "secret", print: l.print }); assert.equal(x.S()[0].state, "ok");
  await x.do("remove", { id }); assert.equal(fs.readFileSync(path.join(x.home, ".ssh/authorized_keys"), "utf8"), ""); assert.deepEqual(x.S(), []);
});
test("a terminal on it: in the open project, with the amber sentence; without a project it says so", DAY, async (t) => {
  const x = await make(t), id = await x.add(); await assert.rejects(async () => x.do("terminal", { id }), /Open a project first/); const d = path.join(x.base, "p"); fs.mkdirSync(d); const p = (await x.h.handlers["project.add"]({ folders: [d], name: "P" })).id, b = x.h.ctx.areas.projects.bridge, sent = []; b.send = (...a) => (sent.push(a), true);
  await x.do("terminal", { id, project: p }); const [to, name, a] = sent.at(-1); assert.deepEqual([to, name, a.name, a.moves], [p, "shell", "cell-robot", true]); assert.equal(a.args.at(-1), "pi@cell.local"); assert.ok(a.args.includes("-t")); assert.ok(!JSON.stringify(a).includes("secret"));
  const { BRIDGE_DOWN, check } = require("../../../protocol/messages.mjs"); assert.equal(check(BRIDGE_DOWN, "shell", a), "");
});
test("the tools: nothing without his yes for exactly this call, once; and they end with the chat", DAY, async (t) => {
  const x = await make(t), id = await x.add(), yes = [], done = []; const d = await x.h.ctx.areas.devices.open({ device: id, name: "cell-robot", may: (tool, a) => (yes.length ? yes.shift() : null), done: (k, r) => done.push([k, r]) }), s = d.servers.device; assert.ok(!JSON.stringify(s.args).includes(s.env.KURAL_DEVICE_TOKEN));
  const p = spawn(s.command, s.args, { env: { ...process.env, ...s.env } }); t.after(() => p.kill()); let b = "", n = 0; const open = new Map(); p.stdout.on("data", (c) => { b += c; let i; while ((i = b.indexOf("\n")) >= 0) { const m = JSON.parse(b.slice(0, i)); b = b.slice(i + 1); open.get(m.id)?.(m.result); } }); const ask = (method, params) => new Promise((ok) => { open.set(++n, ok); p.stdin.write(JSON.stringify({ jsonrpc: "2.0", id: n, method, params }) + "\n"); }), tool = async (name, a) => { const r = await ask("tools/call", { name, arguments: a }); return { t: r.content[0].text, bad: r.isError }; };
  assert.deepEqual((await ask("tools/list")).tools.map((y) => y.name), ["run_command", "read_file", "write_file", "list_dir"]); assert.match((await tool("run_command", { command: "echo hi" })).t, /has not allowed/); yes.push("1"); assert.match((await tool("run_command", { command: "echo hi; exit 3" })).t, /Exit code 3[^]*hi/); assert.equal(done[0][1].why, "Exit code 3");
  yes.push("2", "3", "4"); assert.match((await tool("write_file", { path: "~/a b/it's $x.txt", content: "one\ntwo" })).t, /Wrote/); assert.equal((await tool("read_file", { path: "a b/it's $x.txt" })).t, "one\ntwo"); assert.match((await tool("list_dir", { path: "a b" })).t, /it's \$x/);
  // his Stop, or the chip that goes: what runs there ends there, too, also a program that says nothing
  yes.push("5"); const slow = tool("run_command", { command: "echo $$ > pid; sleep 60" }), pid = path.join(x.home, "pid"); while (!fs.existsSync(pid) || !fs.readFileSync(pid, "utf8").trim()) await wait(20); const up = () => { try { process.kill(+fs.readFileSync(pid, "utf8"), 0); return true; } catch { return false; } }; assert.ok(up()); d.end(); assert.match((await slow).t, /Stopped/); for (let i = 0; i < 100 && up(); i++) await wait(30); assert.ok(!up(), "it ended there"); yes.push("6"); assert.match((await tool("read_file", { path: "pid" })).t, /does not work on that computer/);
});
test("Desktop: only what this computer has, and only an address as an argument", DAY, async (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "kural-desk-")), srv = net.createServer((c) => c.end()); await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); t.after(() => { srv.close(); fs.rmSync(d, { recursive: true, force: true }); }); const open = srv.address().port, dead = 42999, dev = { name: "lab-pc", host: "127.0.0.1", user: "pi" }, ports = { rdp: open, vnc: dead };
  assert.equal((await desktop(dev, { dirs: [d], ports })).why, "none"); const put = (n, t) => { fs.writeFileSync(path.join(d, n), `#!/bin/sh\n${t}\n`); fs.chmodSync(path.join(d, n), 0o755); }; put("vncviewer", "exit 0"); assert.equal((await desktop(dev, { dirs: [d], ports })).why, "none"); put("remmina", `for a; do echo "$a"; done > ${d}/said`);
  assert.deepEqual(await desktop(dev, { dirs: [d], ports }), { program: "remmina", kind: "rdp" }); assert.equal(fs.readFileSync(path.join(d, "said"), "utf8"), `-c\nrdp://pi@127.0.0.1:${open}\n`); assert.equal((await desktop(dev, { dirs: [d], ports: { rdp: dead, vnc: dead } })).why, "closed"); put("remmina", "exit 4"); assert.equal((await desktop(dev, { dirs: [d], ports })).why, "program"); assert.equal((await desktop({ ...dev, host: "-x" }, { dirs: [d], ports })).why, "wrong"); assert.equal(programs([d]).length, 2);
});
test("on a Mac: Windows App for RDP when it is there, no apt, and the network permission of macOS is named", () => {
  const { others } = require("../desktop"), d = { host: "10.0.0.5", user: "a b" }, has = (n) => others("darwin", (f) => f === `/Applications/${n}.app`), rdp = has("Windows App").find((x) => x.k.includes("rdp"));
  assert.deepEqual([rdp.f, ...rdp.a(d, 3389)], ["/usr/bin/open", "rdp://full%20address=s:10.0.0.5:3389&username=s:a%20b"]); assert.equal(has("Microsoft Remote Desktop").length, 2); assert.deepEqual(has("Other").map((x) => x.k), [["vnc"]]); assert.deepEqual(others("linux"), []);
  const off = { stderr: "ssh: connect to host x port 22: No route to host" }; assert.match(explain(off, "darwin").t, /Local Network\.$/); assert.doesNotMatch(explain(off, "linux").t, /Local Network/);
});
test("from Kural 1.x: they need their password once, and come only once", DAY, async (t) => {
  const x = await make(t), l = [{ name: "rpi", host: "10.0.0.5", port: 22, user: "pi" }, { name: "-", host: "-x", user: "a" }]; assert.equal(x.h.ctx.areas.devices.bring(l), 1); assert.equal(x.h.ctx.areas.devices.bring(l), 0); assert.deepEqual([x.S()[0].state, x.S()[0].moves], ["setup", true]); await x.do("check", { id: x.S()[0].id }); assert.equal(x.S()[0].state, "setup");
});
