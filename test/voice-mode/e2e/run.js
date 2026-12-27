// Voice mode's end-to-end scenarios (build spec §13.1) in a real Kural:  node test/voice-mode/e2e/run.js [E1 E2 …]
// Needs the installed Kural (or KURAL_BIN) and xvfb-run; writes artifacts to build/voice-e2e/<time>/ and a summary
// (summary.json + summary.md) there. Exit code 1 when a scenario fails. Not part of `npm test` (it starts the app).
const fs = require("fs");
const path = require("path");
const assert = require("assert");
const { Run, kuralBin, REPO } = require("./harness");
const SCENARIOS = require("./scenarios");

(async () => {
  const want = process.argv.slice(2);
  // (Real-Claude scenarios only when asked by name and KURAL_E2E_REAL_CLAUDE=1.)
  const list = Object.entries(SCENARIOS).filter(([id, sc]) => (want.length ? want.includes(id) : !sc.real && !sc.setup) && (!sc.real || process.env.KURAL_E2E_REAL_CLAUDE === "1") && (!sc.setup || process.env.KURAL_E2E_SETUP === "1"));
  const runDir = path.join(REPO, "build/voice-e2e", new Date().toISOString().replace(/[:.]/g, "-"));
  fs.mkdirSync(runDir, { recursive: true });
  if (!kuralBin()) { console.log("skipped: no Kural app (install Kural or set KURAL_BIN)"); return; }
  const results = [];
  for (const [id, sc] of list) {
    const t0 = Date.now();
    const run = new Run(runDir, id, sc.opts || {});
    let ok = true, error = null, metrics = {};
    try {
      await run.launch();
      metrics = (await sc.test(run, assert)) || {};
    } catch (e) { ok = false; error = e.stack || String(e); }
    if (sc.after) try { await sc.after(run, assert, metrics); } catch (e) { ok = false; error = (error ? error + "\n" : "") + (e.stack || e); }
    if (!ok) fs.writeFileSync(path.join(run.dir, "FAILED.txt"), error);
    await run.stop();
    const r = { id, title: sc.title, ok, ms: Date.now() - t0, metrics, error: error && error.split("\n").slice(0, 6).join("\n") };
    results.push(r);
    console.log(`${ok ? "PASS" : "FAIL"} ${id} ${sc.title} (${(r.ms / 1000).toFixed(1)} s)${Object.keys(metrics).length ? " " + JSON.stringify(metrics) : ""}${ok ? "" : "\n  " + r.error.replace(/\n/g, "\n  ")}`);
  }
  fs.writeFileSync(path.join(runDir, "summary.json"), JSON.stringify(results, null, 2));
  fs.writeFileSync(path.join(runDir, "summary.md"), `| Scenario | Result | Time | Numbers |\n|---|---|---|---|\n${results.map((r) => `| ${r.id} ${r.title} | ${r.ok ? "pass" : "**fail**"} | ${(r.ms / 1000).toFixed(1)} s | ${Object.entries(r.metrics).map(([k, v]) => `${k} ${v}`).join(", ")} |`).join("\n")}\n`);
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} passed · ${runDir}`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
