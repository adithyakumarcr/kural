const test = require("node:test"), eq = require("node:assert").deepEqual, { toCode } = require("../keys");
const k = (t, code, key) => { const p = t.split("+"), last = p.pop(); return { control: p.includes("ctrl"), shift: p.includes("shift"), alt: p.includes("alt"), meta: p.includes("cmd"), key: key ?? last, code: code || (/^[a-z]$/.test(last) ? "Key" + last.toUpperCase() : /^\d$/.test(last) ? "Digit" + last : last) }; };
test("VS Code's shortcuts leave the chat box", () => { for (const t of ["ctrl+shift+p", "ctrl+shift+f", "ctrl+shift+e", "ctrl+shift+g", "ctrl+shift+x", "ctrl+j", "ctrl+b", "ctrl+s", "F1", "F5", "shift+F5", "F11"]) eq(!!toCode(k(t)), true, t); eq(toCode(k("ctrl+`", "Backquote")).keyCode, "`"); });
test("text and Kural's own stay", () => { for (const t of ["a", "shift+a", "ctrl+a", "ctrl+c", "ctrl+v", "ctrl+x", "ctrl+z", "ctrl+y", "ctrl+shift+z", "ctrl+shift+v", "ctrl+f", "ctrl+p", "ctrl+k", "ctrl+l", "ctrl+w", "ctrl+t", "ctrl+shift+t", "ctrl+\\", "ctrl+alt+n", "ctrl+Enter", "ctrl+Backspace", "ctrl+ArrowLeft", "Escape", "Tab", "alt+F4", "ctrl+0"]) eq(toCode(k(t)), null, t); });
test("a German keyboard: the letter decides what is text, the place is what VS Code gets", () => { eq(toCode(k("ctrl+z", "KeyY")), null); eq(toCode(k("ctrl+shift+y", "KeyZ")).keyCode, "Z"); });
test("Mac: Cmd, and Ctrl+` stays Ctrl", () => { eq(toCode(k("cmd+shift+p"), true).modifiers, ["shift", "meta"]); eq(toCode(k("ctrl+a"), true), null); eq(toCode(k("ctrl+`", "Backquote"), true).modifiers, ["control"]); });

test("zoom: by the printed key and on the number pad, never VS Code's other keys", () => {
  const assert = require("node:assert/strict"), { zoomKey } = require("../keys"), k = (key, code, more = {}) => zoomKey({ key, code, control: true, alt: false, shift: false, meta: false, ...more });
  assert.deepEqual([k("=", "Equal"), k("+", "Equal", { shift: true }), k("+", "NumpadAdd"), k("+", "BracketRight"), k("-", "Minus"), k("-", "NumpadSubtract"), k("0", "Digit0"), k("à", "Digit0"), k("0", "Numpad0")], ["zoomIn", "zoomIn", "zoomIn", "zoomIn", "zoomOut", "zoomOut", "zoomReset", "zoomReset", "zoomReset"]);
  assert.deepEqual([k("_", "Minus", { shift: true }), k("Insert", "Numpad0"), k("=", "Equal", { alt: true }), k("-", "Minus", { control: false }), k(")", "Digit0", { shift: true })], ["", "", "", "", ""]);
  assert.equal(zoomKey({ key: "=", code: "Equal", meta: true, control: false }, true), "zoomIn");
});
test("Mac: hide, minimise, quit and the next window are the menu bar's, also beside the code", () => { for (const [t, c] of [["cmd+h"], ["cmd+m"], ["cmd+q"], ["cmd+`", "Backquote"]]) eq(toCode(k(t, c), true), null, t); for (const t of ["cmd+b", "cmd+j", "cmd+s", "cmd+shift+m"]) eq(!!toCode(k(t), true), true, t); for (const t of ["ctrl+h", "ctrl+m"]) eq(!!toCode(k(t)), true, t); });
test("what a key is called: Cmd on a Mac, and never with Ctrl held too", () => { const { keyName } = require("../keys"), n = (t, mac, c) => keyName(k(t, c), mac); eq([n("cmd+p", true), n("cmd+q", true), n("cmd+alt+n", true), n("cmd+Space", true), n("ctrl+cmd+Space", true), n("ctrl+cmd+f", true), n("ctrl+p", true), n("ctrl+Tab", true)], ["ctrl+p", "ctrl+q", "ctrl+alt+n", "ctrl+space", "", "", "", "ctrl+tab"]); eq([n("ctrl+p"), n("ctrl+1"), n("ctrl+shift+p"), n("ctrl+Space")], ["ctrl+p", "ctrl+1", "", "ctrl+space"]); });
test("Alt K, also where it types a sign of its own, and nothing else with Alt", () => { const { keyName } = require("../keys"); eq([keyName(k("alt+k")), keyName(k("alt+k", "KeyK", "˚"), true), keyName(k("alt+j")), keyName(k("alt+shift+k")), keyName(k("ctrl+alt+k")), keyName(k("k")), keyName(k("alt+t", "KeyK"))], ["alt+k", "alt+k", "", "", "ctrl+alt+k", "", ""]); });

test("Ctrl held and Tab again goes on past a project that shows its Code; with Ctrl pressed anew it is VS Code's", () => {
  const w = require("../keys").walk(), tab = { type: "keyDown", key: "Tab", control: true }, up = { type: "keyUp", key: "Control", control: false };
  eq(w.code(tab), false); w.page(tab); eq(w.code({ ...tab, type: "keyUp" }), true); eq(w.code(tab), true); eq(w.code(up), false); eq(w.code(tab), false);
  w.page(tab); w.page(up); eq(w.code(tab), false); w.page(tab); eq(w.code({ type: "keyDown", key: "a", control: false }), false);
});
