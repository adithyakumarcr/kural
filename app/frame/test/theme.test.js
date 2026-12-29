const test = require("node:test"), eq = require("node:assert/strict").equal, { dress } = require("../theme");
test("Kural's theme is changed, everything else stays", () => { const t = '{\n  // mine\n  "workbench.colorTheme": "Kural Dark",\n  "a": 1,\n}'; eq(dress(t, false, true), t.replace("Dark", "Light")); eq(dress(t, true, true), null); });
test("another theme is replaced by Kural's", () => eq(dress('{"workbench.colorTheme":"Solarized Light"}', true, true), '{"workbench.colorTheme":"Kural Dark"}'));
test("no file, an empty one, one without a theme", () => { for (const t of ["", "{}", "{\n}"]) eq(JSON.parse(dress(t, false, true))["workbench.colorTheme"], "Kural Light"); const o = JSON.parse(dress('{ "b": 2 }', false, true)); eq(o.b, 2); eq(o["workbench.colorTheme"], "Kural Light"); eq(dress("nonsense", false, true), null); });
test("the editor is shown once there is something in it and it wears Kural's theme: not its empty areas, not VS Code's bare colours with the blue bar", async () => {
  const { wears, open } = require("../theme"), bare = "monaco-workbench linux vs-dark", ours = `${bare} kural-kural-bridge-themes-kural-dark-json`, his = `${bare} vscode-theme-defaults-themes-dark_modern-json`;
  eq(wears(bare, true), false); eq(wears(ours, true), true); eq(wears(ours, false), false); eq(wears("monaco-workbench vs kural-kural-bridge-themes-kural-light-json", false), true); eq(wears(bare, undefined), false); eq(wears(his, undefined), true); eq(wears(his, true), false);
  let cls = bare, parts = null, there = false, shown = 0; const splash = { style: {} }, wc = { isDestroyed: () => false, executeJavaScript: async (js) => new Function("document", `return ${js}`)({ querySelector: (q) => (there && q === ".monaco-workbench" ? { className: cls, querySelector: (n) => (n === ".part.editor" ? parts : null) } : null), getElementById: () => splash }) }, still = async () => { await new Promise((r) => setTimeout(r, 90)); eq(shown, 0); };
  const done = open(wc, true, () => shown++, () => 0); await still(); there = true; await still(); cls = ours; await still(); parts = {}; await done; eq(shown, 1); eq(splash.style.display, "none");
  let ready = 0; cls = his; const late = open(wc, true, () => shown++, () => ready, 60); await new Promise((r) => setTimeout(r, 90)); eq(shown, 1); ready = Date.now(); await late; eq(shown, 2);      // a theme of his own that Kural didn't expect: never for ever
});
test("following the computer ends when it wants something else", () => { const t = '{"workbench.colorTheme":"Kural Dark","window.autoDetectColorScheme":true}'; eq(dress(t, false, true).includes("false"), true); eq(dress(t, true, true), null); });

test("VS Code's own zoom setting is Kural's level, and the rest of the file stays", () => {
  const assert = require("node:assert/strict"), { zoomed } = require("../theme");
  assert.equal(zoomed("", 0), null); assert.equal(zoomed('{ "a": 1 }', 0), null);
  assert.equal(zoomed("", 1.5), '{\n    "window.zoomLevel": 1.5\n}\n');
  assert.equal(zoomed('{\n    // mine\n    "a": 1\n}', -1), '{\n    "window.zoomLevel": -1,\n    // mine\n    "a": 1\n}');
  assert.equal(zoomed('{ "window.zoomLevel": 2, "a": 1 }', 0), '{ "window.zoomLevel": 0, "a": 1 }');
  assert.equal(zoomed('{ "window.zoomLevel": 2 }', 2), null);
});
