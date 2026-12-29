// The folder of a chat for what the AI only makes to show: never in a repository, free to write in, and it goes with the chat.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { make } = require("./help"), { decide } = require("../policy/permission-policy");
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==", at = (ctx, id) => path.join(ctx.data, "chats", id, "made");

test("a picture is made in the chat's own folder without a question, shown by its name, in no list of changes; a copy has its own; it goes and comes back with the chat", async (t) => {
  const { k, ctx, call, chat, w } = await make(t, { real: true }), dir = at(ctx, k.id), show = (id, p = "power.png") => call("chat.picture", { id, path: p });
  await k.say(`write ${path.join(dir, "draw.py")} print(1)`); assert.equal(k.items("ask").length, 0); assert.ok(fs.existsSync(path.join(dir, "draw.py"))); assert.equal(k.items("files").length, 0); assert.equal(k.c().did, 0);
  fs.writeFileSync(path.join(dir, "power.png"), Buffer.from(PNG, "base64")); assert.match((await show(k.id)).url, /^data:image\/png/); assert.match((await show(k.id, path.join(dir, "power.png"))).url, /^data:image\/png/); assert.deepEqual(fs.readdirSync(w.a).filter((f) => /png|draw/.test(f)), []);
  const f = (await k.do("fork", {})).id; assert.ok(fs.existsSync(path.join(at(ctx, f), "power.png")));
  await k.do("delete"); assert.ok(!fs.existsSync(dir)); assert.match((await show(f, path.join(dir, "power.png"))).url, /^data:image\/png/); await k.do("undelete"); assert.match((await show(k.id)).url, /^data:image\/png/);
  await chat(f).do("delete"); assert.ok(!fs.existsSync(at(ctx, f)));
});
test("a picture from the temporary folder of its program stays when that one is gone", async (t) => {
  const { k, ctx, call } = await make(t); await k.say("say hi"); const x = ctx.areas.claude.chat(k.id), tmp = x.p.o.tmp, p = path.join(tmp, "plot.png"); fs.writeFileSync(p, Buffer.from(PNG, "base64")); assert.match((await call("chat.picture", { id: k.id, path: p })).url, /^data:/);
  const two = path.join(tmp, "two/plot.png"), svg = (n) => `<svg xmlns="http://www.w3.org/2000/svg"><!--${n}--></svg>`, see = async (p) => Buffer.from((await call("chat.picture", { id: k.id, path: p })).url.split(",")[1], "base64").toString(); fs.rmSync(p); assert.match((await call("chat.picture", { id: k.id, path: p })).url, /^data:/);
  // drawn again, the newer one stays; another one of the same name is another picture
  const q = path.join(tmp, "a.svg"), r = path.join(tmp, "two/a.svg"); fs.mkdirSync(path.dirname(two)); for (const [f, n] of [[q, 1], [r, 2], [q, 3]]) { fs.writeFileSync(f, svg(n)); await see(f); } fs.rmSync(q); fs.rmSync(r); assert.match(await see(q), /<!--3-->/); assert.match(await see(r), /<!--2-->/); assert.equal((await call("chat.picture", { id: k.id, path: q })).name, "a.svg");
});
test("its name alone means the one it made, also when the repository has one of that name", async (t) => {
  const { k, ctx, call, w } = await make(t); await k.say("say hi"); fs.writeFileSync(path.join(w.a, "arch.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><!--old--></svg>'); fs.writeFileSync(path.join(at(ctx, k.id), "arch.svg"), '<svg xmlns="http://www.w3.org/2000/svg"><!--new--></svg>');
  const see = async (p) => Buffer.from((await call("chat.picture", { id: k.id, path: p })).url.split(",")[1], "base64").toString(); assert.match(await see("arch.svg"), /new/); assert.match(await see("a/arch.svg"), /old/);
});
test("a link in the place of the folder opens nothing, and is gone with the next start", { skip: process.platform === "win32" }, async (t) => {
  const { k, ctx, w } = await make(t); await k.say("say hi"); const x = ctx.areas.claude.chat(k.id), d = at(ctx, k.id), away = path.join(w.base, "away"), writes = (f) => x.judge("Write", { file_path: f, content: "x" }, w.a); fs.mkdirSync(away); assert.ok(writes(path.join(d, "x.txt")).allow);
  fs.rmdirSync(d); fs.symlinkSync(away, d); assert.ok(!writes(path.join(d, "x.txt")).allow); assert.ok(!writes(path.join(away, "x.txt")).allow); require("../added").ready(ctx.data, k.id); assert.ok(fs.lstatSync(d).isDirectory()); assert.ok(fs.existsSync(away)); assert.ok(writes(path.join(d, "x.txt")).allow);
});
test("a chat from before hears of its folder once, and not that the project changed", async (t) => {
  const { k, got, ctx } = await make(t); await k.say("say one"); const c = ctx.chats.get(k.id), told = { ...c.claude.told }; delete told.made; ctx.chats.ev(c, { k: "chat", set: { claude: { ...c.claude, told } } }); await k.say("say two"); assert.match(got().at(-1), /Your own folder in this chat: /); assert.doesNotMatch(got().at(-1), /The project changed/); await k.say("say three"); assert.doesNotMatch(got().at(-1), /Your own folder/);
});
test("a copy of the chat has its own pictures from ChatGPT; those of a deleted chat go after 30 days, unless an older copy still shows them", async (t) => {
  const { k, ctx, chat } = await make(t); await k.say("say hi"); const ai = (id) => path.join(ctx.data, "ai", id), put = (id) => { fs.mkdirSync(ai(id), { recursive: true }); const f = path.join(ai(id), "chatgpt-1.png"); fs.writeFileSync(f, Buffer.from(PNG, "base64")); return f; };
  ctx.chats.add(k.c(), { k: "ai", ai: "codex", kind: "picture", q: "a cell", state: "ok", pics: [put(k.id)] }); const f = chat((await k.do("fork", {})).id), mine = f.items("ai")[0].pics[0]; assert.ok(mine.startsWith(ai(f.id) + path.sep)); assert.ok(fs.existsSync(mine));
  const old = chat((await k.do("fork", {})).id); ctx.chats.ev(old.c(), { k: "set", id: old.items("ai")[0].id, set: { pics: [path.join(ai(k.id), "chatgpt-1.png")] } }); ctx.chats.flush(); const late = (id) => fs.writeFileSync(path.join(ctx.data, "deleted", id, "deleted-at"), String(Date.now() - 31 * 864e5));
  await k.do("delete"); late(k.id); ctx.chats.empty(); assert.ok(!fs.existsSync(path.join(ctx.data, "deleted", k.id))); assert.ok(fs.existsSync(ai(k.id)));
  await f.do("delete"); late(f.id); ctx.chats.empty(); assert.ok(!fs.existsSync(ai(f.id)));
});
test("the rules: free in every mode, also in Plan; the chats of others and Kural's own files stay closed", () => {
  const data = path.resolve("/home/mira/.config/Kural 2"), made = path.join(data, "chats/c-1/made"), repo = path.resolve("/home/mira/cell"), base = { plain: true, cwd: repo, repos: [{ id: "cell", dir: repo, access: "edit" }], writeRoots: [repo], readRoots: [repo, made], made, guard: (f) => f.startsWith(data) && !f.startsWith(made), privateFolders: false }, write = (mode, f) => decide({ ...base, mode, tool: "Write", input: { file_path: f } });
  for (const mode of ["agent", "plan", "auto"]) { assert.deepEqual(write(mode, path.join(made, "a.png")), { allow: true }, mode); assert.ok(write(mode, path.join(data, "state.json")).ask || write(mode, path.join(data, "state.json")).deny, mode); }
  assert.ok(write("agent", path.join(data, "chats/c-2/made/a.png")).ask); assert.ok(write("plan", path.join(repo, "a.png")).deny);
  const run = (command) => decide({ ...base, mode: "plan", tool: "Bash", input: { command: command.replace(/\\/g, "/") } }); assert.ok(run(`python3 "${path.join(made, "draw.py")}" > "${path.join(made, "log.txt")}"`).allow); assert.ok(run(`cp "${path.join(made, "a.png")}" a.png`).deny);
});
