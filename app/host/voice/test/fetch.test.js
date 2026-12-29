// Getting the voice files, against a small server here instead of the real ones: progress, cancel, going on, no network, no room, a damaged file.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path"), http = require("http"), crypto = require("crypto"), make = require("../fetch"), F = require("../files");
const sha = (b) => crypto.createHash("sha256").update(b).digest("hex"), A = crypto.randomBytes(300000), B = Buffer.from("small");
async function setup(t, more = {}) {
  const dir = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "kural-fetch-")), "voice"), asked = [], S = { cut: 0, bad: "", slow: 0 }, body = { "/a": A, "/b": B, "/uv.tar.gz": Buffer.from("uv") };
  const srv = http.createServer(async (q, r) => { const from = +(/bytes=(\d+)-/.exec(q.headers.range || "")?.[1] || 0), all = S.bad === q.url ? Buffer.alloc(body[q.url].length) : body[q.url]; asked.push([q.url, from]); if (S.away || (S.gone && !S.cut)) return r.destroy(); if (S.status) { r.writeHead(S.status); return r.end(); } r.writeHead(from ? 206 : 200, { "content-length": all.length - from }); let b = all.subarray(from); if (S.cut && q.url === "/a") { const n = S.cut; S.cut = 0; r.write(b.subarray(0, n)); return setTimeout(() => r.destroy(), 30); }
    for (; b.length; b = b.subarray(20000)) { r.write(b.subarray(0, 20000)); if (S.slow) await new Promise((x) => setTimeout(x, S.slow)); } r.end(); });
  await new Promise((r) => srv.listen(0, "127.0.0.1", r)); const url = `http://127.0.0.1:${srv.address().port}`, ran = []; t.after(() => { srv.closeAllConnections(); srv.close(); fs.rmSync(path.dirname(dir), { recursive: true, force: true }); });
  const files = [{ file: "whisper/a.bin", url: `${url}/a`, size: A.length, sha256: sha(A) }, { file: "supertonic/b.json", url: `${url}/b`, size: B.length, sha256: sha(B) }], uv = { file: "uv.tar.gz", url: `${url}/uv.tar.gz`, sha256: sha(Buffer.from("uv")) };
  const exec = async (f, args) => { ran.push([path.basename(f), ...args]); if (S.fail && args[0] === S.fail) throw new Error("error sending request for url"); if (args[0] === "venv") { fs.mkdirSync(path.join(dir, "python-env", process.platform === "win32" ? "Scripts" : "bin"), { recursive: true }); fs.writeFileSync(path.join(dir, "python-env", ...(process.platform === "win32" ? ["Scripts", "python.exe"] : ["bin", "python"])), ""); } };
  const store = () => make({ dir, env: {}, files, uv, exec, free: () => 1e12, ...more }); return { dir, S, asked, ran, srv, files, store, s: store() };
}
test("everything once: progress up to all of it, and a second time nothing is asked for", async (t) => {
  const x = await setup(t), p = []; assert.equal(x.s.have(), false); await x.s.get({ onProgress: (n, all) => p.push([n, all]) }); assert.equal(x.s.have(), true); assert.deepEqual(p.at(-1), [x.s.total, x.s.total]); for (let i = 1; i < p.length; i++) assert.ok(p[i][0] >= p[i - 1][0], "it never goes back");
  assert.ok(x.ran.some((r) => r.includes("--require-hashes"))); const n = x.asked.length, again = x.store(); assert.equal(again.have(), true); await again.get(); assert.equal(x.asked.length, n); assert.deepEqual(fs.readFileSync(path.join(x.dir, "models", "whisper", "a.bin")), A);
});
test("he cancels: what is there stays, and the next time goes on from there", async (t) => {
  const x = await setup(t); x.S.slow = 15; const c = new AbortController(); await assert.rejects(x.s.get({ signal: c.signal, onProgress: () => { const f = path.join(x.dir, "models", "whisper", "a.bin.part"); if (fs.existsSync(f) && fs.statSync(f).size > 60000) c.abort(); } }), (e) => e.stopped); assert.equal(x.s.have(), false); x.S.slow = 0;
  const part = fs.statSync(path.join(x.dir, "models", "whisper", "a.bin.part")).size; assert.equal(x.store().missing(), A.length - part + B.length, "what is really still missing"); assert.equal(x.s.missing(), x.store().missing());
  await x.store().get(); assert.equal(x.store().missing(), 0); const l = x.asked.filter((a) => a[0] === "/a"); assert.equal(l.length, 2); assert.ok(l[1][1] >= 60000, `from ${l[1][1]}`); assert.equal(x.store().have(), true);
});
test("the connection breaks: it goes on by itself; when it stays away a sentence, and it goes on later", async (t) => {
  const x = await setup(t); x.S.cut = 100000; await x.s.get(); const l = x.asked.filter((a) => a[0] === "/a"); assert.equal(l.length, 2); assert.ok(l[1][1] > 0, "from where it stopped");
  const y = await setup(t, { patience: 200 }); y.S.cut = 100000; const get = y.s.get({ onProgress: () => { if (!y.S.cut && !y.S.away) y.S.away = true; } }); await assert.rejects(get, (e) => !/undefined|ECONN|fetch/.test(e.message) && /internet connection is gone/.test(e.message)); y.S.away = false; await y.s.get(); assert.ok(y.asked.filter((a) => a[0] === "/a").at(-1)[1] > 0);
  const z = await setup(t); z.S.cut = 100000; const c = new AbortController(); setTimeout(() => c.abort(), 300); z.S.gone = true; await assert.rejects(z.s.get({ signal: c.signal }), (e) => e.stopped, "Cancel counts at once while it waits");
});
test("the disk runs full on the way, or the network answers in the server's place: said, and nothing half stays on a full disk", async (t) => {
  const real = globalThis.fetch; t.after(() => { globalThis.fetch = real; }); const x = await setup(t), as = (e) => { globalThis.fetch = async (u, o) => { if (!String(u).endsWith("/a")) return real(u, o); if (e.code === "ENOSPC") return new Response(new ReadableStream({ start(c) { c.enqueue(new Uint8Array(1000)); setTimeout(() => c.error(e), 20); } })); throw Object.assign(new TypeError("fetch failed"), { cause: e }); }; };
  as(Object.assign(new Error("ENOSPC: no space left on device, write"), { code: "ENOSPC" })); await assert.rejects(x.s.get(), /not enough room/); assert.ok(!fs.existsSync(path.join(x.dir, "models", "whisper", "a.bin.part")));
  for (const code of ["SELF_SIGNED_CERT_IN_CHAIN", "ERR_TLS_CERT_ALTNAME_INVALID", "UNABLE_TO_VERIFY_LEAF_SIGNATURE"]) { as(Object.assign(new Error("x"), { code })); await assert.rejects(x.s.get(), /^Error: The download was refused: this network/); }
  const u = await setup(t, { exec: async () => { throw new Error("uv pip: error sending request for url (https://pypi.org/simple/av/): invalid peer certificate: UnknownIssuer"); } }); globalThis.fetch = real; await assert.rejects(u.s.get(), /^Error: The download was refused/, "uv says it in its own words");
  as(Object.assign(new Error("something odd"), { code: "ODD" })); await assert.rejects(x.s.get(), /could not be fetched: something odd/);
});
test("no network at all", async (t) => { const x = await setup(t); x.srv.closeAllConnections(); await new Promise((r) => x.srv.close(r)); await assert.rejects(x.s.get(), /Voice mode isn’t complete: the internet connection is gone. What is here stays/); });
test("no network while the packages come", async (t) => { const x = await setup(t); x.S.fail = "pip"; await assert.rejects(x.s.get(), /internet connection/); assert.equal(x.s.have(), false); x.S.fail = ""; await x.s.get(); assert.equal(x.s.have(), true); });
test("no room: he hears how much it needs, and nothing is fetched", async (t) => { const x = await setup(t, { free: () => 5e6 }); await assert.rejects(x.s.get(), /not enough room on the disk. Voice needs .* (GB|MB), 5 MB are free/); assert.equal(x.asked.length, 0); });
test("a damaged file is never used", async (t) => { const x = await setup(t); x.S.bad = "/a"; await assert.rejects(x.s.get(), /arrived damaged/); assert.ok(!fs.existsSync(path.join(x.dir, "models", "whisper", "a.bin"))); x.S.bad = ""; await x.s.get(); assert.equal(x.s.have(), true); });
test("uv that was unpacked only half, when he cancelled or Kural was closed, is never started", async (t) => {
  let half = true; const x = await setup(t, { exec: async (f, args) => { const box = args[args.indexOf("-C") + 1]; if (args[0] === "-xf") { fs.writeFileSync(path.join(box, process.platform === "win32" ? "uv.exe" : "uv"), half ? "ha" : "whole"); if (half) { half = false; throw new Error("killed"); } return; } if (!/^uv(\.exe)?$/.test(path.basename(f))) return; /* a Mac asks its own programs first */ seen.push(fs.readFileSync(f, "utf8")); throw new Error("enough"); } }), seen = [];
  await assert.rejects(x.s.get()); await assert.rejects(x.s.get(), /enough/); assert.deepEqual(seen, ["whole"]);
});
test("the server says no", async (t) => { const x = await setup(t); x.S.status = 503; await assert.rejects(x.s.get(), /doesn’t answer \(503\)/); });
test("a file that changed on the disk is not trusted", async (t) => { const x = await setup(t); await x.s.get(); const b = path.join(x.dir, "models", "supertonic", "b.json"), later = Date.now() / 1000 + 2; fs.writeFileSync(b, "smalL"); fs.utimesSync(b, later, later); assert.equal(x.store().have(), false); await x.store().get(); assert.equal(fs.readFileSync(path.join(x.dir, "models", "supertonic", "b.json"), "utf8"), "small"); });
test("remove takes only voice's own folder", async (t) => { const x = await setup(t); await x.s.get(); const other = path.join(path.dirname(x.dir), "state.json"); fs.writeFileSync(other, "{}"); x.s.remove(); assert.ok(!fs.existsSync(x.dir)); assert.ok(fs.existsSync(other)); assert.equal(x.s.have(), false); });
test("ten voices, every file with its size and hash, from the two known places", () => {
  assert.equal(F.NAMES.length, 10); assert.equal(new Set(F.NAMES.map((n) => n.t)).size, 10); for (const n of F.NAMES) { assert.match(n.t, /^\S.{1,14}$/); assert.match(n.about, /^[A-Z].{8,60}[^.]$/); assert.ok(F.FILES.some((f) => f.file === `supertonic/${n.id}.json`)); }
  for (const f of F.FILES) { assert.match(f.sha256, /^[0-9a-f]{64}$/); assert.ok(f.size > 0); assert.match(f.url, /^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\//); }
});

// Mac and Windows from here: the platform is told
test("Windows: its own tar opens the .zip, not the one of Git Bash, and a file that the virus scanner still reads is no failure", async (t) => {
  const x = await setup(t, { platform: "win32", exec: async (f) => { first ||= f; throw new Error("enough"); } }), was = fs.renameSync, system = Object.getOwnPropertyDescriptor(process, "platform"); let first = "", held = 3; t.after(() => { fs.renameSync = was; Object.defineProperty(process, "platform", system); });
  Object.defineProperty(process, "platform", { ...system, value: "win32" }); fs.renameSync = (a, b) => { if (held-- > 0) throw Object.assign(new Error("held"), { code: "EPERM" }); return was(a, b); };
  await assert.rejects(x.s.get()); assert.match(first, /System32.tar\.exe$/); assert.ok(held < 0);
});
test("a Mac older than macOS 14 hears it before anything is fetched", async (t) => { const x = await setup(t, { platform: "darwin", release: "22.6.0" }); await assert.rejects(x.s.get(), { message: "Voice needs macOS 14 or newer." }); assert.equal(x.asked.length, 0); });
test("a Mac without Apple's developer tools: uv finds a tool that does nothing, not the one that opens Apple's window", { skip: process.platform === "win32" && "a file has no right to be run there" }, async (t) => {
  for (const have of [false, true]) {
    const paths = [], x = await setup(t, { platform: "darwin", release: "23.0.0", exec: async (f, args, more) => { if (args[0] === "-p") { if (!have) throw new Error("no tools"); return; }
      if (path.basename(f) === "uv") { const d = (more.env.PATH || "/none").split(":")[0], tool = path.join(d, "install_name_tool"); paths.push(fs.existsSync(tool) ? fs.statSync(tool).mode & 0o111 : 0); if (args[0] === "pip") assert.ok(args.includes("--compile-bytecode")); }
      if (args[0] === "venv") { fs.mkdirSync(path.join(x.dir, "python-env/bin"), { recursive: true }); fs.writeFileSync(path.join(x.dir, "python-env/bin/python"), ""); } } });
    await x.s.get(); assert.equal(paths.length, 3); assert.ok(paths.every((m) => (have ? !m : m === 0o111)), `${have} ${paths}`); assert.ok(!fs.existsSync(path.join(x.dir, "tools")));
  }
});
test("the size is told per system", async (t) => { const mac = await setup(t, { platform: "darwin" }), linux = await setup(t, { platform: "linux" }); assert.ok(mac.s.total < linux.s.total); });
