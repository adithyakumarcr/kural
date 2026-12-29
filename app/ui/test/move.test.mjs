// Coming from Kural 1.x: when the wizard raises itself, what closing it means, and that the page is gone the moment it is done.
import test from "node:test"; import assert from "node:assert/strict";
import { page } from "./page.mjs"; window.kural = { frame: { on() {}, call: async () => ({}) } };
const later = setTimeout; globalThis.setTimeout = (f, ms, ...a) => { const t = later(f, ms, ...a); if (ms > 5000) t.unref(); return t; };      // a toast and an open question don't keep the test alive
const { Dialogs, Settings, Welcome, AppMenu, Line, QuickBox, S, move: M, actions: A, nextTick, draw } = await page("views/Dialogs.vue", "views/Settings.vue", "views/Welcome.vue", "core/AppMenu.vue", "core/Line.vue", "core/QuickBox.vue");
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sent = [], wait = () => new Promise((r) => setTimeout(r, 20)); let back, now = null; A.boot(); A.call.use({ send: (m) => { sent.push([m.name, m.args]); if (m.name !== "app.hello") setTimeout(() => back?.({ r: m.c, v: { ok: true, v: {}, ...(m.name === "import.look" ? now : {}) } })); }, on: (f) => (back = f) });
const last = (n) => sent.findLast(([x]) => x === n)?.[1], button = (el, t) => el.all("button").find((b) => b.textContent.includes(t));
const found = { have: true, version: "1.3.0", chats: 214, folders: ["a", "b", "c", "d", "e"].map((name) => ({ name, dir: `/w/${name}`, chats: 1, fresh: 1 })), settings: 4, keys: 1, extensions: ["x.y"], devices: ["pi"], roles: [], done: 0, unread: {}, fresh: { chats: 214, settings: 5, extensions: 1, devices: 1, roles: 0 } };
S.app = false; S.os = "ubuntu"; M.startMove();

