// A host in its own process, for the test that kills it in the middle of an answer.
const { createHost } = require("../../host"), { FAKE } = require("./help"), [, , data, fake, dirs] = process.argv;
createHost({ data, log: (l) => process.stderr.write(l + "\n"), options: { claude: { bin: FAKE, env: { FAKE_DIR: fake }, title: false, beat: 100 } } }).then(async (h) => {
  const project = (await h.handlers["project.add"]({ folders: dirs.split(","), name: "P" })).id; await h.handlers["project.trust"]({ id: project, yes: true }); const { id } = await h.handlers["chat.new"]({ project });
  process.on("message", async ({ name, args }) => { try { process.send({ ok: true, v: (await h.handlers[name]({ id, ...args })) || {}, chat: h.ctx.chats.get(id) }); } catch (e) { process.send({ ok: false, t: e.message, chat: h.ctx.chats.get(id) }); } }); process.send({ id });
});
