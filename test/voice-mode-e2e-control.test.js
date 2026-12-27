// Voice mode's test-only control socket (extension/lib/voice-mode/e2e-control.js): off unless KURAL_VOICE_E2E=1 and the
// folder exists; answers only the commands it was given (a name like "constructor" or "__proto__" never reaches an
// object's built-in methods: CodeQL js/unvalidated-dynamic-method-call); an answer that isn't JSON is an error, not a hang.
const assert = require("assert");
const fs = require("fs");
const net = require("net");
const os = require("os");
const path = require("path");
const { start, e2eDir, E2EControl } = require("../extension/lib/voice-mode/e2e-control");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

function ask(dir, reqs) {
  return new Promise((resolve, reject) => {
    const s = net.createConnection(path.join(dir, "control.sock"));
    let buf = "";
    s.on("error", reject);
    s.on("data", (d) => { buf += d; const lines = buf.split("\n").filter(Boolean); if (lines.length >= reqs.length) { s.end(); resolve(lines.map((l) => JSON.parse(l)).sort((a, b) => a.id - b.id)); } });
    s.on("connect", () => { for (const r of reqs) s.write(JSON.stringify(r) + "\n"); });
  });
}

(async () => {
  await check("off without KURAL_VOICE_E2E=1 or without the folder", () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kvm-e2e-"));
    assert.strictEqual(e2eDir({}), null);
    assert.strictEqual(e2eDir({ KURAL_VOICE_E2E: "1" }), null);
    assert.strictEqual(e2eDir({ KURAL_VOICE_E2E: "1", KURAL_VOICE_E2E_DIR: path.join(dir, "missing") }), null);
    assert.strictEqual(start({ ping: () => 1 }, () => {}, { KURAL_VOICE_E2E: "0", KURAL_VOICE_E2E_DIR: dir }), null);
    assert.strictEqual(e2eDir({ KURAL_VOICE_E2E: "1", KURAL_VOICE_E2E_DIR: dir }), dir);
    fs.rmSync(dir, { recursive: true });
  });

  // (The control is for the end-to-end tests on Linux. Windows has no sockets as files, only pipes.)
  if (process.platform === "win32") console.log("skip only its own commands answer: no socket files on Windows");
  else await check("only its own commands answer; built-in names and non-JSON answers are errors", async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kvm-e2e-"));
    const loop = {}; loop.self = loop;
    const c = new E2EControl(dir, { ping: () => "pong", loop: () => loop }).listen();
    await new Promise((r) => setTimeout(r, 100));
    assert.strictEqual(fs.statSync(path.join(dir, "control.sock")).mode & 0o777, 0o600);
    const got = await ask(dir, [{ id: 1, cmd: "ping" }, { id: 2, cmd: "constructor" }, { id: 3, cmd: "__proto__" }, { id: 4, cmd: "toString" }, { id: 5, cmd: "loop" }, { id: 6, cmd: 7 }]);
    assert.deepStrictEqual(got[0], { id: 1, ok: true, result: "pong" });
    for (const r of got.slice(1, 4)) assert.match(r.error, /unknown command/);
    assert.match(got[4].error, /isn't JSON/);
    assert.match(got[5].error, /unknown command 7/);
    c.close(); fs.rmSync(dir, { recursive: true });
  });

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
})();