test("what was found, in numbers; what is here already isn't offered; what can't be read is said", () => {
  assert.deepEqual(M.rowsOf(found).map((r) => r.t), ["214 chats of 5 projects", "4 settings and 1 keyboard shortcut", "1 extension", "1 computer"]); assert.equal(M.rowsOf(found)[0].s, "a, b, c and 2 more");
  assert.equal(M.rowsOf({ ...found, texts: 3 })[1].t, "4 settings, 1 keyboard shortcut and 3 shortcuts for messages");
  assert.deepEqual(M.rowsOf({ ...found, done: 5, fresh: { chats: 3 }, folders: found.folders.map((x, n) => ({ ...x, fresh: n === 3 ? 3 : 0 })) }).map((r) => [r.t, r.s]), [["3 new chats of 1 project", "d"]], "only where the new ones are"); assert.deepEqual(M.rowsOf({ have: false }), []);
  assert.deepEqual(M.rowsOf({ ...found, chats: 0, folders: [], fresh: {}, unread: { chats: true, settings: true } }).map((r) => [r.id, r.off]), [["chats", true], ["settings", true]]);
  assert.equal(M.percent({ state: "run", all: ["chats", "settings"], what: "chats", n: 50, of: 100 }), 43, "chats take the time, so they take most of the bar"); assert.equal(M.percent({ state: "run", all: ["chats", "settings"], what: "settings", n: 0, of: 0 }), 86);
  assert.equal(M.rowsOf({ ...found, folders: [...found.folders, { name: "chats without a folder", dir: "", chats: 1, fresh: 1 }] })[0].t, "214 chats of 5 projects", "no folder is no project");
});
test("it comes by itself, also when a project that opens closed it; Not now is an answer", async () => {
  const d = draw(Dialogs, {}); S.import = { state: "new", page: true, raise: true, found }; await nextTick(); assert.equal(S.dialog, null, "the page isn't there yet"); S.ready = true; await nextTick(); assert.equal(S.dialog.name, "move");
  A.go("chat"); await nextTick(); assert.equal(S.dialog?.name, "move"); await nextTick();
  button(d.el, "Bring over").click(); await wait(); assert.equal(last("import.run"), undefined, "it came up while they were typing or clicking: that wasn't meant for it"); await sleep(750);
  button(d.el, "1 extension").click(); await nextTick(); button(d.el, "Bring over").click(); await wait(); assert.deepEqual(last("import.run"), { what: ["chats", "settings", "devices"] });
  button(d.el, "Not now").click(); await nextTick(); assert.equal(S.dialog, null); await wait(); assert.deepEqual(last("import.do"), { what: "later" }); assert.equal(S.dialog, null, "it stays away"); d.end();
});
test("Settings, the menu and Welcome have it while something is to do, and lose it at once", async () => {
  const shows = async (page) => { S.import = { state: page ? "later" : "done", page, found, all: [], done: {}, hands: [], left: ["read me"] }; S.menu = "app"; await nextTick(); return l.map((d) => /Kural 1\.3/.test(d.el.textContent)); }, l = [draw(Settings, {}), draw(AppMenu, {}), draw(Welcome, {})];
  S.settingsPage = "Move"; assert.deepEqual(await shows(true), [true, true, true]); assert.deepEqual(await shows(false), [false, false, false], "also when there is something left to read"); l.forEach((d) => d.end()); S.menu = null; S.dialog = null;
});
test("done in the background: one line says so. A computer's button leads to its password, and he comes back to the rest", async () => {
  const d = draw(Dialogs, {}); S.devices = [{ id: "d1", name: "pi", state: "setup" }, { id: "d2", name: "robot", state: "setup" }]; S.import = { state: "run", page: true, all: ["chats"], what: "chats", n: 1, of: 2, done: {} }; await nextTick();
  S.import = { state: "done", page: false, all: ["chats", "devices"], done: { chats: 3, devices: 2 }, hands: S.devices.map((x) => ({ k: "device", id: x.id, t: x.name, s: "" })).concat({ k: "ai", id: "codex", t: "2 chats were on ChatGPT" }), left: [] }; await nextTick();
  assert.equal(S.toast.text, "Kural 1.3 is brought over. 2 things need you."); assert.equal(S.toast.does, "Show"); assert.equal(S.dialog, null); S.toast.undo(); await nextTick(); await nextTick();
  button(d.el, "Set up").click(); await nextTick(); assert.deepEqual([S.page, S.settingsPage, S.addComputer], ["settings", "Devices", "d1"]); assert.equal(S.dialog, null);
  S.devices[0].state = "ok"; A.back(); await nextTick(); await nextTick(); assert.equal(S.dialog?.name, "move"); assert.equal(d.el.all("button").filter((b) => b.textContent === "Set up").length, 1, "that one is ready");
  button(d.el, "Set up").click(); await nextTick(); S.devices[1].state = "ok"; A.back(); await nextTick(); await wait(); assert.equal(S.dialog, null, "nothing left"); assert.deepEqual(last("import.do"), { what: "done" }); d.end();
});
test("what came along by itself later is one line above the box, with the way there; what has another name now is seen in the wizard without a click", async () => {
  S.dialog = null; S.toast = null; S.import = { state: "over", page: false }; S.shortcuts = { list: [], say: "2 preferences of Kural 1.3 are roles now.", at: "Roles" }; await nextTick(); assert.equal(S.toast, null); const l = draw(Line, { c: null }); assert.match(l.el.textContent, /are roles now/); button(l.el, "Show them").click(); await wait(); assert.equal(S.settingsPage, "Roles"); assert.ok(last("shortcut.seen")); l.end(); S.shortcuts = { list: [], say: "", at: "" };
  const d = draw(Dialogs, {}); S.import = { state: "done", page: false, all: ["roles"], done: { roles: 1 }, hands: [], left: ["More."], named: "Your “Critic” of 1.3 is called “Critic 2” here." }; S.dialog = { name: "move" }; await nextTick(); assert.match(d.el.textContent, /Critic 2/); assert.doesNotMatch(d.el.textContent, /More\./); S.dialog = null; S.import = null; await nextTick(); d.end();
});
test("a double click on Bring over or Try again doesn't press what stands there next", async () => {
  const d = draw(Dialogs, {}); S.dialog = { name: "move" }; S.import = { state: "later", page: true, found }; await wait(); const run = { state: "run", page: true, all: ["chats"], what: "chats", n: 0, of: 2, done: {} };
  S.import = run; await nextTick(); button(d.el, "in the background").click(); assert.equal(S.dialog?.name, "move"); await sleep(550); S.import = { state: "done", page: false, all: ["chats", "settings"], done: { chats: 2, settings: 4, texts: 2 }, hands: [], left: [] }; await nextTick(); assert.match(d.el.textContent, /2 chats, 4 settings and keys and 2 shortcuts for messages\./);
  button(d.el, "Done").click(); assert.equal(S.dialog?.name, "move", "it was just done"); await sleep(550); button(d.el, "Show my projects").click(); await nextTick(); assert.deepEqual([S.dialog, S.page], [null, "welcome"]); await wait(); assert.deepEqual(last("import.do"), { what: "done" }); d.end();
});
test("once it is over the search box has nothing of 1.3 either, unless something new was written there", async () => {
  const d = draw(QuickBox, {}), ask = async () => { S.quick = {}; await wait(); const i = d.el.all("input")[0]; i.value = "kural 1.3"; i.fire("input"); await wait(); await wait(); const has = /Bring over from Kural 1\.3/.test(d.el.textContent); S.quick = null; await nextTick(); return has; };
  S.dialog = null; S.import = { state: "over", page: false }; now = { ...found, fresh: {} }; assert.equal(await ask(), false); now = { ...found, fresh: { chats: 1 } }; assert.equal(await ask(), true); now = null; assert.equal(await ask(), false);
  S.import = { state: "later", page: true, found }; assert.equal(await ask(), true); S.import = null; d.end();
});
