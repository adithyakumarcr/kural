// The preview without an app and with one that stopped, and the command that starts it.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs";
const { Preview, Project, S, nextTick, draw } = await page("views/chat/Preview.vue", "views/Project.vue"), { whyOf } = await import("../src/core/words.js");
window.kural = { frame: { call: async () => ({ ok: true }), on() {} } };
const begin = (apps) => Object.assign(S, { app: true, projects: [{ id: "p", name: "P", folders: [], repos: ["web", "notes"].map((id) => ({ id, name: id, dir: `/x/${id}`, trust: "yes", access: "edit" })) }], projectId: "p", chatId: null, page: "chat", right: "preview", narrow: false, pages: {}, apps: { p: apps } });

test("why an app stopped: its own words, not the number it ended with", () => {
  const out = ["$ node a.js", "node:internal/modules:1", "  throw err;", "Error: Cannot find module '/x/a.js'", "    at Module._load (node:internal)", "  code: 'MODULE_NOT_FOUND',"], note = "It ended with code 1.";
  assert.equal(whyOf({ out, note }), "Error: Cannot find module '/x/a.js'"); assert.equal(whyOf({ out: ["Traceback (most recent call last):", '  File "a.py"', "ModuleNotFoundError: No module named 'flask'"], note }), "ModuleNotFoundError: No module named 'flask'"); assert.equal(whyOf({ out: ["error: unknown option '--x'"], note }), "error: unknown option '--x'");
  assert.equal(whyOf({ out: ["$ x", "0 errors", "done"], note }), note); assert.equal(whyOf({ out: ["error: x: y"], note: "The command wasn't found." }), "The command wasn't found."); assert.equal(whyOf({ note: "Something else already uses port 3000." }), "Something else already uses port 3000."); assert.equal(whyOf({}), "");
});
test("a port somebody else has: the reason is there although the app never said a word", async () => {
  begin([{ id: "web", repo: "web", cmd: "npm start", url: "http://localhost:3000/", at: "http://localhost:3000/", state: "crash", out: [], note: "Something else already uses port 3000." }]); const d = draw(Preview, {}); await nextTick(); assert.match(d.el.textContent, /Stopped with an error.*Something else already uses port 3000\..*Start again/s); d.end();
});
test("no app is known: Preview asks for the command itself; a wrong one is changed there", async () => {
  const sent = []; window.kural = { frame: { call: async () => ({ ok: true }), on() {} } };
  begin([]); let d = draw(Preview, {}); await nextTick(); const f = (n) => d.el.all("input").find((i) => i.getAttribute("aria-label") === n), btn = (t) => d.el.all("button").find((b) => b.textContent.trim() === t);
  assert.ok(f("Command that starts web")); assert.ok(f("Address of web")); assert.ok(btn("Start")); d.end();
  begin([{ id: "web", repo: "web", cmd: "npm start", url: "", at: "", state: "crash", out: [], note: "The command wasn't found." }]); d = draw(Preview, {}); await nextTick(); btn("Change command").click(); await nextTick(); assert.equal(f("Command that starts web").value, "npm start"); btn("Cancel").click(); await nextTick(); assert.match(d.el.textContent, /Stopped with an error/); d.end();
  d = draw(Project, {}); await nextTick(); assert.doesNotMatch(d.el.textContent, /Commands/); d.end();
});
test("the width of the right side is there again after the next start; nonsense isn't", async () => {
  const was = globalThis.localStorage, kept = { "kural.rightShare": "37.5" }; Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); } } });
  try { const a = (await import("../src/views/chat/share.js?1")).share; assert.equal(a.value, 37.5); a.value = 52; await new Promise((r) => setTimeout(r, 260)); assert.equal((await import("../src/views/chat/share.js?2")).share.value, 52); kept["kural.rightShare"] = "900"; assert.equal((await import("../src/views/chat/share.js?3")).share.value, 46); } finally { globalThis.localStorage = was; }
});
test("the app he chose of several is in front again after the next start; one that is gone isn't", async () => {
  const was = globalThis.localStorage, kept = {}; Object.defineProperty(globalThis, "localStorage", { configurable: true, writable: true, value: { getItem: (k) => kept[k] ?? null, setItem: (k, v) => { kept[k] = String(v); }, removeItem: (k) => { delete kept[k]; } } });
  const app = (id, cmd) => ({ id, repo: id, cmd, state: "off", out: [] }), api = app("web", "npm start"), panel = app("notes", "npm run dev"), says = async () => { const d = draw(Preview, {}); await nextTick(); const t = d.el.textContent; d.end(); return t; };
  try {
    begin([api, panel]); S.pv.app = {}; assert.match(await says(), /npm start/); S.menu = "pv-app"; const d = draw(Preview, {}); await nextTick(); d.el.all("button").find((b) => b.getAttribute("role") === "menuitem" && /notes/.test(b.textContent)).click(); await nextTick(); d.end();
    S.pv.app = {}; /* a new start */ assert.match(await says(), /npm run dev/); await new Promise((r) => setTimeout(r, 400)); assert.deepEqual(JSON.parse(kept["kural.previewApp"]), { p: "notes" }); S.apps = { p: [api] }; assert.match(await says(), /npm start/);
  } finally { globalThis.localStorage = was; S.menu = null; S.pv.app = {}; }
});
