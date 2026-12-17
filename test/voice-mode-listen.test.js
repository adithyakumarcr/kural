// Voice mode, listening (Track A): the helper's real Listener (Silero VAD, faster-whisper, Smart Turn).
//   1. The Python tests (test/voice-mode/py/test_listen*.py) with the found Python: the recordings in
//      test/fixtures/voice-mode give the right turns (question, the pause, um, typing, cough, mm-hmm, push-to-talk…).
//   2. One run through the real HelperClient with engines "real": question.wav fed at the microphone's pace gives
//      vad on/off and a turn_end with the words. (Track B's voice may be missing: the helper then reports
//      engine_failed for speaking and keeps listening.)
// Both skip, saying why, without a Python that has faster-whisper and onnxruntime (CI's minimal one) or the models.
const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { testPython, MODELS } = require("./voice-mode/python");
const { filesFor, STT_MODELS, sttDir, sizeOf } = require("../extension/lib/voice-mode/listen-files");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms) => { const t = Date.now(); while (!fn()) { if (Date.now() - t > ms) throw new Error("timed out"); await sleep(20); } };

function readWav(file) {
  const b = fs.readFileSync(file);
  let at = 12;
  while (b.toString("ascii", at, at + 4) !== "data") at += 8 + b.readUInt32LE(at + 4);
  const n = b.readUInt32LE(at + 4) / 2;
  return Int16Array.from({ length: n }, (_, i) => b.readInt16LE(at + 8 + i * 2));
}

