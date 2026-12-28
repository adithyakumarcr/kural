// The wait they feel: their last sound -> Kural's first, part by part, with the real helper and ten recorded questions in ten voices. No sound is played.
//   . build/voice-dev/env.sh; node app/host/voice/test/latency.js [--claude] [how many questions, 10] [folder with .wav]
// The model is one that writes at the speed that was measured of Haiku (first word after 0.6 s) or, with --claude, the real one: at most MOST requests (10).
// On a busy computer the best third says more than the median. Every number is ms after his last sound, unless it says how long a part took.
const fs = require("fs"), os = require("os"), path = require("path"), { execFileSync } = require("child_process"), { wav, real, wait } = require("./bench"), { Helper } = require("../helper"), { WAITS } = require("../says");
const claude = process.argv.includes("--claude"), a = process.argv.slice(2).filter((x) => !x.startsWith("--")), n = +a[0] || 10, LEAD = 20;      // LEAD: the page's player begins so much after a piece came (ui/src/voice/player.js); the loudspeaker's own delay comes on top
/** The questions: made once by the voices themselves (measure.py), beside the models. */
function questions() { const dir = path.join(process.env.KURAL_VOICE_MODELS, "..", "questions"); if (!fs.existsSync(path.join(dir, "09-M5.wav"))) execFileSync(process.env.KURAL_VOICE_PYTHON, [path.join(__dirname, "measure.py"), "questions", dir], { stdio: "inherit" }); return dir; }
// what goes to the helper and comes back, with its time: nothing in Kural is changed for it
const seen = [], { send, got } = Helper.prototype, note = (k, m) => seen.push({ k, m, at: performance.now() });
Helper.prototype.send = function (type, f, s) { if (type === "speak") note("speak", f); return send.call(this, type, f, s); };
Helper.prototype.got = function (h, bin) { if (["transcript_partial", "turn_end", "audio"].includes(h.type)) note(h.early ? "early" : h.type, h); return got.call(this, h, bin); };
// what is on the screen: the questions are about it
const FILE = `"""Gas and arc of the welding head."""
import time

GAS_WAIT = 0.5      # s the gas flows before the arc may start
PRESSURE_WAIT = 3   # s without pressure until it stops; measured on the old head
LIMITS = read_limits("limits.toml")   # once, at the start of the panel


def start_arc(head):
    """Opens the gas valve, waits, starts the arc."""
    head.valve.open()
    time.sleep(GAS_WAIT)
    if head.pressure() < LIMITS.least:
        head.valve.close()
        raise NoGas("pressure too low")
    head.arc.on()


def watch(head):
    """While it welds."""
    for layer in head.layers:
        while layer.running:                      # second loop: one check every 20 ms
            low = head.pressure() < LIMITS.least
            since = since or time.time() if low else 0
            if low and time.time() - since > PRESSURE_WAIT:
                head.arc.off()
                break
            time.sleep(0.02)


def parse(line):                                  # tested by tests/test_parse.py
    name, value = line.split("=")
    return name.strip(), float(value)
`, SCREEN = require("../sees")({ page: () => "code", project: () => "Welder", editor: () => ({ path: "head/gas.py", line: 9 }), text: () => FILE, chat: () => null })({ project: "p" });
const ANSWERS = ["It opens the gas valve first. Then it waits.", "Yes. The panel reads them once at the start.", "Half a second. Then the arc may start.", "No, the parser still uses it. Look at the last line."];

