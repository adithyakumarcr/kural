// Live check of voice mode's mouth (needs `claude` installed and logged in; a few Haiku requests): the real Talker
// (two warm `claude` processes), the real Chunker, and, when the dev Python and the voice's files are there, the real
// helper making the first chunk's audio. Per turn: Haiku's first token, the first chunk's text ready, the first audio
// made (TTS ms), and the whole chain from "the turn starts" (end of your speech, minus speech-to-text) to the first
// audio. Also checks a delegation and a stop come out as tags, not speech.
// Run: node test/voice-mode/talker.live.js            (KURAL_VOICE_TTS_DIR / KURAL_VOICE_PYTHON to point elsewhere)
const Module = require("module");
const path = require("path");
const fs = require("fs");
const orig = Module._load;
const vscode = { window: { createOutputChannel: () => ({ appendLine() {} }) }, workspace: { workspaceFolders: [], isTrusted: true, getConfiguration: () => ({ get: (k, d) => d, inspect: () => undefined }), onDidChangeConfiguration: () => ({ dispose() {} }) },
  env: {}, commands: { executeCommand: async () => {} }, Uri: { file: (f) => ({ scheme: "file", fsPath: f }) }, EventEmitter: class { constructor() { this.event = () => {}; } fire() {} } };
Module._load = function (req, ...a) { return req === "vscode" ? vscode : orig.call(this, req, ...a); };
const ext = path.resolve(__dirname, "../../extension");
const claude = require(ext + "/lib/ai/claude.js");
claude.setSetupGate(() => true);
const { Talker } = require(ext + "/lib/voice-mode/talker");
const { Chunker } = require(ext + "/lib/voice-mode/chunker");
const { HelperClient } = require(ext + "/lib/voice-mode/helper-client");
const { testPython, MODELS } = require("./python");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TTS_DIR = process.env.KURAL_VOICE_TTS_DIR || path.join(MODELS, "supertonic");

const TURNS = [
  { kind: "user", text: "Hey, what's the difference between let and const in JavaScript?" },
  { kind: "user", text: "Can you rename the function parseTokens to tokenize everywhere in the project?", job: null, expect: "delegate" },
  { kind: "user", text: "Actually, stop that.", job: { running: true, step: "Searching the project for parseTokens", changed: [] }, expect: "stop_job" },
  { kind: "job_done", text: "Renamed parseTokens to tokenize in 4 files: src/parser.js, src/index.js, test/parser.test.js and README.md. All 112 tests pass.", job: null },
  { kind: "user", text: "Thanks. How long did the tests take, roughly?", job: null },
];

