// table.js spoken and heard:  . build/voice-dev/env.sh; node app/host/voice/test/table.live.js [voices, F1,M2] [--claude]
// Kural's voices say each sentence, the real listener hears it, act.js does it. --claude: the quick model is real (one short Haiku question for each
// sentence that fits no command); without it the right entry is given, so that only hearing and commands are measured.
const { spawnSync, execFile } = require("node:child_process"), path = require("node:path"), fs = require("node:fs"), os = require("node:os"), make = require("../act"), { T, FILES, SCREEN, world, same } = require("./table");
const real = process.argv.includes("--claude"), voices = (process.argv[2]?.startsWith("--") ? "" : process.argv[2] || "F1,M2").split(","), only = process.env.ONLY ? T.filter((x) => new RegExp(process.env.ONLY, "i").test(x[0])) : T;
const hot = require("../names").expect(FILES, "weld/preflow.py").join(", ") + ", Open, Open test, Next error, Stop, Dark mode, Light mode, Scroll down, Go back, Close file, Go to line, Show changes, Open README";
const list = voices.flatMap((v) => only.map((x) => [v, x[0]])), r = spawnSync(process.env.KURAL_VOICE_PYTHON, [path.join(__dirname, "table_hear.py")], { input: JSON.stringify({ hot, list }), encoding: "utf8", maxBuffer: 1e7 }); if (r.status) throw new Error(r.stderr.slice(-800));
const heard = r.stdout.trim().split("\n").map((x) => JSON.parse(x)), empty = fs.mkdtempSync(path.join(os.tmpdir(), "kt-"));
const claude = (p, system) => new Promise((ok) => { const c = execFile(process.env.KURAL_CLAUDE || "claude", ["-p", "--model", "haiku", "--safe-mode", "--tools", "", "--system-prompt", system], { cwd: empty, timeout: 30000 }, (e, o) => ok(e ? '{"chat":true}' : o)); c.stdin.end(p); });
(async () => {
  let good = 0, i = 0, calls = 0, want = "", quick = "";
  const say = world(make, async (p, system) => { calls++; if (real) return claude(p, system); const l = SCREEN.includes(quick) ? SCREEN : FILES, k = l === SCREEN ? "a" : "f", m = quick && p.split("\n").find((x) => x.startsWith(k) && x.replace(/^\w+ /, "") === quick); return m ? JSON.stringify({ do: [k === "a" ? { act: m.split(" ")[0] } : { file: m.split(" ")[0] }] }) : '{"chat":true}'; });
  for (const v of voices) for (const [text, w, o] of only) { want = w; quick = o?.quick || ""; const t = heard[i++], got = t ? await say(t) : "nothing heard", ok = same(got.replace(/[.,]/g, "").toLowerCase(), want.replace(/[.,]/g, "").toLowerCase()); good += ok; if (!ok) console.log(`${v}  ${text}\n      heard ${JSON.stringify(t)}: ${got}, wanted ${want}`); }
  if (process.env.SHOW) for (const [k, h] of heard.entries()) console.log(k, h);
  console.log(`${good} of ${i} did what was said; the quick model was asked ${calls} times`); fs.rmSync(empty, { recursive: true, force: true });
})();
