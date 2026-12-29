// The page's core against the pretended host: what the host says ends up in S.
import test from "node:test";
import assert from "node:assert/strict";

// only what the core touches of a browser
const noop = () => {};
globalThis.window = { location: { search: "?speed=200" }, addEventListener: noop };
globalThis.addEventListener = noop;
globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.document = { createElement: () => ({}), documentElement: { dataset: {}, style: { setProperty: noop }, classList: { toggle: noop } }, visibilityState: "visible", activeElement: null };

const { S, chat } = await import("../src/core/store.js");
const A = await import("../src/core/actions.js");
const { standin } = await import("../../protocol/standin/host.mjs");
const until = async (f, ms = 5000) => { const t = Date.now(); while (!f()) { if (Date.now() - t > ms) throw new Error("waited for " + f); await new Promise((r) => setTimeout(r, 10)); } };

A.boot();

test("the state arrives and a chat of the first project is open", async () => {
  await until(() => S.ready);
  assert.ok(S.projects.length >= 2);
  assert.equal(S.projectId, S.projects[0].id);
  assert.ok(chat.value && chat.value.project === S.projectId);
});

test("a message is answered, the question in between is his", async () => {
  await A.newChat();
  const c = chat.value;
  A.setDraft(c, "Add a button");
  await A.send(c, "Add a button");
  assert.equal(c.draft.text, "");
  await until(() => c.items.some((i) => i.k === "ask" && !i.done));
  await A.answer(c, c.items.find((i) => i.k === "ask").id, c.items.find((i) => i.k === "ask").buttons[0][1]);
  await until(() => c.status === "idle" && c.items.some((i) => i.k === "ans" && !i.live));
});

test("a message that a stuck host never took comes back, before what he typed meanwhile", async () => {
  const c = chat.value; A.call.use({ send: noop, on: noop }); A.setDraft(c, "first"); const sent = A.send(c, "first"); assert.equal(c.draft.text, ""); A.setDraft(c, "second"); A.call.lost(); assert.equal((await sent).ok, false); assert.equal(c.draft.text, "first\n\nsecond"); A.setDraft(c, "");
  A.call.use(standin({ speed: 200 })); await until(() => S.linked && S.ready); await until(() => chat.value); await A.newChat();
});

test("after a new link the chat is read again and unsent words stay", async () => {
  const c = chat.value, id = c.id;
  A.setDraft(c, "half a sentence");
  A.call.lost();
  assert.equal(S.linked, false);
  A.call.use(standin({ speed: 200 }));
  await until(() => S.linked && S.ready);
  // the new pretended host does not know this chat, the page goes to one it knows without an error
  await until(() => chat.value);
  assert.ok(S.chats[S.chatId]);
  assert.ok(!S.open[id] || S.open[id].draft.text === "half a sentence");
});

test("go: the chat box gets the keyboard, or the changes are shown", async () => {
  // a host of the test's own, so that it can send what the bridge sends
  const { pair, serve } = await import("../../protocol/link.mjs");
  const { ACTIONS, EVENTS, STATE } = await import("../../protocol/messages.mjs");
  const state = { ...STATE(), projects: S.projects, chats: S.chats }, one = JSON.parse(JSON.stringify({ ...chat.value, id: S.chatId }));
  const [a, b] = pair(), host = serve(b, { actions: ACTIONS, events: EVENTS, handlers: { "app.hello": () => ({ state: JSON.parse(JSON.stringify(state)) }), "chat.open": () => ({ chat: one, n: 0 }), "chat.set": () => ({}), "place.set": () => ({}), "project.set": () => ({}) } });
  A.call.use(a);
  await until(() => S.linked && chat.value);
  S.page = "chat";
  const before = S.focusBox;
  host.emit("go", { project: S.projectId, chat: S.chatId, to: "box" });
  await until(() => S.focusBox > before);
  host.emit("go", { project: S.projectId, chat: S.chatId, to: "review", path: "a/b.js" });
  await until(() => S.right === "changes");
  assert.equal(S.changesAt.path, "a/b.js");
});

test("an event that was missed: the chat is asked for again", async () => {
  const c = chat.value;
  const { pair, serve } = await import("../../protocol/link.mjs");
  const { ACTIONS, EVENTS, STATE } = await import("../../protocol/messages.mjs");
  const state = { ...STATE(), projects: S.projects, chats: S.chats };
  let n = 0, opens = 0;
  const [a, b] = pair(), host = serve(b, { actions: ACTIONS, events: EVENTS, handlers: { "app.hello": () => ({ state: JSON.parse(JSON.stringify(state)) }), "chat.open": () => { opens++; return { chat: { id: c.id, project: S.projectId, items: [], draft: { text: "", chips: [] } }, n }; }, "chat.set": () => ({}), "place.set": () => ({}), "project.set": () => ({}) } });
  A.call.use(a);
  await until(() => opens === 1 && chat.value);
  host.emit("chat.event", { id: c.id, n: 1, e: { k: "add", item: { k: "line", id: "l1", at: 1, t: "one" } } });
  await until(() => chat.value.items.length === 1);
  n = 5;
  host.emit("chat.event", { id: c.id, n: 5, e: { k: "add", item: { k: "line", id: "l5", at: 1, t: "five" } } });
  await until(() => opens === 2);
});

