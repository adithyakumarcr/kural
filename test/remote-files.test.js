// Photos and documents from the phone (lib/remote/files.js) and their download (lib/remote/telegram.js download): which
// are taken, the bytes must be what they claim, safe names, the 20 MB limit, the token never in an error.
const assert = require("assert");
const files = require("../extension/lib/remote/files");
const { Telegram } = require("../extension/lib/remote/telegram");
const { FakeTelegram, TOKEN } = require("./fake-telegram");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(16)]);
const JPG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]);
const GIF = Buffer.from("GIF89a....");
const WEBP = Buffer.concat([Buffer.from("RIFF"), Buffer.alloc(4), Buffer.from("WEBPVP8 ")]);

(async () => {
  await check("kinds by name: pictures, PDFs, text and code; nothing else", () => {
    for (const [n, k] of [["a.PNG", "image"], ["b.jpeg", "image"], ["c.webp", "image"], ["d.pdf", "pdf"], ["e.ts", "text"], ["f.md", "text"],
      ["Dockerfile", "text"], ["g.yaml", "text"], ["h.zip", null], ["i.exe", null], ["j.mp4", null], ["k.docx", null], ["", null]])
      assert.strictEqual(files.kindByName(n), k, n);
    assert.strictEqual(files.kindByName("x.bin", "text/plain"), "text");
    assert.strictEqual(files.kindByName("x", "application/pdf"), "pdf");
  });

  await check("a message's file: the biggest photo under 20 MB, or the document", () => {
    const m = { photo: [{ file_id: "s", width: 90, height: 90, file_size: 10 }, { file_id: "m", width: 800, height: 600, file_size: 100 }, { file_id: "huge", width: 9000, height: 9000, file_size: 30 * 1024 * 1024 }] };
    assert.deepStrictEqual(files.fileOf(m), { fileId: "m", kind: "image", name: null, size: 100, photo: true });
    assert.deepStrictEqual(files.fileOf({ document: { file_id: "d", file_name: "a.pdf", mime_type: "application/pdf", file_size: 5 } }),
      { fileId: "d", kind: "pdf", name: "a.pdf", size: 5, photo: false });
    assert.strictEqual(files.fileOf({ document: { file_id: "d", file_name: "a.zip" } }).kind, null);
    for (const x of [null, {}, { text: "hi" }, { voice: { file_id: "v" } }, { photo: [] }, { photo: [{}] }, { document: {} }]) assert.strictEqual(files.fileOf(x), null);
  });

  await check("the bytes decide: a picture, a PDF, or UTF-8 text without NUL bytes", () => {
    for (const b of [PNG, JPG, GIF, WEBP]) assert.ok(files.sniff(b, "image"));
    assert.ok(!files.sniff(Buffer.from("MZ\x90\x00"), "image"));
    assert.ok(!files.sniff(Buffer.from("<svg onload=alert(1)>"), "image"));
    assert.ok(files.sniff(Buffer.from("%PDF-1.7"), "pdf"));
    assert.ok(!files.sniff(PNG, "pdf"));
    assert.ok(files.sniff(Buffer.from("const ä = 1;\n"), "text"));
    assert.ok(!files.sniff(Buffer.from([0x61, 0x00, 0x62]), "text"));
    assert.ok(!files.sniff(Buffer.from([0xc3, 0x28]), "text"));   // (not UTF-8)
    assert.ok(!files.sniff(Buffer.alloc(0), "text"));
    assert.ok(!files.sniff(PNG, null));
  });

  await check("safe names: no folders or odd characters, the right extension, at most 80 characters", () => {
    assert.strictEqual(files.safeName(null, "image", PNG, 2), "photo-2.png");
    assert.strictEqual(files.safeName(null, "image", JPG, 1), "photo-1.jpg");
    assert.strictEqual(files.safeName("../../etc/passwd.md", "text", null), "passwd.md");
    assert.strictEqual(files.safeName("..\\..\\x.md", "text", null), "x.md");
    assert.strictEqual(files.safeName("re\u202eport.md", "text", null), "report.md");
    assert.strictEqual(files.safeName("a:b*c?.md", "text", null), "a_b_c_.md");
    assert.strictEqual(files.safeName(".env", "text", null), "env");
    assert.strictEqual(files.safeName("cat.txt", "image", PNG), "cat.txt.png");
    assert.strictEqual(files.safeName("scan", "pdf", null), "scan.pdf");
    const long = files.safeName("x".repeat(200) + ".pdf", "pdf", null);
    assert.ok(long.length <= 80 && long.endsWith(".pdf"));
  });

  await check("download: the bytes back; too big refused; the token in no error", async () => {
    const fake = new FakeTelegram(); const base = await fake.start();
    const tg = new Telegram({ token: TOKEN, base });
    const id = fake.addFile(PNG);
    assert.ok((await tg.download(id)).equals(PNG));
    const big = fake.addFile(Buffer.alloc(10), 21 * 1024 * 1024);
    const e1 = await tg.download(big).catch((e) => e);
    assert.match(e1.message, /too big|400/);
    const small = fake.addFile(Buffer.alloc(2000));
    const e2 = await tg.download(small, { max: 1000 }).catch((e) => e);
    assert.match(e2.message, /too big/);
    const e3 = await tg.download("nope").catch((e) => e);
    for (const e of [e1, e2, e3]) assert.ok(!e.message.includes(TOKEN.split(":")[1]), e.message);
    await fake.stop();
  });

  await check("download: a file path that leaves Telegram's file folder is refused", async () => {
    const tg = new Telegram({ token: TOKEN, base: "http://127.0.0.1:9", fetchImpl: async (url) => {
      if (/getFile/.test(url)) return new Response(JSON.stringify({ ok: true, result: { file_path: "../bot123/getMe" } }));
      throw new Error("must not fetch " + url);
    } });
    assert.match((await tg.download("x").catch((e) => e)).message, /no usable file path/);
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
  process.exit(0);
})();
