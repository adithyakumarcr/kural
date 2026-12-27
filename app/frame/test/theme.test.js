const test = require("node:test"), eq = require("node:assert/strict").equal, { dress } = require("../theme");
test("Kural's theme is changed, everything else stays", () => { const t = '{\n  // mine\n  "workbench.colorTheme": "Kural Dark",\n  "a": 1,\n}'; eq(dress(t, false, true), t.replace("Dark", "Light")); eq(dress(t, true, true), null); });
test("another theme is replaced by Kural's", () => eq(dress('{"workbench.colorTheme":"Solarized Light"}', true, true), '{"workbench.colorTheme":"Kural Dark"}'));
test("no file, an empty one, one without a theme", () => { for (const t of ["", "{}", "{\n}"]) eq(JSON.parse(dress(t, false, true))["workbench.colorTheme"], "Kural Light"); const o = JSON.parse(dress('{ "b": 2 }', false, true)); eq(o.b, 2); eq(o["workbench.colorTheme"], "Kural Light"); eq(dress("nonsense", false, true), null); });
test("following the computer ends when it wants something else", () => { const t = '{"workbench.colorTheme":"Kural Dark","window.autoDetectColorScheme":true}'; eq(dress(t, false, true).includes("false"), true); eq(dress(t, true, true), null); });

test("VS Code's own zoom setting is Kural's level, and the rest of the file stays", () => {
  const assert = require("node:assert/strict"), { zoomed } = require("../theme");
  assert.equal(zoomed("", 0), null); assert.equal(zoomed('{ "a": 1 }', 0), null);
  assert.equal(zoomed("", 1.5), '{\n    "window.zoomLevel": 1.5\n}\n');
  assert.equal(zoomed('{\n    // mine\n    "a": 1\n}', -1), '{\n    "window.zoomLevel": -1,\n    // mine\n    "a": 1\n}');
  assert.equal(zoomed('{ "window.zoomLevel": 2, "a": 1 }', 0), '{ "window.zoomLevel": 0, "a": 1 }');
  assert.equal(zoomed('{ "window.zoomLevel": 2 }', 2), null);
});