test("the preview offers the app of a repo the chat changed, then a web page", async () => {
  const { appOf } = await import("../src/core/words.js");
  const list = [{ id: "api", url: "" }, { id: "panel", url: "http://localhost:1" }, { id: "site", url: "http://localhost:2" }];
  assert.equal(appOf(list, null).id, "panel");
  assert.equal(appOf(list, { items: [{ k: "files", f: [["site/a.js", 1, 0]] }] }).id, "site");
  assert.equal(appOf(list, { items: [{ k: "files", f: [["api/a.js", 1, 0]] }] }).id, "api");
  assert.equal(appOf(list, { items: [{ k: "files", undone: true, f: [["api/a.js", 1, 0]] }] }).id, "panel");
  assert.equal(appOf(list, null, "api").id, "api");
  const shop = ["shop/api", "shop/web"].map((id) => ({ id, url: "" })), did = (p) => ({ items: [{ k: "files", f: [[p, 1, 0]] }] }); assert.equal(appOf(shop, did("shop/web/a.vue")).id, "shop/web", "a folder of a repo"); assert.equal(appOf(shop, did("shop/webby/a.vue")).id, "shop/api");
});
test("one answer, one notification: the host's tell, never a second one made from the chat's state", async () => {
  const { onEvent } = await import("../src/core/actions.js");
  const { S } = await import("../src/core/store.js");
  const sent = []; window.kural = { frame: { call: (n, a) => sent.push([n, a.body]) } };
  Object.assign(S, { app: true, chatId: "t1", page: "chat" }); S.win.focused = false; S.prefs.notify = "away";
  S.chats.t1 = { id: "t1", status: "run" }; S.open.t1 = { id: "t1", items: [{ k: "me" }, { k: "ans", t: "**Done.** All good." }] };
  onEvent("chat.meta", { id: "t1", set: { status: "idle" } });
  assert.equal(sent.filter((x) => x[0] === "os.notify").length, 0);
  onEvent("tell", { chat: "t1", kind: "done", t: "Done. All good." });
  assert.deepEqual(sent.filter((x) => x[0] === "os.notify"), [["os.notify", "Done. All good."]]);
  S.app = false; delete window.kural;
});

test("a question of an editor waits for its project, stands behind Kural's own boxes, and only his answer takes it away", async () => {
  const { asked, signs } = await import("../src/core/store.js"), sent = [], was = S.app; window.kural = { frame: { call: async (n, a) => { sent.push([n, a]); return {}; } } }; S.app = true;
  const here = S.projectId, there = S.projects.find((p) => p.id !== here).id, before = signs(there).ask, q = (id, project, more) => S.asks.push({ id, project, ask: { message: id, buttons: ["Save", "Don't Save", "Cancel"], cancel: 2, ...more }, checked: false });
  q("a", there); assert.equal(asked.value, null); assert.equal(signs(there).ask, before + 1);
  q("b", here, { checkbox: { label: "Again" } }); q("c", here, { stay: true }); S.dialog = { name: "auto", chat: "x" }; assert.equal(asked.value, null); A.go("chat"); assert.equal(asked.value.id, "b"); assert.equal(S.asks.length, 3);
  asked.value.checked = true; A.shutAsk(asked.value); assert.equal(asked.value.id, "c"); A.shutAsk(asked.value); assert.equal(asked.value.id, "c"); A.answerAsk(asked.value, 0); assert.equal(asked.value, null);
  assert.deepEqual(sent.filter(([n]) => n === "code.answer").map(([, a]) => a), [{ id: "b", button: 2, checked: true }, { id: "c", button: 0 }]); assert.deepEqual(S.asks.map((x) => x.id), ["a"]); S.asks = []; S.app = was; delete window.kural;
});

test("he pressed the window's X: the question comes over an open box, and that box stays", async () => {
  const { asked } = await import("../src/core/store.js"); S.dialog = { name: "auto", chat: "x" }; S.asks.push({ id: "w", project: S.projectId, done: () => {}, ask: { message: "Save?", buttons: ["Save", "Cancel"], cancel: 1 } });
  assert.equal(asked.value, null); S.leaving = true; assert.equal(asked.value.id, "w"); A.shutAsk(asked.value); assert.equal(S.leaving, false); assert.equal(S.dialog.name, "auto"); S.dialog = null;
});
test("two projects with one name are told apart by their folder, and only they", async () => {
  const { hint } = await import("../src/core/store.js"), was = S.projects, p = (id, name, folder, more) => ({ id, name, folder, repos: [], ...more });
  S.projects = [p("1", "Cell", "/w/a/cell"), p("2", "cell ", "/w/b/cell"), p("3", "Panel", "/w/panel"), p("4", "Panel", "/w/old", { off: true }), p("5", "Cell", "", { repos: [{ dir: "/w/robot" }] })];
  assert.deepEqual(S.projects.map(hint), ["a/cell", "b/cell", "", "panel".replace("panel", "old"), "robot"]); assert.equal(hint(undefined), ""); S.projects = was;
});

