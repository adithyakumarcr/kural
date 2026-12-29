// The page on Windows: a folder is the same one by other letters or slashes, and what the AI writes as web\a.js is web/a.js.
import test from "node:test"; import assert from "node:assert/strict"; import { page } from "./page.mjs";
let frame; window.kural = { frame: { on: (f) => (frame = f), call: async () => ({}) } }; 
const { Rich, S, actions: A, draw, nextTick } = await page("views/chat/Rich.vue"), sent = [], tick = () => new Promise((r) => setTimeout(r, 20));
let back; A.boot(); A.call.use({ send: (m) => { sent.push([m.name, m.args]); if (m.name !== "app.hello") setTimeout(() => back?.({ r: m.c, v: { ok: !m.name.startsWith("chat."), v: {} } })); }, on: (f) => (back = f) });
const repo = (id, dir) => ({ id, name: id, dir, trust: "yes", access: "edit" }), P = "C:\\Users\\Ö Ä\\Cell"; S.projects = [{ id: "p", name: "Cell", color: 1, folder: P, folders: [], repos: [repo("api", `${P}\\api`), repo("web", `${P}\\web`)] }]; S.projectId = "p";

test("a folder that is in the project isn't added again; on Linux other letters are another folder", async () => {
  S.os = "win"; for (const f of ["c:\\users\\ö ä\\cell\\API", "C:/Users/Ö Ä/Cell/api/", `${P}\\api\\`]) { sent.length = 0; await A.addFolders("p", [f]); assert.deepEqual(sent, [], f); } await A.addFolders("p", ["D:\\x", "d:/X/"]); assert.deepEqual(sent, [["project.addRepo", { id: "p", folder: "D:\\x" }]]);
  assert.ok(A.sameFolder("\\\\Srv\\s\\a", "//srv/S/a/")); assert.ok(!A.sameFolder(undefined, P)); S.os = "ubuntu"; assert.ok(!A.sameFolder("/w/A", "/w/a")); assert.ok(A.sameFolder("/w/a/", "/w/a"));
});
test("Kural opened with a folder that is a project goes there without a question", () => {
  S.os = "win"; S.ready = true; for (const folders of [["c:\\users\\ö ä\\cell"], ["C:/Users/Ö Ä/Cell/api"]]) { S.dialog = null; frame("open.ask", { folders }); assert.notEqual(S.dialog?.name, "open", folders[0]); } frame("open.ask", { folders: ["c:\\users\\ö ä\\other"] }); assert.equal(S.dialog?.name, "open"); S.dialog = null;
});
test("a file in an answer opens, also when the AI writes it Windows' way", async () => {
  S.os = "win"; const d = draw(Rich, { t: "See `web\\src\\b.js:4` and [a](api\\src\\a.js:7), not `C:\\x`." }); await nextTick(); const l = d.el.all("button"); assert.equal(l.length, 2, d.el.textContent); sent.length = 0; for (const b of l) b.click(); await tick();
  assert.deepEqual(sent.filter((x) => x[0] === "files.open").map(([, a]) => [a.path, a.line]), [["web/src/b.js", 4], ["api/src/a.js", 7]]); d.end();
});
test("Kural opened with a file: of a project it stands in Code, of another folder it comes after the question, one that isn't there is said", async () => {
  S.os = "win"; S.dialog = null; sent.length = 0; frame("open.ask", { folders: [], files: ["c:\\users\\ö ä\\cell\\web\\src\\b.js"] }); await tick(); assert.equal(S.dialog?.name, undefined); assert.deepEqual(sent.filter((x) => x[0] === "files.open").map(([, a]) => a.path), ["web/src/b.js"]);
  frame("open.ask", { folders: [], files: ["D:\\other\\c.py"] }); assert.deepEqual([S.dialog?.name, S.dialog?.folders, S.dialog?.files], ["open", ["D:\\other"], ["D:\\other\\c.py"]]); S.dialog = null;
  S.toasts?.splice?.(0); frame("open.ask", { folders: [], missing: ["D:\\gone\\c.py"] }); assert.equal(S.dialog, null); assert.ok(JSON.stringify(S.toast ?? S.toasts).includes("c.py isn’t there."));
});
