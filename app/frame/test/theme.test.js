const test = require("node:test"), eq = require("node:assert/strict").equal, { dress } = require("../theme");
test("Kural's theme is changed, everything else stays", () => { const t = '{\n  // mine\n  "workbench.colorTheme": "Kural Dark",\n  "a": 1,\n}'; eq(dress(t, false, true), t.replace("Dark", "Light")); eq(dress(t, true, true), null); });
test("another theme is replaced by Kural's", () => eq(dress('{"workbench.colorTheme":"Solarized Light"}', true, true), '{"workbench.colorTheme":"Kural Dark"}'));
test("no file, an empty one, one without a theme", () => { for (const t of ["", "{}", "{\n}"]) eq(JSON.parse(dress(t, false, true))["workbench.colorTheme"], "Kural Light"); const o = JSON.parse(dress('{ "b": 2 }', false, true)); eq(o.b, 2); eq(o["workbench.colorTheme"], "Kural Light"); eq(dress("nonsense", false, true), null); });
test("the editor is shown once it wears Kural's theme, not in VS Code's bare colours with the blue bar", async () => {
  const { wears, open } = require("../theme"), bare = "monaco-workbench linux vs-dark", ours = `${bare} kural-kural-bridge-themes-kural-dark-json`;
  eq(wears(false, bare, true), false); eq(wears(false, ours, true), true); eq(wears(false, ours, false), false); eq(wears(true, "vs-dark", true), true); eq(wears(true, "vs", true), false); eq(wears(false, "monaco-workbench vs kural-kural-bridge-themes-kural-light-json", false), true);
  let cls = bare, shown = 0; const wc = { isDestroyed: () => false, executeJavaScript: async (js) => new Function("document", `return ${js}`)({ querySelector: () => ({ className: cls, querySelector: () => null }), getElementById: () => null }) }, done = open(wc, true, () => shown++, () => 0);
  await new Promise((r) => setTimeout(r, 90)); eq(shown, 0); cls = ours; await done; eq(shown, 1);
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
