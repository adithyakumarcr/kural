const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), { EventEmitter } = require("events"), { MessageChannel } = require("worker_threads");
const { main } = require("../main"), { ask } = require("../../protocol/link.mjs");
// Electron's MessagePortMain gives {data} to its listeners, Node's gives the value itself
const electron = (p) => { const e = new EventEmitter(); e.start = () => p.on("message", (data) => e.emit("message", { data })); e.postMessage = (m) => p.postMessage(m); p.on("close", () => e.emit("close")); return e; };
test("the frame's side: a page that connects early is answered, {quit} ends with {bye}", async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-main-")), parent = new EventEmitter(), got = []; parent.postMessage = (m) => got.push(m); let code = null;
  const up = main(parent, data, (c) => (code = c)), { port1, port2 } = new MessageChannel(); parent.emit("message", { data: { port: "page" }, ports: [electron(port1)] });
  const call = ask({ send: (m) => port2.postMessage(m), on: (f) => port2.on("message", f) }); await up; const r = await call("app.hello"); assert.equal(r.ok, true); assert.equal(typeof r.state.chats, "object");
  parent.emit("message", { data: { quit: true } }); for (let i = 0; i < 100 && code === null; i++) await new Promise((r) => setTimeout(r, 50)); /* (a check that has just begun is ended first) */ assert.deepEqual(got, [{ ready: true }, { working: { run: [], ask: [] } }, { bye: true }]); assert.equal(code, 0); assert.equal(fs.existsSync(path.join(data, "host.lock")), false); port2.close();
});
test("the frame hears which chats work and which wait for him", async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-main-")), parent = new EventEmitter(), got = []; parent.postMessage = (m) => m.working && got.push(m.working); const h = await main(parent, data, () => {}), { id } = h.ctx.chats.create({ project: "p" });
  h.ctx.chats.set(id, { status: "run" }); h.ctx.chats.set(id, { sub: "Reading" }); h.ctx.chats.set(id, { status: "ask" }); h.ctx.chats.set(id, { status: "run" }); h.ctx.chats.remove(id); assert.deepEqual(got, [{ run: [], ask: [] }, { run: [id], ask: [] }, { run: [], ask: [id] }, { run: [id], ask: [] }, { run: [], ask: [] }]);
  parent.emit("message", { data: { quit: true } }); await new Promise((r) => setTimeout(r, 150)); fs.rmSync(data, { recursive: true, force: true });
});
test("it answers the frame's question whether it is stuck, also while it starts", async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-main-")), parent = new EventEmitter(), got = []; parent.postMessage = (m) => got.push(m); const up = main(parent, data, () => {}); parent.emit("message", { data: { ping: 7 } }); assert.deepEqual(got, [{ pong: 7 }]); await up; parent.emit("message", { data: { quit: true } }); await new Promise((r) => setTimeout(r, 150)); fs.rmSync(data, { recursive: true, force: true });
});
test("a full disk at the start is said in plain words", async () => {
  const data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-main-")), parent = new EventEmitter(), got = [], real = fs.writeFileSync; parent.postMessage = (m) => got.push(m); fs.writeFileSync = () => { throw Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC", syscall: "write" }); };
  try { await main(parent, data, () => {}); } finally { fs.writeFileSync = real; } assert.match(got[0].failed, /^The disk is full\. Make some room/); fs.rmSync(data, { recursive: true, force: true });
});
test("the frame hears that something of the chats is only in memory while the disk is full, and when it is written", async () => {
  const { noRoom } = require("../claude/test/help"), data = fs.mkdtempSync(path.join(os.tmpdir(), "kural-main-")), parent = new EventEmitter(), got = [], wait = (ms) => new Promise((r) => setTimeout(r, ms)); parent.postMessage = (m) => m.working && got.push(m.working); const h = await main(parent, data, () => {}), c = h.ctx.chats.create({ project: "p" }); h.ctx.chats.flush();
  const go = noRoom(data); try { assert.throws(() => h.ctx.chats.add(c.id, { k: "me", t: "refused" }, true), { why: "disk" }); await wait(20); assert.equal(got.at(-1).unsaved, undefined, "what was refused is with him"); h.ctx.chats.add(c.id, { k: "ans", t: "The end" }); await wait(20); assert.equal(got.at(-1).unsaved, true); } finally { go(); }
  for (let i = 0; i < 200 && got.at(-1).unsaved; i++) await wait(50); assert.deepEqual(got.at(-1), { run: [], ask: [] }); parent.emit("message", { data: { quit: true } }); await wait(150); fs.rmSync(data, { recursive: true, force: true });
});
