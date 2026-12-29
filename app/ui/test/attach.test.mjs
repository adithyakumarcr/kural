// No size limit: a file from the disk goes by its path, a pasted one whole, small text as words.
import test from "node:test";
import assert from "node:assert/strict";
import { chipFor, fit, TEXT } from "../src/core/attach.js"; import { mayHold } from "../../protocol/secrets.mjs"; import { page } from "./page.mjs";

const file = (body, name, type = "") => new File([body], name, { type });
const how = { picture: async () => "data:image/jpeg;base64,AA==", data: async () => "data:x;base64,AA==" };
test("by path, as words, or whole", async () => {
  assert.deepEqual(await chipFor(file("hello", "a.txt"), { path: "/d/a.txt" }, how), { k: "file", t: "a.txt", data: "hello" });
  assert.deepEqual(await chipFor(file("x".repeat(TEXT + 1), "big.log"), { path: "/d/big.log" }, how), { k: "file", t: "big.log", path: "/d/big.log", disk: true });
  assert.deepEqual(await chipFor(file(new Uint8Array([1, 0, 2]), "a.zip"), { path: "/d/a.zip" }, how), { k: "file", t: "a.zip", path: "/d/a.zip", disk: true });
  assert.deepEqual(await chipFor(file(new Uint8Array([1, 0, 2]), "a.mp3"), {}, how), { k: "file", t: "a.mp3", data: "data:x;base64,AA==", keep: true });
  assert.deepEqual(await chipFor(file("p", "p.png", "image/png"), { path: "/d/p.png" }, how), { k: "image", t: "p.png", data: "data:image/jpeg;base64,AA==", path: "/d/p.png", disk: true });
  assert.deepEqual(await chipFor(file("", "src"), { path: "/d/src", folder: true }, how), { k: "folder", t: "src", path: "/d/src", disk: true });
});
test("a file that may hold a password goes as before: its words, no path", async () => {
  assert.deepEqual(await chipFor(file("KEY=1", ".env"), { path: "/d/.env", secret: true }, how), { k: "file", t: ".env", data: "KEY=1" });
});
test("a large picture keeps its shape", () => { assert.deepEqual(fit(6000, 4000), [2000, 1333]); assert.deepEqual(fit(800, 600), [800, 600]); });
test("the page asks for the same files as the host: keys of every kind, a private folder, not an example", () => {
  for (const f of [".env", "prod.env", ".envrc", "AuthKey_1.p8", "login.kdbx", "putty.ppk", "kubeconfig", "tokens.json", "service-account.json", ".git-credentials", "id_rsa_work", "/home/sam/.ssh/config", "/home/sam/.ssh", "C:\\Users\\sam\\.aws\\config"]) assert.ok(mayHold(f), f);
  for (const f of [".env.example", "notes.txt", "secrets.js", "/home/sam/secrets/holiday.txt", "/home/sam/src/main.py"]) assert.ok(!mayHold(f), f);
});
test("a file that may hold a password waits for his yes, and names the AI it would go to; the same file twice is one chip", async () => {
  const { Composer, S, draw, reactive, nextTick } = await page("core/Composer.vue"); globalThis.innerHeight = 900; const rest = () => new Promise((r) => setTimeout(r, 20));
  const c = reactive({ id: "c1", project: "p", status: "idle", mode: "agent", model: "codex:gpt-6", parent: "", role: null, draft: { text: "", chips: [] }, items: [] }), d = draw(Composer, { of: c }), box = d.el.all("textarea")[0];
  const put = async (...files) => { box.fire("paste", { clipboardData: { getData: () => "", files } }); await rest(); }; await put(file("KEY=1", "prod.env"), file("hello", "a.txt")); await put(file("hello", "a.txt"));
  assert.deepEqual(c.draft.chips.map((x) => x.t), ["a.txt"]); assert.deepEqual(S.dialog.files, ["prod.env"]); assert.equal(S.dialog.ai, "ChatGPT"); S.dialog.add(); await rest(); assert.deepEqual(c.draft.chips.map((x) => x.t), ["a.txt", "prod.env"]); S.dialog = null; d.end();
});