test("no editor is started for a project whose folders aren't there; an open one stays, and one folder is enough", () => {
  const p = (...l) => ({ repos: l.map((missing) => ({ missing })) }); assert.equal(A.foldersAway(p(true, true), "gone"), true); assert.equal(A.foldersAway(p(true), undefined), true); assert.equal(A.foldersAway(p(true), "ready"), false); assert.equal(A.foldersAway(p(true, false), "gone"), false); assert.equal(A.foldersAway({ repos: [] }, "gone"), false); assert.equal(A.foldersAway({ none: true }, undefined), false);
});

test("a question of the editor that comes by itself takes no key he was typing", async () => {
  const { meant } = await import("../src/core/asks.js"), k = (key, repeat) => ({ key, repeat }); for (const x of ["Enter", " "]) { assert.equal(meant(k(x), 5000, false), false); assert.equal(meant(k(x), 5000, true), true); assert.equal(meant(k(x), 200, true), false); assert.equal(meant(k(x, true), 5000, true), false); } assert.equal(meant(k("Escape"), 5000, false), true); assert.equal(meant(k("Tab"), 0, false), true);
});

test("many new chats at once: the lists and the numbers are worked out once, newest first, without the agents", async () => {
  const { chatsOf, signs } = await import("../src/core/store.js"), { effect } = await import("vue"), pid = S.projects[1].id, was = chatsOf(pid).length, now = Date.now();
  let runs = 0; const e = effect(() => { runs++; chatsOf(pid); }, { scheduler: () => e() }); const before = runs, one = (id, at, set = {}) => ({ id, project: pid, title: id, status: "idle", sub: "", at, made: at, seen: true, ...set });
  A.onEvent("chat.metas", { list: [one("b1", now + 1e6), one("b3", now + 3e6), one("b2", now + 2e6, { status: "run" }), one("b4", now + 4e6, { parent: "b1", status: "ask" })] });
  assert.deepEqual(chatsOf(pid).slice(0, 3).map((c) => c.id), ["b3", "b2", "b1"]); assert.equal(chatsOf(pid).length, was + 3); assert.ok(signs(pid).run >= 1); assert.equal(S.chats.b4.parent, "b1"); assert.ok(runs > before);
  const n = Array.from({ length: 4000 }, (_, i) => one(`m${i}`, now - i, { project: `q${i % 60}` })); A.onEvent("chat.metas", { list: n });
  const t = performance.now(); for (let k = 0; k < 20; k++) for (let i = 0; i < 60; i++) { chatsOf(`q${i}`); signs(`q${i}`); } const ms = performance.now() - t; assert.ok(ms < 1500, `${Math.round(ms)} ms for what every tab and the first page ask`);
  A.onEvent("chat.meta", { id: "m7", set: { ...n[7], at: now + 9e6 } }); assert.equal(chatsOf("q7")[0].id, "m7", "it moves up when something happens in it"); assert.deepEqual(chatsOf("nowhere"), []);
  S.open.m9 = { id: "m9", title: "m9", items: [] }; A.onEvent("chat.metas", { list: [{ ...n[9], title: "Longer" }] }); assert.equal(S.open.m9.title, "Longer", "one that is open hears it too"); delete S.open.m9; e.effect.stop();
});

test("a question of the editor goes away when nobody waits for its answer any more, also one that still waits for a calm moment", async () => {
  const pid = S.projectId, of = (a) => S.asks.some((q) => q.id === `bridge ${pid} ${a}`), ask = (a, calm) => A.onEvent("bridge.ui", { project: pid, a, kind: "ask", t: "Which one?", items: ["Mine"], ...(calm ? { calm } : {}) });
  ask(901); ask(902); assert.ok(of(901) && of(902)); A.onEvent("bridge.ui.end", { project: pid, a: 901 }); assert.ok(!of(901) && of(902)); A.onEvent("bridge.ui.end", { project: pid, a: 902 });
  ask(903, true); ask(904, true); A.onEvent("bridge.ui.end", { project: pid, a: 903 }); await until(() => of(904)); assert.equal(of(903), false); A.onEvent("bridge.ui.end", { project: pid, a: 904 }); assert.equal(S.asks.length, 0);
});

test("a clone he hid doesn't take him away from the chat he writes in: a tab and a line with Open; with its box still there it opens at once", async () => {
  A.call.use(standin({ speed: 200 })); await until(() => S.linked && S.ready && S.projects.length >= 2); A.go("chat"); const here = S.projectId, name = () => S.projects.find((p) => p.id === S.projectId).name;
  assert.equal(await A.clone("https://git.example/gripper.git", "/w", () => true), ""); await until(() => S.projects.some((p) => p.name === "gripper")); assert.equal(S.projectId, here); assert.equal(S.toast.text, "gripper is cloned"); assert.equal(S.toast.does, "Open");
  await S.toast.undo(); assert.equal(name(), "gripper"); assert.equal(await A.clone("https://git.example/feeder.git", "/w", () => false), ""); assert.equal(name(), "feeder"); await A.openProject(here);
});
