const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), fresh = require("../fresh");
test("another build of Kural: what VS Code kept of the built-in extensions goes once, and nothing else", (t) => {
  const d = fs.mkdtempSync(path.join(os.tmpdir(), "kural-f-")), user = path.join(d, "user"), app = path.join(d, "app/kural/app"), data = path.join(user, "kural"), one = path.join(user, "CachedProfilesData/__default__profile__"), kept = path.join(one, "extensions.builtin.cache"), his = path.join(one, "extensions.user.cache"); t.after(() => fs.rmSync(d, { recursive: true }));
  for (const x of [app, data, one]) fs.mkdirSync(x, { recursive: true }); const put = () => { fs.writeFileSync(kept, "{}"); fs.writeFileSync(his, "{}"); }, v = (n) => fs.writeFileSync(path.join(app, "package.json"), JSON.stringify({ version: n }));
  fs.writeFileSync(path.join(d, "app/product.json"), "{}"); v("2.0.0-alpha.3"); put(); assert.equal(fresh({ user, data, app }), true); assert.ok(!fs.existsSync(kept)); assert.ok(fs.existsSync(his));
  put(); assert.equal(fresh({ user, data, app }), false); assert.ok(fs.existsSync(kept)); v("2.0.0-alpha.5"); assert.equal(fresh({ user, data, app }), true); assert.ok(!fs.existsSync(kept));
  put(); fs.utimesSync(path.join(d, "app/product.json"), 1e9, 1e9); fresh({ user, data, app }); assert.ok(!fs.existsSync(kept), "the same version built once more"); assert.equal(fresh({ user, data, app: path.join(d, "none") }), false);
});
