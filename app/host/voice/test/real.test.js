// The real helper with the real models, through the host. Skips without them (KURAL_VOICE_PYTHON and KURAL_VOICE_MODELS). Times are not
// judged here: other tests run beside it (latency.js measures them).
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { wav, real, wait } = require("./bench"), FIX = path.join(__dirname, "../../../../test/fixtures");
const READY = process.env.KURAL_VOICE_PYTHON && fs.existsSync(process.env.KURAL_VOICE_PYTHON) && fs.existsSync(path.join(process.env.KURAL_VOICE_MODELS || "/none", "supertonic")), skip = READY ? false : "the voice models are not here";
test("one word again and again is Whisper caught in a loop, not somebody who repeats himself", { skip }, () => {
  const py = "import json,sys; sys.path.insert(0, sys.argv[1]); from kural_voice.stt import again_and_again as a; print(json.dumps([a(t) for t in json.loads(sys.argv[2])]))", ask = (l) => JSON.parse(require("child_process").execFileSync(process.env.KURAL_VOICE_PYTHON, ["-c", py, path.join(__dirname, "../helper"), JSON.stringify(l)], { encoding: "utf8" }));
  assert.deepEqual(ask(["go go go go go go go", "Show changes. Show changes. Show changes. Show changes. Show changes.", "no no no, stop", "Go back.", "one two three four five six", ""]), [true, true, false, false, false, false]);
  // caught also after its longest look: 56 times "Open preflow" went to Claude, and no file was opened
  const once = py.replace("again_and_again as a", "once as a"), said = (l) => JSON.parse(require("child_process").execFileSync(process.env.KURAL_VOICE_PYTHON, ["-c", once, path.join(__dirname, "../helper"), JSON.stringify(l)], { encoding: "utf8" }));
  assert.deepEqual(said([`${"Open preflow, ".repeat(55)}Open pre`, "no no no, stop", "Go back."]), ["Open preflow", "no no no, stop", "Go back."]);
});

const plain = (t) => t.toLowerCase().replace(/[^a-z ]/g, "").trim(), get = (f) => wav(path.join(FIX, f)).pcm;

const to16 = (pcm, rate) => Int16Array.from({ length: Math.floor((pcm.length * 16000) / rate) }, (_, i) => { const a = Math.floor((i * rate) / 16000), b = Math.floor(((i + 1) * rate) / 16000); let s = 0; for (let k = a; k < b; k++) s += pcm[k]; return s / (b - a); });

