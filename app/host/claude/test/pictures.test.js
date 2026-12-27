// Pictures in the chat: only real ones, only from where they may come from.
const test = require("node:test"), assert = require("node:assert"), fs = require("fs"), path = require("path"), os = require("os"), http = require("http");
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGNgYGD4DwABBAEAX+XDSwAAAABJRU5ErkJggg==", "base64");

test("chat.picture and picture.save", async (t) => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "kural-pic-")); t.after(() => fs.rmSync(tmp, { recursive: true, force: true }));
  const put = (p, b = PNG) => { const f = path.join(tmp, p); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, b); return f; };
  put("work/cell/a b.png"); put("work/cell/plots/p.png"); put("work/notes.png"); put("work/cell/.ssh/k.png"); put("work/cell/secrets.svg", "<svg/>"); put("work/cell/t.png", "just words, no picture at all"); put("work/cell/huge.png", Buffer.concat([PNG, Buffer.alloc(13e6)]));
  put("work/cell/d.svg", '<?xml version="1.0"?><svg xmlns="http://www.w3.org/2000/svg"/>'); put("out/o.png"); put("chat/made.png"); put("given/g.png"); fs.symlinkSync(path.join(tmp, "out/o.png"), path.join(tmp, "work/cell/link.png")); fs.symlinkSync(path.join(tmp, "work/cell/.ssh/k.png"), path.join(tmp, "work/cell/pretty.png"));
  const dir = path.join(tmp, "work/cell"), project = { id: "p", repos: [{ id: "cell", name: "cell", dir }] };
  const items = [{ k: "me", chips: [{ k: "file", path: path.join(tmp, "given/g.png") }, { k: "image", t: "My shot", data: `data:image/png;base64,${PNG.toString("base64")}` }, { k: "image", t: "Screenshot", data: `data:image/png;base64,${PNG.toString("base64")}` }] }];
  const x = { project, c: { items }, folder: path.join(tmp, "work"), p: null };
  const ctx = { S: { projects: [project] }, areas: { ai: { dir: () => path.join(tmp, "chat") } }, no: (why, t2) => Object.assign(new Error(t2), { why, t: t2 }) };
  const h = require("../pictures")(ctx, () => x), ask = (p, where = { id: "c" }) => Promise.resolve().then(() => h["chat.picture"]({ ...where, path: p }));
  for (const p of ["cell/a b.png", "cell/a%20b.png", "a b.png", "plots/p.png", "cell/plots/p.png", "notes.png", path.join(dir, "plots/p.png"), "made.png", path.join(tmp, "given/g.png"), "g.png", "Screenshot", "My%20shot", "cell/d.svg"]) assert.match((await ask(p)).url, /^data:image\/(png|svg\+xml);base64,/, p);
  assert.match((await ask("plots/p.png", { project: "p" })).url, /^data:/);
  for (const [p, why] of [["cell/.ssh/k.png", /closed/], ["pretty.png", /closed/], ["secrets.svg", /closed/], ["link.png", /outside/], [path.join(tmp, "out/o.png"), /outside/], ["../out/o.png", /outside|no such/], ["t.png", /not a picture/], ["huge.png", /too large/], ["no.png", /no such/], ["file:///etc/passwd", /./]]) await assert.rejects(ask(p), why.source === "." ? (e) => e.why === "gone" : why, p);
  await assert.rejects(ask("made.png", { project: "p" }), /no such/);
  // the web: never a device in his network, by whatever way
  let asked = 0; const srv = http.createServer((q, r) => { asked++; r.end(PNG); }); await new Promise((ok) => srv.listen(0, "127.0.0.1", ok)); t.after(() => srv.close()); const port = srv.address().port;
  for (const h2 of ["127.0.0.1", "localhost", "[::1]", "2130706433", "0x7f.1", "[::ffff:127.0.0.1]"]) await assert.rejects(ask(`http://${h2}:${port}/a.png`), /your network/, h2); assert.equal(asked, 0);
  const { isFar } = require("../pictures"); for (const ip of ["10.0.0.4", "192.168.2.13", "172.20.0.1", "169.254.1.1", "100.100.1.1", "0.0.0.0", "239.1.1.1", "::1", "fe80::1", "fd00::1", "::ffff:10.0.0.1", "64:ff9b::a00:1", "2002:a00:1::"]) assert.equal(isFar(ip), false, ip); for (const ip of ["93.184.216.34", "172.32.0.1", "2606:4700::1111"]) assert.equal(isFar(ip), true, ip);
  const web = require("../pictures")(ctx, () => x, async (u) => ({ b: u.endsWith("a.png") ? PNG : Buffer.from("<html> a page, no picture"), name: "a.png" }))["chat.picture"];
  assert.equal((await web({ id: "c", path: "https://example.com/a.png" })).name, "a.png"); await assert.rejects(web({ id: "c", path: "https://example.com/x" }), /no picture/);
  const data = (await ask("notes.png")).url, one = h["picture.save"]({ data, name: "../n.png", folder: tmp }), two = h["picture.save"]({ data, name: "n.png", folder: tmp });
  assert.deepEqual([path.relative(tmp, one.path), path.relative(tmp, two.path)], ["n.png", "n (1).png"]);
  assert.throws(() => h["picture.save"]({ data: "data:image/png;base64,aGVsbG8gd29ybGQgaGVsbG8=", name: "x", folder: tmp }), /not a picture/);
});
