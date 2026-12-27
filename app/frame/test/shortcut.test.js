const { test } = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), shortcut = require("../shortcut");
test("Windows: the shortcut in the Start menu gets the program's id once; nobody else's is touched", (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "k2-lnk-")); t.after(() => fs.rmSync(d, { recursive: true, force: true })); const menu = path.join(d, "roaming/Microsoft/Windows/Start Menu/Programs"), app = path.join(d, "p/resources/app/kural/app");
  fs.mkdirSync(menu, { recursive: true }); fs.mkdirSync(app, { recursive: true }); fs.writeFileSync(path.join(d, "p/resources/app/product.json"), JSON.stringify({ win32AppUserModelId: "Kural.Kural2" }));
  let link = { target: "C:\\P\\Kural.exe" }; const wrote = [], shell = { readShortcutLink: () => link, writeShortcutLink: (f, how, o) => { wrote.push([path.basename(f), how, o]); link = { ...link, ...o }; return true; } };
  const run = (o) => shortcut({ shell, packed: true, app, exe: "c:\\p\\kural.exe", appdata: path.join(d, "roaming"), platform: "win32", ...o });
  assert.equal(run(), false, "no shortcut, nothing to do"); fs.writeFileSync(path.join(menu, "Kural.lnk"), "x");
  assert.equal(run({ platform: "linux" }), false); assert.equal(run({ packed: false }), false); assert.equal(run({ exe: "D:\\other.exe" }), false); assert.equal(wrote.length, 0);
  assert.equal(run(), true); assert.deepEqual(wrote, [["Kural.lnk", "update", { target: "c:\\p\\kural.exe", appUserModelId: "Kural.Kural2" }]]); assert.equal(run(), false); assert.equal(wrote.length, 1);
  shell.readShortcutLink = () => { throw new Error("broken"); }; assert.equal(run(), false, "a broken one never stops the start");
});