(async () => {
  const py = testPython({ need: ["numpy", "onnxruntime"] });
  let helper = null;
  if (py && fs.existsSync(path.join(TTS_DIR, "vector_estimator.onnx"))) {
    helper = new HelperClient({ python: py, log: () => {} });
    // (Without Track A's listener in this branch the helper reports "listening: …" and goes on with the voice.)
    helper.on("error", (e) => { if (!/listening/.test(e.message)) console.error("helper error:", e.message); });
    const t = Date.now();
    try {
      const ready = await helper.start({ tts: { dir: TTS_DIR }, stt: {}, turn: {} });
      console.log(`helper ready in ${Date.now() - t} ms: ${JSON.stringify(ready.models)}`);
    } catch (e) { console.log(`(no voice: ${e.message})`); helper = null; }
  } else console.log("(no voice: no dev Python with onnxruntime, or no Supertonic files; only the talker is measured)");

  const logs = [];
  const talker = new Talker({ model: () => process.env.TALKER_MODEL || "haiku", log: (l) => logs.push(l) });
  const t0 = Date.now();
  if (!talker.warm()) { console.error("claude isn't available (findClaude found nothing?)"); process.exit(1); }
  await sleep(4000);   // the two processes start (1-3 s each), like voice mode does when you press the button
  console.log(`talker warm (waited ${Date.now() - t0} ms)\n`);

  const history = [];
  const rows = [];
  let turnId = 0;
  for (const turn of TURNS) {
    // The helper makes speech one request at a time, in order: the last turn's chunks not made yet are dropped, as the
    // conductor does (in real use you'd have heard that turn before the next one starts).
    if (helper && turnId) helper.cancel(turnId);
    turnId++;
    const chunker = new Chunker();
    const r = { turnId, kind: turn.kind, text: turn.text, firstToken: null, firstChunk: null, firstChunkText: "", firstAudioMade: null, ttsMs: null, pieces: [], tags: [], said: "" };
    const started = Date.now();
    let chunkId = 0;
    const speak = (pieces) => {
      for (const p of pieces) {
        r.pieces.push(p.spoken);
        if (r.firstChunk === null) { r.firstChunk = Date.now() - started; r.firstChunkText = p.spoken; }
        if (helper) helper.speak({ turnId, chunkId, text: p.spoken, first: chunkId === 0 });
        chunkId++;
      }
    };
    const audio = helper ? new Promise((resolve) => {
      const on = (a) => { if (a.turnId !== turnId || a.chunkId !== 0) return; helper.off("audio", on); r.firstAudioMade = Date.now() - started; r.ttsMs = a.ms; r.audioSec = a.pcm.length / a.sampleRate; resolve(); };
      helper.on("audio", on);
    }) : Promise.resolve();
    const done = new Promise((resolve) => {
      const onText = (e) => { if (e.turnId === turnId) speak(chunker.push(e.text)); };
      const onDelegate = (e) => { if (e.turnId === turnId) r.tags.push(`delegate: ${e.task}`); };
      const onStop = (e) => { if (e.turnId === turnId) r.tags.push("stop_job"); };
      const end = (e, failed) => {
        if (e.turnId !== turnId) return;
        for (const [n, f] of [["text", onText], ["delegate", onDelegate], ["stop_job", onStop], ["done", onDone], ["failed", onFail]]) talker.off(n, f);
        if (failed) r.error = e.message; else { r.firstToken = e.firstTokenMs; r.said = e.text; speak(chunker.end()); }
        resolve();
      };
      const onDone = (e) => end(e, false), onFail = (e) => end(e, true);
      talker.on("text", onText); talker.on("delegate", onDelegate); talker.on("stop_job", onStop); talker.on("done", onDone); talker.on("failed", onFail);
    });
    talker.start({ turnId, kind: turn.kind, text: turn.text, history: history.slice(), context: { job: turn.job || null } });
    await done;
    if (helper && r.pieces.length) await Promise.race([audio, sleep(10000)]);
    if (turn.kind === "user") history.push({ role: "user", text: turn.text });
    if (r.said) history.push({ role: "assistant", text: r.said });
    rows.push(r);
    console.log(`turn ${turnId} (${turn.kind}): ${JSON.stringify(turn.text)}`);
    if (r.error) console.log(`  FAILED: ${r.error}`);
    console.log(`  said: ${JSON.stringify(r.said)}`);
    if (r.tags.length) console.log(`  tags: ${r.tags.join(" | ")}`);
    console.log(`  first token ${r.firstToken} ms · first chunk ready ${r.firstChunk} ms (${JSON.stringify(r.firstChunkText)}) · ${helper ? `first audio made ${r.firstAudioMade} ms (TTS ${r.ttsMs} ms for ${r.audioSec && r.audioSec.toFixed(2)} s)` : "no voice"}`);
    if (turn.expect && !r.tags.some((t) => t.startsWith(turn.expect))) console.log(`  NOTE: expected a ${turn.expect} tag`);
    if (/<\/?(delegate|stop_job)/.test(r.said + r.pieces.join(" "))) console.log("  FAIL: a tag reached the voice");
    await sleep(300);
  }

  const ok = rows.filter((r) => !r.error && r.firstToken != null);
  const med = (xs) => { const s = xs.filter((x) => x != null).sort((a, b) => a - b); return s.length ? s[Math.floor(s.length / 2)] : null; };
  console.log("\n| Turn | Kind | First token | First chunk text ready | First audio made | TTS (first chunk) | First chunk |");
  console.log("|---|---|---|---|---|---|---|");
  for (const r of rows) console.log(`| ${r.turnId} | ${r.kind} | ${r.firstToken ?? "-"} ms | ${r.firstChunk ?? "-"} ms | ${r.firstAudioMade ?? "-"} ms | ${r.ttsMs ?? "-"} ms | ${JSON.stringify(r.firstChunkText)} |`);
  console.log(`\nmedian: first token ${med(ok.map((r) => r.firstToken))} ms, first chunk ${med(ok.map((r) => r.firstChunk))} ms, first audio ${med(ok.map((r) => r.firstAudioMade))} ms`);
  talker.stop();
  if (helper) await helper.stop();
  const bad = rows.filter((r) => r.error).length + rows.filter((r, i) => TURNS[i].expect && !r.tags.some((t) => t.startsWith(TURNS[i].expect))).length;
  process.exit(bad ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
