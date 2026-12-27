// A sound file for every voice, made the way the app makes its sound (prose.js, the helper, Kural's own pauses), so that a person can
// judge by ear; each one is written down again by Whisper and compared. Nothing is played.
//   KURAL_VOICE_PYTHON=… KURAL_VOICE_MODELS=… node app/host/voice/test/samples.js <folder> [voice …]
const fs = require("fs"), path = require("path"), { spawnSync } = require("child_process"), { Helper } = require("../helper"), { Prose } = require("../prose"), { REST } = require("../follow"), { NAMES } = require("../files"), { normalize } = require("../normalize"), { save, wav } = require("./bench");
const PASSAGE = "I found the problem: the gas valve opened too early, because the timer started before the pressure was stable. Now `cell/preflow.py` waits for 2.5 seconds, and all 42 tests pass. Do you want to look at the changes first, or shall I go on with the panel?";
const LONG = `Yes, that can happen, and I think I know why.

The panel asks the controller for the pressure every 250 ms, but it doesn't wait for the answer. When the network is slow, two answers arrive at the same time, and the older one wins. That is why the number on the screen jumps back for a moment.

I changed \`panel.vue\` so that an old answer is thrown away:

\`\`\`js
if (answer.id < last) return;
\`\`\`

- \`cell/panel.vue\`: every question has a number now
- \`cell/server.py\`: the number comes back with the answer

The tests pass, but I have not tried it with a slow network. I would like to do that next, if that is all right with you.`;
const plain = (t) => normalize(t, {}).toLowerCase().replace(/[^a-z ]/g, " ").split(/\s+/).filter(Boolean);
function wrong(a, b) { const r = plain(a), h = plain(b); let d = h.map((_, i) => i + 1); d.unshift(0); r.forEach((w, i) => { let prev = d[0]; d[0] = i + 1; for (let j = 1; j <= h.length; j++) { const cur = Math.min(d[j] + 1, d[j - 1] + 1, prev + (w !== h[j - 1])); prev = d[j]; d[j] = cur; } }); return [d[h.length], r.length]; }
/** What of an answer is spoken: as follow.js does it. */
function pieces(text) { const p = new Prose(), l = [...p.push(text), ...p.end()], out = []; let n = 0; for (const x of l) { if (n >= 4) { out.push({ text: REST, spoken: REST, pause: 0 }); return out; } out.push(x); if (!x.few) n++; } if (p.left) out.push({ text: REST, spoken: REST, pause: 0 }); return out; }

module.exports = { pieces, wrong, PASSAGE, LONG };
if (require.main === module) (async () => {
  const [dir, ...only] = process.argv.slice(2), M = process.env.KURAL_VOICE_MODELS; fs.mkdirSync(dir, { recursive: true }); const h = new Helper({ python: process.env.KURAL_VOICE_PYTHON, log: (t) => /error|Trace/i.test(t) && console.log(t) }); await h.start({ tts: { engine: "supertonic", dir: path.join(M, "supertonic") } });
  let turn = 0; async function make(file, voice, text) {
    const l = pieces(text), all = []; let rate = 0; turn++; for (const [i, p] of l.entries()) { const r = await new Promise((ok) => { h.once("audio", ok); h.send("speak", { turnId: turn, chunkId: i, text: p.spoken, voice, speed: 1, first: i === 0, pause: p.pause }); }); rate = r.sampleRate; all.push(r.pcm); }
    const pcm = new Int16Array(all.reduce((n, x) => n + x.length, 0)); let at = 0, jump = 0; for (const x of all) { if (at) jump = Math.max(jump, Math.abs(pcm[at - 1] - x[0])); pcm.set(x, at); at += x.length; } save(path.join(dir, file), pcm, rate); return { file, sec: pcm.length / rate, jump, words: l.map((p) => p.spoken).join(" ") };
  }
  const made = []; for (const n of NAMES) if (!only.length || only.includes(n.id)) made.push(await make(`${n.id}.wav`, n.id, PASSAGE)); if (!only.length) { made.push(await make("long-F1.wav", "F1", LONG)); made.push(await make("long-M1.wav", "M1", LONG)); } await h.stop();
  const r = spawnSync(process.env.KURAL_VOICE_PYTHON, [path.join(__dirname, "measure.py"), "hear", ...made.map((m) => path.join(dir, m.file))], { encoding: "utf8", env: process.env }); if (r.status) throw new Error(r.stderr); const heard = r.stdout.trim().split("\n").map((l) => JSON.parse(l));
  for (const [i, m] of made.entries()) { const [bad, all] = wrong(m.words, heard[i].t); console.log(`${m.file.padEnd(12)} ${m.sec.toFixed(1)} s | wrong words ${bad}/${all} | loudness ${heard[i].lufs.toFixed(1)} LUFS, peak ${heard[i].peak.toFixed(2)} | step at a join ${m.jump}/32767${bad ? `\n    heard: ${heard[i].t}` : ""}`); }
})().catch((e) => { console.error(e); process.exit(1); });