(async () => {
  await check("listen-files: every model's files are pinned to a commit, with a size and a SHA-256", () => {
    assert.deepStrictEqual(STT_MODELS, ["tiny.en", "base.en", "small.en"]);
    for (const m of STT_MODELS) {
      const files = filesFor(m);
      assert.deepStrictEqual(files.map((f) => path.basename(f.file)), ["config.json", "model.bin", "tokenizer.json", "vocabulary.txt", "smart-turn-v3.2-cpu.onnx"]);
      for (const f of files) {
        assert.match(f.url, /^https:\/\/huggingface\.co\/[\w.-]+\/[\w.-]+\/resolve\/[0-9a-f]{40}\//, f.url);
        assert.match(f.sha256, /^[0-9a-f]{64}$/);
        assert.ok(Number.isInteger(f.size) && f.size > 0);
        assert.ok(f.name && !path.isAbsolute(f.file) && !f.file.includes(".."));
      }
      assert.ok(files.slice(0, 4).every((f) => f.file.startsWith(`${sttDir(m)}/`) && f.url.includes(`Systran/faster-whisper-${m}/`)));
      assert.deepStrictEqual(files.map((f) => f.name), ["sttConfig", "sttModel", "sttTokenizer", "sttVocabulary", "smartTurn"]);
    }
    const st = filesFor("base.en")[4];
    assert.strictEqual(st.sha256, "2bb026316b14a660486a75b1733cd3fbab8c2fd0314dc9af7be49f8cca967e4f");
    assert.strictEqual(st.size, 8679182);
    assert.ok(st.url.includes("/pipecat-ai/smart-turn-v3/resolve/f766f81d3cfdf7737ac64aad813d91bbfd56bf93/"));
    assert.strictEqual(filesFor("large-v3"), null);
    assert.ok(sizeOf("base.en") > 150e6 && sizeOf("base.en") < 170e6);
  });

  // The cached development copies (build/voice-dev/models), when there are any, match the pins.
  await check("listen-files: the development copies match the pins (where present)", () => {
    const crypto = require("crypto");
    let n = 0;
    for (const m of STT_MODELS) {
      const snaps = path.join(MODELS, "whisper", `models--Systran--faster-whisper-${m}`, "snapshots");
      if (!fs.existsSync(snaps)) continue;
      for (const f of filesFor(m).slice(0, 4)) {
        const commit = f.url.split("/resolve/")[1].split("/")[0];
        const p = path.join(snaps, commit, path.basename(f.file));
        if (!fs.existsSync(p) || path.basename(f.file) === "model.bin") { if (fs.existsSync(p)) assert.strictEqual(fs.statSync(p).size, f.size, p); continue; }
        assert.strictEqual(crypto.createHash("sha256").update(fs.readFileSync(p)).digest("hex"), f.sha256, p);
        n++;
      }
    }
    if (!n) console.log("     (no development copies to compare)");
  });

  const py = testPython({ need: ["numpy", "faster_whisper", "onnxruntime"] });
  if (!py) {
    console.log("     (skipping the listening runs: no Python with numpy, faster_whisper and onnxruntime; scripts/voice-mode/dev-env.sh)");
  } else {
    await check("the Python listening tests pass (test/voice-mode/py/test_listen*.py)", () => {
      const r = spawnSync(py, ["-s", "-m", "unittest", "discover", "-v", "-s", path.join(__dirname, "voice-mode/py"), "-p", "test_listen*.py"],
        { encoding: "utf8", timeout: 15 * 60 * 1000, env: { ...process.env, PYTHONDONTWRITEBYTECODE: "1" } });
      const out = `${r.stdout || ""}${r.stderr || ""}`;
      // (verbose unittest: "test_x (module.Class)", maybe its docstring's first line, then "... ok")
      for (const m of out.matchAll(/^(test_\w+) \([\w.]+\)(?:\n[^\n]*?)? \.\.\. ([^\n]+)$/gm)) console.log(`     ${m[2].padEnd(18).slice(0, 18)} ${m[1]}`);
      if (r.status !== 0) throw new Error(`unittest exited ${r.status}${r.signal ? ` (${r.signal})` : ""}\n${out.slice(-4000)}`);
      assert.match(out, /\nOK/);
    });

    const { HelperClient } = require("../extension/lib/voice-mode/helper-client");
    const whisper = path.join(MODELS, "whisper"), smart = path.join(MODELS, "smart-turn", "smart-turn-v3.2-cpu.onnx");
    const have = fs.existsSync(path.join(whisper, "models--Systran--faster-whisper-base.en")) && fs.existsSync(smart);
    if (!have) console.log(`     (skipping the helper run: no base.en / Smart Turn under ${MODELS})`);
    else await check("the real helper (engines: real): question.wav at the microphone's pace → vad on/off → turn_end", async () => {
      const h = new HelperClient({ python: py }), got = [], errors = [];
      for (const e of ["vad", "partial", "turn_end", "utterance_dropped"]) h.on(e, (p) => got.push([e, p, Date.now()]));
      h.on("error", (e) => errors.push(e));
      const t0 = Date.now();
      const ready = await h.start({ engines: "real", stt: { model: "base.en", modelDir: whisper }, turn: { smartTurnPath: smart } });
      const startMs = Date.now() - t0;
      try {
        assert.strictEqual(ready.models.vad, "silero-v6");
        assert.strictEqual(ready.models.stt, "faster-whisper base.en");
        assert.strictEqual(ready.models.turn, "smart-turn-v3.2");
        assert.ok(errors.every((e) => !e.fatal), JSON.stringify(errors));
        const pcm = readWav(path.join(__dirname, "fixtures/voice-mode/question.wav"));
        const t1 = Date.now();
        for (let seq = 0, at = 0; at + 512 <= pcm.length; seq++, at += 512) {
          h.audio(seq, pcm.subarray(at, at + 512));
          const wait = t1 + (seq + 1) * 32 - Date.now();
          if (wait > 0) await sleep(wait);
        }
        await until(() => got.some((g) => g[0] === "turn_end"), 20000);
        const vads = got.filter((g) => g[0] === "vad").map((g) => g[1].speaking);
        assert.deepStrictEqual(vads, [true, false]);
        const te = got.find((g) => g[0] === "turn_end")[1];
        assert.strictEqual(te.text.toLowerCase().replace(/[^a-z ]/g, ""), "what does the build script do");
        assert.strictEqual(te.utt, 1);
        assert.ok(got.findIndex((g) => g[0] === "partial") < got.findIndex((g) => g[0] === "turn_end"), "a partial first");
        // (speech ends 2.21 s into the recording: how long after that, on the wall clock, the turn ended)
        const after = got.find((g) => g[0] === "turn_end")[2] - (t1 + 2210);
        console.log(`     helper ready in ${startMs} ms; turn_end ${after} ms after the speech ended (${te.reason}, sttMs ${te.sttMs})`);
        assert.ok(await h.ping());
      } finally {
        await h.stop();
      }
    });
  }

  if (failed) { console.error(`${failed} failed`); process.exit(1); }
})();
