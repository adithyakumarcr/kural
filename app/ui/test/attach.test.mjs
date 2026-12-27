// No size limit: a file from the disk goes by its path, a pasted one whole, small text as words.
import test from "node:test";
import assert from "node:assert/strict";
import { chipFor, fit, TEXT } from "../src/core/attach.js";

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