test("sound in, words out; text in, sound out", { skip, timeout: 240000 }, async (t) => {
  const x = await real(); t.after(async () => { await x.h.close(); fs.rmSync(x.data, { recursive: true, force: true }); }); const V = () => x.h.ctx.S.voice; await x.h.handlers["voice.set"]({ set: { on: true } }); await x.until(() => V().state === "ready");
  const asked = []; x.h.ctx.areas.quick = { ready() {}, talk: async (p, _, { more }) => { asked.push(p); const t = /<said>([^]*?)<\/said>/.exec(p)?.[1].trim() || ""; more(/tokenizer/.test(t) ? "It splits the text. " : "Half a second is enough, because the timer counts from the moment the valve opens, and the arc waits for it. "); return { text: "" }; } };
  const quiet = (ms) => new Int16Array(16 * ms), words = (at) => x.events.slice(at).filter((e) => e[0] === "voice.words" && e[1].done).map((e) => e[1]), spoken = (at) => x.events.slice(at).filter((e) => e[0] === "voice.speak");
  await t.test("they talk, nothing is pressed: the whole sentence, with words while they talk, and an answer aloud", async () => { const r = await x.hear(get("voice-mode/question.wav"), { voice: true }); assert.equal(plain(r.t), "what does the build script do"); assert.equal(r.what, "talk"); assert.ok(r.partials > 0); assert.match(r.first, /^Half a second/); });
  await t.test("they talk over it: it is silent, and hears that sentence too", async () => { const at = x.events.length, r = await x.hear(get("voice-mode/interrupt.wav")); assert.ok(plain(r.t).split(" ").length > 2, r.t); assert.ok(x.events.slice(at).some((e) => e[0] === "voice.quiet") || spoken(at).length < 3); await wait(6000); });
  await t.test("they go on after a long pause: the answer that is given knows all of it", async () => { const at = x.events.length; await x.play(get("voice-mode/pause.wav")); await x.until(() => /for your country/.test(plain(words(at).at(-1)?.t || ""))); await wait(1500); assert.match(asked.at(-1), /fellow Americans?[^]*ask not[^]*for your country/i); });
  await t.test("silence, typing and a cough are no message", async () => { await wait(5000); const at = x.events.length; for (const p of [quiet(1000), get("voice-mode/typing.wav"), get("voice-mode/cough.wav")]) await x.play(p); await wait(4000); assert.deepEqual(words(at).filter((w) => w.what === "talk"), []); });
  await x.end();
  await t.test("every voice speaks, equally loud, without a click at its ends, and Whisper understands it", async () => {
    for (const { id } of V().names) {
      const at = x.events.length; await x.h.handlers["voice.sample"]({ name: id }); const { pcm, rate } = (await x.until(() => x.events.slice(at).find((e) => e[0] === "voice.speak")))[1]; x.h.handlers["voice.hush"]({}); assert.equal(rate, 44100); assert.ok(Math.abs(pcm[0]) < 60 && Math.abs(pcm.at(-1)) < 60, `${id}: ${pcm[0]} ${pcm.at(-1)}`); assert.ok(pcm.every((v) => Math.abs(v) < 30000), `${id}: too loud`);
      const loud = Math.sqrt(pcm.reduce((s, v) => s + v * v, 0) / pcm.length) / 32768; assert.ok(loud > 0.05 && loud < 0.16, `${id}: ${loud}`); if (id !== "M1" && id !== "F3") continue;
      const low = to16(pcm, rate); await x.open(); await wait(1500); const r = await x.hear(low); await x.end(); assert.match(plain(r.t), /this is how i sound when i tell you what changed/);
    }
  });
  await t.test("fast is short, and still understood", async () => { const len = {}; for (const speed of [1, 1.7]) { const at = x.events.length; await x.h.handlers["voice.sample"]({ name: "F1", speed }); const { pcm, rate } = (await x.until(() => x.events.slice(at).find((e) => e[0] === "voice.speak")))[1]; x.h.handlers["voice.hush"]({}); len[speed] = pcm.length / rate; if (speed > 1) { await x.open(); await wait(1500); assert.match(plain((await x.hear(to16(pcm, rate))).t), /this is how i sound when i tell you what changed/); await x.end(); } } assert.ok(len[1] / len[1.7] > 1.45 && len[1] / len[1.7] < 1.8, JSON.stringify(len)); });
  await t.test("the helper dies while Kural speaks: the next sentence comes", async () => {
    const pids = () => require("child_process").execFileSync("ps", ["-o", "pid=,args=", "--ppid", String(process.pid)], { encoding: "utf8" }).split("\n").filter((q) => /kural_voice/.test(q)).map((l) => +l.trim().split(" ")[0]), at = x.events.length, said = () => x.events.slice(at).filter((e) => e[0] === "voice.speak").map((e) => e[1]);
    await x.h.handlers["voice.sample"]({ name: "F1" }); const [pid] = pids(); process.kill(pid, "SIGKILL"); await x.until(() => said().length); assert.equal(V().state, "ready"); assert.notEqual(pids()[0], pid); x.h.handlers["voice.hush"]({});
  });
  await t.test("the helper dies: it starts again and hears him", async () => { const pid = x.h.areas?.voice?.pid || 0; const l = require("child_process").execFileSync("ps", ["-o", "pid=,args=", "--ppid", String(process.pid)], { encoding: "utf8" }).split("\n").filter((q) => /kural_voice/.test(q)); assert.equal(l.length, 1, String(pid)); process.kill(+l[0].trim().split(" ")[0], "SIGKILL"); await x.until(() => V().state !== "ready"); await x.until(() => V().state === "ready"); await x.open(); const r = await x.hear(get("voice-mode/yes.wav")); await x.end(); assert.match(plain(r.t), /yes/); });
});
