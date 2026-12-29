// What is different on a Mac: the menu bar, Cmd+Q, unsaved text, the microphone's question, notifications, the three buttons.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), stand = require("./electron"), start = require("./start");
const here = (platform, f) => async (t) => { const was = Object.getOwnPropertyDescriptor(process, "platform"); Object.defineProperty(process, "platform", { ...was, value: platform }); try { await f(t); } finally { Object.defineProperty(process, "platform", was); } };
const items = (m) => m.items.flatMap((i) => (i.submenu ? [i, ...items(i.submenu)] : [i])), tops = (m) => m.items.map((i) => i.label), wait = (ms = 5) => new Promise((r) => setTimeout(r, ms));
const plain = () => ({});

test("the menu bar is there at the start, with everything the page needs and nothing switched off", here("darwin", async () => {
  const f = await start(plain), m = f.electron.Menu.now; assert.deepEqual(tops(m), ["Kural 2", "File", "Edit", "View", "Window", "Help"]);
  const roles = items(m).map((i) => i.role); for (const r of ["about", "services", "hide", "hideothers", "unhide", "undo", "redo", "cut", "copy", "paste", "selectall", "minimize", "zoom", "front", "togglefullscreen"]) assert.ok(roles.includes(r), r);
  assert.ok(items(m).every((i) => i.enabled)); assert.ok(!roles.includes("close") && !roles.includes("quit"));
  items(m).find((i) => i.label === "New chat").click(); items(m).find((i) => i.label === "Settings...").click(); assert.deepEqual(f.keys(), ["new", "settings"]); items(m).find((i) => /^Quit/.test(i.label)).click(); assert.deepEqual(f.did, ["quit"]); f.end();
}));
test("elsewhere there is none, and VS Code's stays as it is", here("linux", async () => { const f = await start(plain); assert.equal(f.electron.Menu.now, undefined); const m = {}; assert.equal(f.api.menu(m), m); f.end(); }));
test("Cmd+Q in the page asks to quit, also with a modifier too many it doesn't; Ctrl+Cmd belongs to macOS", here("darwin", async () => {
  const f = await start(plain); assert.ok(f.page.key({ key: "q", code: "KeyQ", meta: true })); assert.deepEqual(f.did, ["quit"]); assert.ok(!f.page.key({ key: "q", code: "KeyQ", control: true })); assert.ok(!f.page.key({ key: " ", code: "Space", meta: true, control: true })); assert.deepEqual(f.did, ["quit"]); f.end();
}));
test("the microphone: macOS is asked once, when voice goes on, and its No reaches the page", here("darwin", async () => {
  const f = await start(plain), s = f.electron.systemPreferences; s.says = "not-determined"; s.askForMediaAccess = async () => { s.asked++; await wait(20); s.says = "denied"; return false; };
  await f.call("win.mic", { on: false }); assert.equal(s.asked, 0); const [a, b] = await Promise.all([f.call("win.mic", { on: true }), f.call("win.mic", { on: true, busy: true })]); assert.equal(s.asked, 1); assert.equal(a.mic, "denied"); assert.equal(b.mic, "denied");
  const may = () => new Promise((r) => f.electron.session.page.ask(f.page, "media", r, { isMainFrame: true, requestingUrl: "kural://app/", mediaTypes: ["audio"] })); assert.equal(await may(), false); s.says = "granted"; assert.equal(await may(), true); assert.equal(s.asked, 1);
  assert.ok((await f.call("app.open", { what: "mic" })).ok); assert.deepEqual(f.electron.shell.opened, ["x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"]); f.end();
}));
test("on Linux nobody is asked, and there are no such settings", here("linux", async () => { const f = await start(plain); f.electron.systemPreferences = null; assert.equal((await f.call("win.mic", { on: true })).mic, "granted"); assert.equal((await f.call("app.open", { what: "mic" })).ok, false); assert.deepEqual(f.electron.shell.opened, []); f.end(); }));
test("the folder dialog says what it is for", here("darwin", async () => { const f = await start(plain); let o; f.electron.dialog.showOpenDialog = async (w, x) => ((o = x), { filePaths: ["/a"] }); assert.deepEqual((await f.call("ask.folder", { title: "Add folder" })).folders, ["/a"]); assert.equal(o.message, "Add folder"); f.end(); }));
test("let them finish, in full screen: it leaves that first", here("darwin", async () => {
  let quitting = false; const f = await start(() => ({ quitting: () => quitting })); f.host.working = { run: ["c1"], ask: [] }; f.win.full = true; quitting = true; f.win.close(); await wait(); assert.equal((await f.call("win.close", { how: "finish" })).ok, true); await wait(20); assert.deepEqual(f.win.did, ["full false", "hide"]); f.end();
}));
test("let them finish, in full screen: macOS says 'show' on the way out, and the window is hidden all the same; a card that came meanwhile brings it back", here("darwin", async () => {
  for (const card of [false, true]) {
    let quitting = false; const f = await start(() => ({ quitting: () => quitting })), w = f.win; f.host.working = { run: ["c1"], ask: [] }; w.full = true; w.setFullScreen = () => { w.emit("show"); setTimeout(() => { w.full = false; w.emit("show"); w.emit("leave-full-screen"); }, 20); };
    quitting = true; w.close(); await wait(); await f.call("win.close", { how: "finish" }); await wait(); if (card) { f.host.working = { run: [], ask: ["c1"] }; f.host.o.onWorking(); } await wait(40); assert.deepEqual(w.did, ["hide"]); assert.equal(w.visible, false);
    if (card) { await wait(350); assert.equal(w.visible, true); assert.ok(f.page.sent.some(([, n, a]) => n === "notify.click" && a.chat === "c1")); } f.end();
  }
}));
test("the three buttons stand in the middle of the bar at every zoom", here("darwin", async () => {
  const { lights } = require("../window"); assert.deepEqual([lights(40, "25.1.0"), lights(40, "24.6.0"), lights(23, "25.0.0"), lights(69, "25.0.0")], [{ x: 14, y: 13 }, { x: 13, y: 12 }, { x: 5, y: 4 }, { x: 14, y: 27 }]);
  const f = await start(plain); assert.ok(f.win.lights.y >= 12); assert.equal(f.win.sheet, 40); await f.call("win.zoom", { level: 0, bar: 48 }); assert.equal(f.win.sheet, 48); await f.call("win.zoom", { level: 1 }); assert.equal(f.win.sheet, 58); f.end();
}));

