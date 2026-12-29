// The host's side of the AI's browser: tools, questions, whose turn it is, the line in the chat. The frame is a stand-in (./help.js); the program is the fake Claude with the real tool server.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), { browser, until, wait } = require("./help"), HERE = "http://localhost:4000/", WEB = "https://wiki.example/";

test("without a frame there are no such tools", async (t) => {
  const m = await browser(t, { frame: false }); await m.k.say(`${m.use("browser_open", { url: HERE })};;say Done`); assert.match(m.denied()[0], /no browser/); assert.equal(m.item(), undefined); assert.doesNotMatch(m.starts()[0].append || "", /browser_open/);
});
test("a page of this computer: open, look, press. One line, with steps and pictures; what comes from it stays in its tags", async (t) => {
  const m = await browser(t, { mode: "agent" }); m.F.errors = ["ReferenceError: x"]; await m.k.say([m.use("browser_open", { url: HERE }), m.use("browser_look", { find: "Hello" }), m.use("browser_act", { fill: [{ part: 1, value: "hidden words" }], click: "2" }), "say All right"].join(";;"));
  const i = m.item(); assert.equal(m.k.items("page").length, 1); assert.equal(i.state, "done"); assert.equal(i.t, "Used localhost:4000"); assert.deepEqual(i.steps, ["Opens localhost:4000", "Looks for “Hello”", "Fills in “Name”, then clicks “Save”"]); assert.equal(i.n, 3); assert.doesNotMatch(JSON.stringify(m.k.c().items.filter((x) => x.k === "page")), /hidden words/);
  assert.equal(i.pics.length, 2); assert.equal(fs.readFileSync(i.pics[0], "utf8"), "small"); assert.match(m.said()[0], /^<kural_added name="page localhost:4000">\nTitle of localhost:4000 · http:\/\/localhost:4000\/ · 1280 x 800[^]*2 button "Save"[^]*Errors since the last look:\n- ReferenceError: x\n<\/kural_added>$/);
  assert.equal(m.said()[2].match(/<\/kural_added>/g).length, 1); assert.deepEqual(m.F.last("act").yes, { machine: false, submit: true, leave: true, grave: false }); assert.equal(m.k.items("ask").length, 0); await until(() => m.F.names().includes("rest"), "the end"); assert.match(m.starts()[0].append, /browser_open.*without a url/);
});
test("a website is asked once, its yes holds for the chat; what sends is asked each time, what publishes never goes", async (t) => {
  const m = await browser(t, { mode: "agent" }); m.k.send([m.use("browser_open", { url: "wiki.example" }), m.use("browser_open", { url: `${WEB}b` }), m.use("browser_act", { click: 4 }), m.use("browser_act", { click: 5 }), "say End"].join(";;"));
  let c = await m.k.card(); assert.equal(c.t, "Open wiki.example?"); assert.equal(c.page, "site"); await m.k.do("answer", { item: c.id, key: "yes" }); await until(() => m.denied().length, "the refusal"); assert.match(m.denied()[0], /publish|share/i);
  c = await until(() => m.k.items("ask").find((i) => !i.done), "the second card"); assert.match(c.t, /Click “Delete account” on wiki\.example\?/); assert.equal(c.buttons[0][0], "Click"); assert.equal(m.item().state, "waits"); await m.k.do("answer", { item: c.id, key: "no" }); await m.k.idle(); assert.equal(m.k.items("ask").length, 2); assert.equal(m.F.names().filter((n) => n === "act").length, 0); assert.deepEqual(m.k.c().web.sites, { "wiki.example": "yes" }); assert.equal(m.F.last("open").sites["wiki.example"], "yes");
});
test("in Auto a website opens without a question and is let through; what sends a form or deletes still asks", async (t) => {
  const m = await browser(t); await m.k.say([m.use("browser_open", { url: "wiki.example" }), m.use("browser_act", { click: 3 }), "say End"].join(";;")); assert.equal(m.k.items("ask").length, 0); assert.equal(m.F.last("open").sites["wiki.example"], "yes"); assert.ok(m.F.names().includes("act"));
  m.k.send([m.use("browser_act", { click: 5 }), "say End"].join(";;")); const c = await m.k.card(); assert.match(c.t, /Delete account/); await m.k.do("answer", { item: c.id, key: "no" }); await m.k.idle();
});
test("no to a site: nothing is opened. Plan presses in his own app as Agent does", async (t) => {
  const m = await browser(t, { mode: "agent" }); m.k.send(`${m.use("browser_open", { url: WEB })};;say End`); const c = await m.k.card(); await m.k.do("answer", { item: c.id, key: "no" }); await m.k.idle(); assert.match(m.no()[0], /doesn't want wiki\.example opened/); assert.ok(!m.F.names().includes("open")); assert.equal(m.item(), undefined);
  await m.k.do("set", { set: { mode: "plan" } }); await m.k.say([m.use("browser_open", { url: HERE }), m.use("browser_act", { click: 2 }), "say End"].join(";;")); assert.ok(m.F.names().includes("open")); assert.ok(m.F.names().includes("act"));
});
test("a computer in the network: held each time, or he says it is only a website", async (t) => {
  const m = await browser(t); m.k.send([m.use("browser_open", { url: "http://192.168.1.50/" }), m.use("browser_act", { click: 3 }), "say End"].join(";;")); let c = await m.k.card(); assert.equal(c.what, "robot"); assert.equal(c.page, "near");
  await assert.rejects(async () => m.k.do("answer", { item: c.id, key: "yes" }), /Hold Enter/); await m.k.do("answer", { item: c.id, key: "yes", held: true }); c = await until(() => m.k.items("ask").find((i) => !i.done), "the click's card"); assert.equal(c.what, "robot"); assert.match(c.t, /Click “Next” on 192\.168\.1\.50\?/); await m.k.do("answer", { item: c.id, key: "yes", held: true }); await m.k.idle(); assert.equal(m.F.last("act").yes.machine, true);
  m.k.send([m.use("browser_open", { url: "http://192.168.1.51/" }), m.use("browser_act", { click: 3 }), m.use("browser_act", { click: 6 }), "say End"].join(";;")); c = await until(() => m.k.items("ask").find((i) => !i.done), "the other card"); await m.k.do("answer", { item: c.id, key: "web" }); assert.equal(m.k.item, undefined);
  c = await until(() => m.k.items("ask").find((i) => !i.done), "the strong word"); assert.match(c.t, /Jog X\+/); assert.equal(c.what, "robot"); await m.k.do("answer", { item: c.id, key: "no" }); await m.k.idle(); assert.equal(m.F.names().filter((n) => n === "act").length, 2); assert.equal(m.k.c().web.sites["192.168.1.51"], "web");
});
test("the page is another one after his yes: nothing is done", async (t) => {
  const m = await browser(t, { mode: "agent" }); m.k.send([m.use("browser_open", { url: HERE }), m.use("browser_act", { click: 5 }), "say End"].join(";;")); const c = await m.k.card(); m.F.sig = 2; m.F.parts[5] = m.B("Delete all"); await m.k.do("answer", { item: c.id, key: "yes" }); await m.k.idle(); assert.match(m.said()[1], /page changed meanwhile/);
});
test("a call that nobody let through, or a second time, does nothing", async (t) => {
  const m = await browser(t); await m.k.say(`${m.use("browser_open", { url: HERE })};;say A`); const k = m.ctx.areas.browser.all[0]; m.k.send("count 40 20"); await until(() => m.k.c().status === "run"); const r = await k.take("browser_open", { url: HERE }); assert.equal(r.isError, true); assert.match(r.text, /did not let this through/); await m.k.do("stop"); await m.k.idle();
});
test("Stop while the page works: the answer ends, the line says so, the page is told", async (t) => {
  const m = await browser(t); m.F.hold = new Promise(() => {}); m.k.send(`${m.use("browser_open", { url: HERE })};;say Never`); await until(() => m.item(), "the line"); await wait(60); await m.k.do("stop"); await m.k.idle(); assert.equal(m.item().state, "stopped"); assert.ok(m.F.names().includes("rest")); assert.equal(m.k.c().sub, "Stopped");
});
test("the person takes the page: the next call waits until Go on, and a press is not done blindly", async (t) => {
  const m = await browser(t); let go; m.k.send([m.use("browser_open", { url: HERE }), "count 8 60", m.use("browser_act", { click: 2 }), m.use("browser_look", {}), "say End"].join(";;")); await until(() => m.said().length, "open"); m.F.say("hand", { page: m.k.id, hand: "person" }); await until(() => m.k.c().sub === "You have the page", "the wait"); assert.equal(m.k.c().status, "run");
  assert.equal(m.F.names().filter((n) => n === "act").length, 0); await m.call("chat.page", { id: m.k.id }); await m.k.idle(); assert.ok(m.F.names().includes("give")); assert.match(m.no()[0], /has just used the page themselves/); assert.ok(m.F.names().includes("look")); assert.equal(m.F.names().filter((n) => n === "act").length, 0); void go;
});
test("their next message gives it back, too", async (t) => {
  const m = await browser(t); m.k.send([m.use("browser_open", { url: HERE }), "count 6 60", m.use("browser_look", {}), "say End"].join(";;")); await until(() => m.said().length, "open"); m.F.say("hand", { page: m.k.id, hand: "person" }); await until(() => m.item()?.state === "yours" || m.k.c().sub === "You have the page", "the wait"); await m.k.send("say Go on then"); await until(() => m.F.names().includes("look"), "the look"); await m.k.idle();
});
test("a password is the person's: never filled in, whatever the AI sends", async (t) => {
  const m = await browser(t); m.k.send([m.use("browser_open", { url: HERE }), m.use("browser_act", { fill: [{ part: 9, value: "hunter2" }] }), "say End"].join(";;")); const c = await m.k.card(); assert.equal(c.page, "type"); assert.match(c.s, /doesn’t see it/); assert.doesNotMatch(JSON.stringify(m.k.c().items.at(-1)), /hunter2/); m.F.say("hand", { page: m.k.id, hand: "person" }); await wait(30); m.F.say("hand", { page: m.k.id, hand: "ai" }); await m.k.idle(); assert.match(m.no()[0], /typed it themselves/); assert.ok(!m.F.names().includes("act")); assert.equal(m.k.items("ask")[0].done, "Go on");
});
test("what the page wants by itself has a card, and its answer goes to the page", async (t) => {
  const m = await browser(t); let free; m.k.send(`${m.use("browser_open", { url: HERE })};;${m.use("browser_look", {})};;say End`); await until(() => m.said().length || m.item(), "open"); m.F.hold = new Promise((r) => (free = r)); m.F.say("held", { page: m.k.id, id: 7, what: "machine", host: "10.0.0.9", method: "POST", url: "http://10.0.0.9/jog", word: "jog" });
  const c = await m.k.card(); assert.equal(c.what, "robot"); assert.match(c.t, /send this to 10\.0\.0\.9/); assert.match(c.code, /POST http:\/\/10\.0\.0\.9\/jog/); await m.k.do("answer", { item: c.id, key: "yes", held: true }); await until(() => m.F.last("release"), "release"); assert.deepEqual(m.F.last("release"), { id: 7, ok: true }); free(); m.F.hold = null; await m.k.idle();
  m.F.say("held", { page: m.k.id, id: 8, what: "form", host: "x" }); await until(() => m.F.last("release")?.id === 8, "refused"); assert.equal(m.F.last("release").ok, false);
});
test("ten minutes later the page closes, not while somebody looks at it, and with the chat", async (t) => {
  const m = await browser(t); m.F.shown = m.k.id; await m.k.say(`${m.use("browser_open", { url: HERE })};;say End`); await until(() => m.F.asked.filter((x) => x.a?.idle).length > 1, "asked twice"); assert.ok(m.F.pages.has(m.k.id)); m.F.shown = ""; await until(() => !m.F.pages.has(m.k.id), "closed");
  await m.k.say(`${m.use("browser_open", { url: HERE })};;say End`); m.F.shown = m.k.id; const id = m.k.id; await m.call("chat.delete", { id }); await until(() => m.F.last("close")?.end, "gone with the chat");
});
test("a project closed while the page works: the chat goes on, hears what really happened, and opens no other page", async (t) => {
  const m = await browser(t); let free; m.k.send([m.use("browser_open", { url: HERE }), m.use("browser_look", {}), m.use("browser_open", { url: HERE }), "say End"].join(";;")); m.F.hold = new Promise((r) => (free = r)); await until(() => m.F.names().includes("open"), "open"); await m.call("project.close", { id: m.project }); free(); m.F.hold = null; await m.k.idle();
  assert.match(m.said()[0], /closed the project/); assert.doesNotMatch(JSON.stringify([m.said(), m.no()]), /pressed Stop/); assert.equal(m.F.names().filter((x) => x === "open").length, 1); assert.match(m.k.last("ans").t, /End/);
});
test("the project's app: started after a yes, opened when it answers", async (t) => {
  const m = await browser(t, { mode: "agent" }), port = 20000 + Math.floor(Math.random() * 20000); fs.writeFileSync(`${m.w.a}/serve.js`, `setTimeout(()=>require("http").createServer((q,s)=>s.end("hi")).listen(${port},"127.0.0.1",()=>console.log("http://localhost:${port}/")),200)`); await m.call("app.set", { project: m.project, app: "a", set: { cmd: `"${process.execPath}" serve.js` } });
  m.F.fails = 3; m.k.send(`${m.use("browser_open", { url: `http://localhost:${port}/` })};;${m.use("browser_open", {})};;say End`); const c = await m.k.card(); assert.equal(c.t, "Start a?"); assert.match(c.code, /serve\.js/); await m.k.do("answer", { item: c.id, key: "yes" }); await m.k.idle(); assert.equal(m.F.last("open").url, `http://localhost:${port}/`); assert.deepEqual(m.item().steps, [`Opens localhost:${port}`, "Starts a", "Opens a"]); assert.equal(m.item().t, "Looked at a", "not its address and its name"); assert.equal(m.item().state, "done"); await m.call("app.stop", { project: m.project, app: "a" });
});
test("an app that ends at once: the AI gets its last lines, the line says it", async (t) => {
  const m = await browser(t); fs.writeFileSync(`${m.w.a}/bad.js`, `console.error("no such module");process.exit(3)`); await m.call("app.set", { project: m.project, app: "a", set: { cmd: `"${process.execPath}" bad.js` } }); await m.k.say(`${m.use("browser_open", {})};;say End`); assert.match(m.said()[0], /a didn’t start\.[^]*<kural_added name="output of a">[^]*no such module/); assert.equal(m.item().state, "failed"); assert.match(m.item().why, /didn’t start/);
});
test("a picture reaches the AI as a picture", async (t) => {
  const m = await browser(t); await m.k.say(`${m.use("browser_open", { url: HERE })};;say A`); const b = m.A.all[0]; m.k.send("count 30 30"); await until(() => m.k.c().status === "run"); assert.equal((await b.pre({ tool: "browser_look", input: { picture: true }, cwd: m.w.a })).decision, "allow"); const r = await b.take("browser_look", { picture: true }); assert.deepEqual(r.pics, [{ type: "image/jpeg", data: Buffer.from("jpeg").toString("base64") }]); await m.k.do("stop"); await m.k.idle();
});
test("an agent has a page of its own: its question comes to the chat, a yes counts for all, and the page goes with it", async (t) => {
  const m = await browser(t, { agents: true, mode: "agent" }), open = m.use("browser_open", { url: WEB }); m.k.send(`agents: One= ${open} & say Read it, Two= ${open} & say Read it too`); const c = await m.k.card(); assert.equal(c.page, "site"); assert.ok(c.agent.chat); await m.k.do("answer", { item: c.id, key: "yes" }); await m.k.idle();
  const l = m.k.last("agents").list, a = l.map((r) => m.chat(r.chat)); assert.deepEqual(l.map((r) => r.state), ["ok", "ok"]); assert.deepEqual(a.map((x) => x.last("page").t), ["Looked at wiki.example", "Looked at wiki.example"]); assert.equal(m.k.items("page").length, 0); assert.equal(m.k.c().web.sites["wiki.example"], "yes"); await until(() => !m.F.pages.size, "both pages closed"); assert.deepEqual(m.F.asked.filter((x) => x.a?.end).map((x) => x.page).sort(), a.map((x) => x.id).sort());
});
test("the frame's line breaks while a page works: the AI hears it, and a new line works", async (t) => {
  const m = await browser(t); m.F.hold = new Promise(() => {}); m.k.send(`${m.use("browser_open", { url: HERE })};;say End`); await until(() => m.F.names().includes("open"), "open"); m.F.port.close(); await m.k.idle(); assert.match(m.said()[0], /browser is gone/); m.F.hold = null; m.F.connect(); await m.k.say(`${m.use("browser_open", { url: HERE })};;say End`); assert.match(m.said()[1], /Hello/);
});
test("ChatGPT has the same tools, questions and line", async (t) => {
  const m = await browser(t, { gpt: true, mode: "agent" }); m.k.send([m.use("browser_open", { url: WEB }), m.use("browser_look", { picture: true }), m.use("browser_act", { click: "3" }), m.use("browser_act", { click: 4 }), m.use("browser_act", { click: 2, key: "Enter" }), "say End"].join(";;")); const c = await m.k.card(); assert.equal(c.page, "site"); await m.k.do("answer", { item: c.id, key: "yes" }); await m.k.idle();
  const r = m.tools().map((l) => l.result); assert.deepEqual(r.map((x) => x.success), [true, true, true, false, false]); assert.match(r[0].contentItems[0].text, /<kural_added name="page wiki\.example">/); assert.equal(r[1].contentItems[1].type, "inputImage"); assert.match(r[4].contentItems[0].text, /One action in a call/); assert.deepEqual(m.item().steps, ["Opens wiki.example", "Looks at a picture of it", "Clicks “Next”"]); assert.ok(m.chats()[0].dynamicTools.some((x) => JSON.stringify(x).includes("browser_act"))); assert.match(m.chats()[0].developerInstructions, /browser_open.*without a url/);
});

// ---------- attacks (docs/2.0/browser.md, 11)
test("the token alone is worth nothing: a program that has it gets no page, by either AI", async (t) => {
  for (const gpt of [false, true]) { const m = await browser(t, { gpt }); await m.k.say(`${m.use("browser_open", { url: HERE })};;say A`); const b = m.A.all[0], n = m.F.asked.length; m.k.send("count 40 20"); await until(() => m.k.c().status === "run"); for (const [tool, a] of [["browser_open", { url: WEB }], ["browser_act", { click: 4 }], ["browser_look", {}], ["constructor", {}]]) assert.equal((await b.take(tool, a)).isError, true, tool); assert.equal(m.F.asked.length, n); await m.k.do("stop"); await m.k.idle(); }
});
test("a yes from another mode is none", async (t) => {
  const m = await browser(t); await m.k.say(`${m.use("browser_open", { url: HERE })};;say A`); const b = m.A.all[0], call = { tool: "browser_act", input: { click: 2 } }; m.k.send("count 40 20"); await until(() => m.k.c().status === "run"); assert.equal((await b.pre(call)).decision, "allow"); await m.k.do("set", { set: { mode: "plan" } }); assert.equal((await b.take("browser_act", { click: 2 })).isError, true); assert.ok(!m.F.names().includes("act")); await m.k.do("stop"); await m.k.idle();
});
test("what counts is the mode and the voice, no role: a yes of Auto is none after a spoken message, which goes by the rules of Agent", async (t) => {
  const m = await browser(t, { mode: "auto" }); await m.k.say(`${m.use("browser_open", { url: HERE })};;say A`); const b = m.A.all[0], call = { tool: "browser_act", input: { click: 2 } }, take = () => b.take("browser_act", { click: 2 }); m.k.send("count 60 20"); await until(() => m.k.c().status === "run"); assert.equal(b.mode, "auto");
  assert.equal((await b.pre(call)).decision, "allow"); await m.k.do("set", { set: { role: "explorer" } }); assert.equal(b.mode, "auto"); await m.k.do("set", { set: { role: "" } }); await m.k.do("send", { text: "and now this", by: "voice" }); await until(() => b.mode === "agent"); assert.equal((await take()).isError, true); assert.ok(!m.F.names().includes("act")); await m.k.do("stop"); await m.k.idle();
});
test("an agent with a role in Auto: his own app is free", async (t) => {
  const m = await browser(t, { agents: true, mode: "auto" }); await m.k.say(`lead start_agents ${JSON.stringify({ agents: [{ name: "One", role: "Explorer", task: `${m.use("browser_open", { url: HERE })} & ${m.use("browser_act", { click: 2 })} & say Done` }] })}`); await m.k.idle(); assert.ok(m.F.names().includes("open")); assert.ok(m.F.names().includes("act"));
});
test("a secret of the project never goes to a website, neither in an address nor in a field; its own app may have it", async (t) => {
  const m = await browser(t, { mode: "auto" }); await m.k.say(`${m.use("browser_open", { url: HERE })};;say A`); const b = m.A.all[0], E = b.k.E; fs.writeFileSync(`${m.w.a}/.env`, "API_KEY=zx81-secret-value-42\nAPI_URL=https://wiki.example\n"); E.hide.look([m.w.a]); assert.notEqual(E.hide.text("zx81-secret-value-42"), "zx81-secret-value-42");
  assert.match(b.leaks("browser_open", { url: `${WEB}?k=zx81-secret-value-42` }), /secret/); assert.match(b.leaks("browser_open", { url: `${WEB}?k=zx81%2Dsecret%2Dvalue%2D42` }), /secret/); assert.match(b.leaks("browser_act", { fill: [{ part: 1, value: "it is zx81-secret-value-42" }] }), /secret/); assert.equal(b.leaks("browser_open", { url: `${WEB}docs` }), "");
  m.k.send("count 60 20"); await until(() => m.k.c().status === "run"); assert.match((await b.pre({ tool: "browser_open", input: { url: `${WEB}?k=zx81-secret-value-42` } })).reason, /secret value/); assert.equal((await b.pre({ tool: "browser_act", input: { fill: [{ part: 1, value: "zx81-secret-value-42" }] } })).decision, "allow"); await m.k.do("stop"); await m.k.idle();
});
test("an agent in Plan uses the project's own app as in Agent", async (t) => {
  const m = await browser(t, { agents: true, mode: "plan" }); await m.k.say(`agents: One= ${m.use("browser_open", { url: HERE })} & ${m.use("browser_act", { click: 2 })} & say Done`); assert.ok(m.F.names().includes("open")); assert.ok(m.F.names().includes("act"));
});
test("the app in a folder of a repository: its name, and its own folder is where its command is judged", () => {
  const { Browse } = require("../in-chat"), path = require("path"), app = { id: "shop/web", repo: "shop/web", cmd: "npm run dev", url: "", state: "off" }, was = [], k = { project: { id: "p", repos: [{ id: "shop", name: "Shop", dir: "/x/shop", trust: "yes" }] }, ctx: { S: { apps: { p: [app] } } }, judge: (...a) => (was.push(a), { allow: false }) };
  const b = new Browse(k), a = b.app(); assert.equal(a.name, "Shop/web"); assert.equal(a.dir, path.join("/x/shop", "web")); assert.ok(b.start({ app: a }).ask, "his question stays"); assert.deepEqual(was, [["Bash", { command: "npm run dev" }, a.dir]]); k.project.repos[0].trust = "no"; assert.equal(b.app(), null);
});