(async () => {
  const dir = a[1] || questions(), x = await real({ areas: ["projects", "quick", "voice"], options: claude ? { claude: { bin: process.env.KURAL_CLAUDE } } : {} }), asks = []; let k = 0;
  const Q = x.h.ctx.areas.quick, talk = claude ? Q.talk : async (p, _, { signal, more }) => { const l = ANSWERS[k++ % ANSWERS.length].match(/\S+\s*/g); for (const [i, w] of l.entries()) { await wait(i ? 30 : 600); if (signal.aborted) return { cancelled: true }; more(w); } return { text: "" }; };
  x.h.ctx.areas.quick = { ...Q, ready: (...l) => claude && Q.ready(...l), choose: async () => "", talk(p, s, o) { if (claude && asks.length >= (+process.env.MOST || 10)) return { error: "slow" }; const q = { at: performance.now(), first: 0, o }; asks.push(q); return talk(p.replace(/<screen>[^]*<\/chat>/, () => SCREEN), s, { ...o, more(w) { q.first ||= performance.now(); o.more(w); } }); } };
  await x.h.handlers["voice.set"]({ set: { on: true } }); await x.until(() => x.h.ctx.S.voice.state === "ready"); await x.open(); await wait(14000);      // (as somebody who opens it and thinks first: the openers are made)
  const rows = [], bridge = (r) => WAITS.includes(r.first), files = fs.readdirSync(dir).filter((f) => f.endsWith(".wav")), quiet = () => !x.h.ctx.voiceBusy?.() && seen.filter((e) => e.k === "speak").length <= seen.filter((e) => e.k === "audio").length && performance.now() - Math.max(0, ...x.events.filter((e) => e[0] === "voice.speak").map((e) => e[2] + (e[1].pcm.length / e[1].rate) * 1000)) > 1200;
  for (let i = 0; i < n; i++) {
    const from = seen.length, q0 = asks.length, r = await x.hear(wav(path.join(dir, files[i % files.length])).pcm, { voice: 12000 }).catch(() => null); if (!r) { console.log(`${files[i % files.length]}: nothing was said (it wanted the program to do something)`); continue; } const s = seen.slice(from), at = (kind, test = () => true) => { const e = seen.slice(from).find((e) => e.k === kind && test(e.m)); return e ? e.at - r.stop : NaN; };
    await wait(500); await x.until(quiet);      // (after "Let me think." the model's first word is still to come)
    const end = at("turn_end"), early = Math.min(end, s.filter((e) => e.k === "early").at(-1)?.at - r.stop || Infinity), q = asks.slice(q0).findLast((q) => !q.o.signal.aborted) || asks.at(-1), piece = at("speak", (m) => !WAITS.includes(m.text)), id = seen.slice(from).find((e) => e.k === "speak" && !WAITS.includes(e.m.text))?.m, made = at("audio", (m) => m.turnId === id?.turnId && m.chunkId === id?.chunkId), word = q.first ? q.first - r.stop : NaN;
    rows.push({ early, end, asked: q.at - r.stop, model: q.first ? q.first - q.at : NaN, word, piece, voice: made - piece, heard: r.sound + LEAD, wait: bridge(r) }); const l = rows.at(-1), n = (v) => Math.round(v);
    console.log(`${r.t}  -> ${r.first}  ${n(r.sound)} ms${l.wait ? ` (only a bridge; the answer itself at ${n(made)})` : ""}  = words ${n(early)}, asked ${n(l.asked)}, model ${n(l.model)}, first piece ${n(piece - word)}, voice ${n(l.voice)}`);
  }
  const line = (name, key, l = rows) => { const v = l.map((r) => r[key]).filter(Number.isFinite).sort((a, b) => a - b), p = (q) => String(Math.round(v[Math.min(v.length - 1, Math.floor(v.length * q))])).padStart(7); if (v.length) console.log(`${name.padEnd(52)}${p(0)}${p(1 / 3)}${p(1 / 2)}${p(1)}`); };
  console.log(`\n${"ms".padEnd(52)}  least  third median   most`); line("his words are known and sound like all of it", "early"); line("the model is asked", "asked"); line("the silence is long enough: it is his turn's end", "end"); line("  how long the model takes to its first word", "model"); line("the model's first word", "word"); line("the first piece goes to the voice", "piece"); line("  how long the voice takes for it", "voice"); line("he hears Kural (the page's player begins)", "heard"); if (rows.some((r) => r.wait)) line("  ... only where the answer itself came first", "heard", rows.filter((r) => !r.wait));
  console.log(`${rows.length} questions, ${asks.length} requests to the model, ${asks.filter((q) => q.o.signal.aborted).length} of them thrown away; load ${os.loadavg().map((l) => l.toFixed(0)).join(" ")} on ${os.cpus().length} threads at ${os.cpus()[0].speed} MHz`); if (process.env.LOG) console.log(x.logs.join("\n"));
  await x.end(); await x.h.close(); fs.rmSync(x.data, { recursive: true, force: true }); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