test("each workbench keeps for itself whether something in it is unsaved", () => {
  const EE = require("events"), electron = stand(), win = new electron.BrowserWindow(), frame = Object.assign(new EE(), { win, wc: null, add() {}, remove() {}, isShown: () => false }), V = require("../facade")(electron, frame, { gone() {}, wanted() {} });
  const a = V.create({}).window, b = V.create({}).window; a.setDocumentEdited(true); assert.equal(a.isDocumentEdited(), true); assert.equal(b.isDocumentEdited(), false); a.setDocumentEdited(false); assert.equal(a.isDocumentEdited(), false); assert.deepEqual(win.did, []);
});

test("Code in front: VS Code's menus with Kural's first one and its entries, one Window without a second window", () => {
  const { Menu, MenuItem } = stand(), M = (...l) => Menu.buildFromTemplate(l), theirs = M({ label: "Kural 2", submenu: [{ label: "About" }, { label: "Preferences", submenu: [{ label: "Themes" }] }, { label: "Services", role: "services", submenu: [] }, { label: "Quit" }] }, { label: "File", submenu: [{ label: "Save" }] }, { label: "Edit", submenu: [{ label: "Undo" }] }, { label: "Selection", submenu: [{ label: "Expand" }] }, { label: "View", submenu: [{ label: "Command Palette" }] }, { label: "Go", submenu: [{ label: "Back" }] }, { label: "Window", role: "window", submenu: [{ label: "Switch Window..." }] }, { label: "Help", role: "help", submenu: [{ label: "Docs" }] });
  const o = { theirs, code: true, app: "Kural 2", does() {}, quit() {} }, { build } = require("../menu"), m = build({ Menu, MenuItem }, o), all = items(m).map((i) => i.label);
  assert.deepEqual(tops(m), ["Kural 2", "File", "Edit", "Selection", "View", "Go", "Window", "Help"]); for (const t of ["Save", "New project...", "Themes", "Command Palette", "Chat", "Docs", "Bring all to front"]) assert.ok(all.includes(t), t); assert.ok(!all.includes("Switch Window...")); assert.equal(all.includes("Board"), require("../../protocol/messages.mjs").BOARD);
  assert.deepEqual(tops(build({ Menu, MenuItem }, { ...o, code: false })), ["Kural 2", "File", "Edit", "View", "Window", "Help"]); assert.deepEqual(tops(build({ Menu, MenuItem }, { ...o, theirs: new Menu() })).length, 6, "it told nothing yet");
});
test("every entry of the menu is something the page knows", async () => {
  const names = new Set(), { template } = require("../menu"), walk = (l) => l.forEach((i) => { if (i.click && !/^Quit/.test(i.label)) i.click(); if (Array.isArray(i.submenu)) walk(i.submenu); }); walk(template({ app: "Kural 2", does: (n) => names.add(n), quit() {} }));
  const run = fs.readFileSync(path.join(__dirname, "../../ui/src/core/keys.js"), "utf8"); assert.ok(names.size > 12); for (const n of names) assert.ok(run.includes(`"${n}"`), n);
});

test("a notification that doesn't come up on a Mac: by the script, and from then on at once", async () => {
  const make = require("../notes"), ran = [], e = stand(), n = make({ Notification: e.Notification, app: e.app, mac: true, wait: 20, run: (f, a) => ran.push(a.slice(-2)) });
  e.Notification.how = (x) => x.emit("show"); n.show({ id: "a", title: "T", body: "B", click() {} }); await wait(40); assert.deepEqual(ran, []);
  e.Notification.how = null; n.show({ id: "b", title: "T1", body: "-e", click() {} }); n.show({ id: "c", title: "gone", body: "", click() {} }); n.clear("c"); await wait(40); assert.deepEqual(ran, [["T1", "-e"]]); assert.equal(e.app.dock.bounces, 1);
  n.show({ id: "o", title: "-e is no option", body: "" }); assert.equal(ran.pop()[0], " -e is no option");
  const before = e.Notification.all.length; n.show({ id: "d", title: "T2", body: "" }); assert.equal(e.Notification.all.length, before); assert.equal(ran.length, 2);
  const again = make({ Notification: e.Notification, app: e.app, mac: true, wait: 1000, run: (f, a) => ran.push(a.at(-2)) }); e.Notification.how = (x) => x.emit("failed", {}, "not allowed"); again.show({ id: "x", title: "T3", body: "", click() {} }); assert.equal(ran.at(-1), "T3");
  const linux = make({ Notification: e.Notification, app: e.app, mac: false, wait: 5, run: () => ran.push("no") }); linux.show({ id: "x", title: "T", body: "", click() {} }); await wait(20); assert.ok(!ran.includes("no"));
});
