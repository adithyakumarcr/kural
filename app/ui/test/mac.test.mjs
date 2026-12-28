// The page on a Mac: its keys and what the titles call them.
import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
const noop = () => {};
globalThis.window = { location: { search: "?speed=200" }, addEventListener: noop }; globalThis.addEventListener = noop; globalThis.matchMedia = () => ({ matches: false, addEventListener: noop });
globalThis.document = { createElement: () => ({}), documentElement: { dataset: {}, style: { setProperty: noop }, classList: { toggle: noop } }, visibilityState: "visible", activeElement: null };
const { S, wandKey, isWand, alt } = await import("../src/core/store.js"), { press, run } = await import("../src/core/keys.js");
const key = (o) => ({ key: "", code: "", altKey: false, ctrlKey: false, metaKey: false, shiftKey: false, repeat: false, stopped: false, preventDefault() { this.stopped = true; }, stopPropagation: noop, ...o });
const on = (os, f) => () => { const was = S.os; S.os = os; S.quick = null; try { f(); } finally { S.os = was; S.quick = null; } };

test("Ctrl Cmd Space and Ctrl Cmd F stay with macOS; Cmd P opens the search box", on("mac", () => {
  const e = key({ key: " ", code: "Space", metaKey: true, ctrlKey: true }); assert.equal(press(e), false); assert.ok(!e.stopped && !S.quick); assert.equal(press(key({ key: "p", code: "KeyP", ctrlKey: true })), false);
  const p = key({ key: "p", code: "KeyP", metaKey: true }); assert.ok(press(p) && p.stopped && S.quick);
}));
test("on Linux Ctrl Space opens it as before; AltGr with a letter on Windows is a letter", on("ubuntu", () => {
  assert.ok(press(key({ key: " ", code: "Space", ctrlKey: true }))); assert.ok(S.quick); S.quick = null; const e = key({ key: "ń", code: "KeyN", ctrlKey: true, altKey: true, getModifierState: (n) => n === "AltGraph" }); assert.equal(press(e), false); assert.ok(!e.stopped);
}));
test("Option E writes the euro sign; Ctrl Option E is the wand, and Alt E elsewhere", () => {
  const e = (o) => isWand(key({ code: "KeyE", altKey: true, ...o })); on("mac", () => { assert.ok(!e({ key: "€" })); assert.ok(e({ key: "€", ctrlKey: true })); assert.equal(wandKey.value, "⌃⌥E"); assert.equal(alt.value, "⌥"); })();
  on("ubuntu", () => { assert.ok(e({ key: "e" })); assert.ok(!e({ key: "e", ctrlKey: true })); assert.equal(wandKey.value, "Alt E"); })();
});
test("the menu bar's entries do something, and nothing without a project where there is nothing to do", on("mac", () => { const p = S.projectId; S.projectId = ""; run("folders"); run("close"); S.projectId = p; run("shortcuts"); assert.equal(S.page, "settings"); assert.ok(S.showKeys); }));
test("the menu bar opens nothing behind a question in the middle", on("mac", () => { const page = S.page; S.dialog = { name: "x" }; for (const n of ["project", "folders", "close", "welcome", "shortcuts"]) run(n); assert.deepEqual([S.dialog?.name, S.page], ["x", page]); S.page = "chat"; run("welcome"); assert.equal(S.page, "chat"); S.dialog = null; run("welcome"); assert.equal(S.page, "welcome"); }));
test("no title names a PC's keys by hand", () => {
  const dir = new URL("../src/", import.meta.url), bad = []; for (const f of fs.readdirSync(dir, { recursive: true })) if (/\.vue$/.test(f) && !/AppMenu/.test(f)) for (const m of fs.readFileSync(new URL(f, dir), "utf8").matchAll(/(?:title|aria-label)="[^"]*\b(?:Ctrl|Alt)[ +][A-Z\\][^"]*"/g)) bad.push(`${f}: ${m[0]}`); assert.deepEqual(bad, []);
});
