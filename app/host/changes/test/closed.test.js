// A closed project with chats that changed something: a start reads nothing in its folders, and when he opens it the chats say what stands there now.
const test = require("node:test"), assert = require("node:assert/strict"), { start, git, T, tmp, fs, path } = require("./kit"), until = async (f) => { for (let i = 0; i < 1500 && !f(); i++) await new Promise((r) => setTimeout(r, 20)); assert.ok(f()); };
test("a closed project with a chat's changes is not read at a start; opened, the chat knows that he committed them", async () => {
  const data = tmp(), top = tmp(), files = { web: { "a.txt": T("one", "two") } }; let w = await start(files, { data, top }); const d = w.dir("web"), id = w.chat("Change it", "please change the number there"); await w.end(id, await w.edit(id, { "web/a.txt": T("one", "TWO") })); assert.equal(w.S.chats[id].did, 1);
  w.h.ctx.set("projects", w.S.projects.map((p) => ({ ...p, lastChat: id }))); await w.H["project.close"]({ id: w.pid }); await w.close(); git(d, "commit", "-qam", "his");
  const looked = [], real = []; for (const [o, l] of [[fs, ["statSync", "readFileSync", "readdirSync", "watch", "openSync"]], [fs.promises, ["stat", "lstat", "readdir", "readFile"]]]) for (const n of l) { const f = o[n]; real.push(() => { o[n] = f; }); o[n] = function (p, ...r) { if (String(p).startsWith(d)) looked.push(`${n} ${p}`); return f.call(this, p, ...r); }; }
  for (let n = -1; n !== looked.length;) { n = looked.length; await new Promise((r) => setTimeout(r, 1000)); } looked.length = 0;      // what the Kural before was still looking at when it closed
  try { w = await start({}, { data, top, trust: false }); await new Promise((r) => setTimeout(r, 500)); assert.deepEqual(looked, []); } finally { for (const f of real) f(); }
  try { await w.H["project.set"]({ id: w.pid, set: { closed: false } }); await until(() => w.S.chats[id].did === 0); } finally { await w.close(); }
});
