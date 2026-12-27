// npm run test:fast: every test/*.test.js, several at once (as many as half the cores, or KURAL_TEST_JOBS). Each file gets its
// own temp folder, so files that use fixed names in the temp folder don't meet. Names after the command run only those
// files: node test/run-parallel.js permissions paths. A file that fails is tried once more alone: only a second failure counts.
const { spawn } = require("child_process");
const fs = require("fs"), os = require("os"), path = require("path");

const want = process.argv.slice(2);
const files = fs.readdirSync(__dirname).filter((f) => f.endsWith(".test.js") && (!want.length || want.some((w) => f.includes(w)))).sort();
const jobs = +process.env.KURAL_TEST_JOBS || Math.max(2, Math.floor(os.cpus().length / 2));
const times = [];

function one(f) {
  return new Promise((done) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kt-")), t = Date.now(); let out = "";
    const p = spawn(process.execPath, [path.join(__dirname, f)], { env: { ...process.env, TMPDIR: dir, TEMP: dir, TMP: dir }, stdio: ["ignore", "pipe", "pipe"] });
    const stop = setTimeout(() => { out += "\nstopped after 180 s"; p.kill("SIGKILL"); }, 180000);
    p.stdout.on("data", (d) => out += d); p.stderr.on("data", (d) => out += d);
    p.on("close", (code) => { clearTimeout(stop); fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); times.push([Date.now() - t, f]); done({ f, ok: code === 0, out }); });
  });
}

(async () => {
  const start = Date.now(), queue = files.slice(), bad = [];
  await Promise.all(Array.from({ length: jobs }, async () => { while (queue.length) { const r = await one(queue.shift()); if (!r.ok) bad.push(r.f); } }));
  const failed = [];
  for (const f of bad) { const r = await one(f); if (!r.ok) { failed.push(f); console.log(`\n--- ${f}\n${r.out.split("\n").slice(-40).join("\n")}`); } else console.log(`(${f} failed beside others, passed alone)`); }
  times.sort((a, b) => b[0] - a[0]);
  console.log(`${files.length} files in ${((Date.now() - start) / 1000).toFixed(1)} s, ${jobs} at once. Slowest: ${times.slice(0, 3).map(([t, f]) => `${f} ${(t / 1000).toFixed(1)} s`).join(", ")}`);
  console.log(failed.length ? `FAILED: ${failed.join(", ")}` : "All passed.");
  process.exit(failed.length ? 1 : 0);
})();
