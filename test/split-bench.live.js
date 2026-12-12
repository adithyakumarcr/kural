// Benchmark of Multi-agent mode (needs `claude` installed and logged in; spends real usage): five fixed tasks, each run
// by one ordinary answer ("single") and by Multi-agent mode ("multi": the same gate as the chat, lib/split/hint.js, then
// the lead's plan, the agents, the merge and the check), on a fresh throwaway Git repository each time. It prints wall
// time, tokens (the usage hub's totals before and after: every Claude process reports there, so older code is measured
// the same way), agents, conflicts, refused edits and whether the task's check passed.
//
// Run: node test/split-bench.live.js [--runs N] [--only name,name] [--lead sonnet] [--workers haiku] [--out]
//   --out writes docs/benchmarks/parallel-agents-<date>.md (or --out <file>).
// Not part of npm test. Run it once before a change to Multi-agent mode and once after, and compare.
const Module = require("module");
const fs = require("fs"), os = require("os"), path = require("path");
const { spawnSync } = require("child_process");
const orig = Module._load;
const vscode = { window: { createOutputChannel: () => ({ appendLine() {} }) }, workspace: { workspaceFolders: [], isTrusted: true, getConfiguration: () => ({ get: (k, d) => d, inspect: () => undefined }), onDidChangeConfiguration: () => ({ dispose() {} }) },
  env: {}, commands: { executeCommand: async () => {} }, Uri: { file: (f) => ({ scheme: "file", fsPath: f }) }, EventEmitter: class { constructor() { this.event = () => {}; } fire() {} } };
Module._load = function (req, ...a) { return req === "vscode" ? vscode : orig.call(this, req, ...a); };
const ext = path.resolve(__dirname, "../extension");
require(ext + "/lib/ai/claude.js").setSetupGate(() => true);
const brain = require(ext + "/lib/ai");
const usage = require(ext + "/lib/ai/usage");
let splitHint = null;
try { ({ splitHint } = require(ext + "/lib/split/hint")); } catch { /* older code: every message is planned */ }

const arg = (name, d) => { const i = process.argv.indexOf(`--${name}`); return i < 0 ? d : (process.argv[i + 1] && !process.argv[i + 1].startsWith("--") ? process.argv[i + 1] : true); };
const RUNS = Math.max(1, Number(arg("runs", 1)) || 1);
const LEAD = arg("lead", "sonnet"), WORKERS = arg("workers", "haiku");
const ONLY = arg("only", "") ? String(arg("only")).split(",") : null;
const TIMEOUT = 15 * 60 * 1000;

// ---------- the project every run starts from ----------
const FILES = {
  "src/math.js": "function add(a, b) { return a + b; }\nfunction sub(a, b) { return a - b; }\nmodule.exports = { add, sub };\n",
  "src/text.js": "// Text helpers.\nfunction trim(s) { return s == null ? \"\" : String(s).trim(); }\nfunction words(s) { return trim(s).split(/\\s+/).filter(Boolean); }\nmodule.exports = { trim, words };\n",
  "src/dates.js": "function isoDay(d) { return d.toISOString().slice(0, 10); }\nmodule.exports = { isoDay };\n",
  "src/list.js": "function first(xs) { return xs[0]; }\nfunction last(xs) { return xs[xs.length - 1]; }\nmodule.exports = { first, last };\n",
  "src/report.js": "const { trim, words } = require(\"./text\");\nfunction title(s) { return words(trim(s)).map((w) => w[0].toUpperCase() + w.slice(1)).join(\" \"); }\nmodule.exports = { title };\n",
  "src/cli.js": "const { trim } = require(\"./text\");\nconst { title } = require(\"./report\");\nif (require.main === module) console.log(title(trim(process.argv[2] || \"\")));\nmodule.exports = {};\n",
  "README.md": "# Tiny\n\nHelpers in src/. `trim` in src/text.js cleans a string.\n",
};
const has = (file, fn) => `const m = require("./${file}"); if (typeof m.${fn} !== "function") throw new Error("${fn} missing");`;
const TASKS = [
  { name: "question", prompt: "Which function in src/text.js trims strings, and what does it return for null? Don't change any file.",
    check: "", unchanged: true },
  { name: "one-file", prompt: "In src/math.js add and export double(n) that returns n * 2.",
    check: `${has("src/math", "double")} if (require("./src/math").double(21) !== 42) throw 1;` },
  { name: "two-parts", prompt: "Two independent changes, one per file: in src/math.js add and export double(n) that returns n * 2; in " +
    "src/text.js add and export shout(s) that returns trim(s).toUpperCase() + '!'.",
    check: `${has("src/math", "double")} ${has("src/text", "shout")} if (require("./src/text").shout(" hi ") !== "HI!") throw 1;` },
  { name: "four-parts", prompt: "Four independent changes, one per file: src/math.js: add and export clamp(n, lo, hi); src/text.js: add " +
    "and export shout(s) that returns trim(s).toUpperCase() + '!'; src/dates.js: add and export addDays(date, n) that returns a new " +
    "Date n days later; src/list.js: add and export chunk(xs, size) that splits an array into arrays of at most size items.",
    check: `${has("src/math", "clamp")} ${has("src/text", "shout")} ${has("src/dates", "addDays")} ${has("src/list", "chunk")} ` +
      `if (require("./src/list").chunk([1,2,3,4,5], 2).length !== 3) throw 1; if (require("./src/math").clamp(9, 0, 5) !== 5) throw 2;` },
  { name: "cross-cutting", prompt: "Rename the function trim to clean everywhere: its definition in src/text.js, every file that uses " +
    "it (src/report.js, src/cli.js and src/text.js itself) and the README. Nothing may call trim afterwards.",
    check: `${has("src/text", "clean")} if (require("./src/text").trim) throw 1; if (require("./src/report").title(" a b ") !== "A B") throw 2;` +
      ` const fs = require("fs"); for (const f of ["src/report.js", "src/cli.js", "src/text.js"]) if (/\\btrim\\(/.test(fs.readFileSync(f, "utf8").replace(/\\.trim\\(/g, ""))) throw new Error(f);` },
];

function project() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kural-bench-"));
  for (const [f, text] of Object.entries(FILES)) { fs.mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); fs.writeFileSync(path.join(dir, f), text); }
  const git = (...a) => spawnSync("git", a, { cwd: dir, encoding: "utf8" });
  git("init", "-q"); git("add", "-A");
  git("-c", "user.name=t", "-c", "user.email=t@t", "commit", "-qm", "start");
  return { dir, git };
}

// One answer: { ms, tokens, agents, conflicts, refused, unsplit, ok, error }.
function runOne(task, multi) {
  const { dir, git } = project();
  const before = usage.tokenTotals("claude", 1);
  const t0 = Date.now(), cards = new Set();
  const hint = multi && splitHint ? splitHint(task.prompt) : null;
  return new Promise((resolve) => {
    let agent, done = false;
    const end = (m) => {
      if (done) return; done = true;
      clearTimeout(timer);
      const after = usage.tokenTotals("claude", 1);
      const tokens = { read: after.read - before.read, written: after.written - before.written };
      let ok;
      if (task.unchanged) ok = !m.is_error && !git("status", "--porcelain").stdout.trim() && /trim/.test(m.result || "");
      else { const out = spawnSync(process.execPath, ["-e", task.check], { cwd: dir, encoding: "utf8" }); ok = !m.is_error && out.status === 0; }
      const st = m.kural_split || {};
      const result = { ms: Date.now() - t0, tokens, agents: cards.size, conflicts: st.conflicts || 0, refused: st.refused || 0,
        unsplit: multi ? (hint && hint.small ? "small" : st.unsplit || null) : null, phases: st.phases || null, ok, error: m.is_error ? String(m.result || "").slice(0, 200) : null };
      try { agent.kill(); } catch { /* gone */ }
      fs.rmSync(dir, { recursive: true, force: true });
      fs.rmSync(dir + "-work", { recursive: true, force: true });
      resolve(result);
    };
    const timer = setTimeout(() => end({ is_error: true, result: "timed out" }), TIMEOUT);
    // (The chat's gate: a small message isn't split, so it's an ordinary answer then.)
    const split = multi && !(hint && hint.small) ? { workers: WORKERS, models: [{ id: "opus", label: "Opus" }, { id: "sonnet", label: "Sonnet" }, { id: "haiku", label: "Haiku" }],
      history: () => "", dir: dir + "-work" } : null;
    agent = brain.makeAgent(LEAD, {
      name: `bench ${task.name}`, effort: "medium", partial: true, mode: "agent", cwd: dir, persist: false, hostPermissions: true, safeMode: true,
      tools: ["Read", "Grep", "Glob", "Edit", "Write", "Bash"], allowedTools: [], appendSystemPrompt: "", split,
    }, null, {
      onMessage: (m) => {
        if (m.type === "assistant") for (const b of m.message.content || []) if (b.type === "tool_use" && b.name === "Task" && b.input.kural_agent && typeof b.input.kural_agent.n === "number") cards.add(b.id);
        if (m.type === "result" && !m.parent_tool_use_id) end(m);
      },
      onPermission: async () => ({ allow: true }),
      onPlan: async () => ({ go: true }),
      onExit: (info) => end({ is_error: true, result: (info && info.stderr) || "exited" }),
    });
    if (!agent.start()) end({ is_error: true, result: "claude didn't start" });
    else agent.send(task.prompt);
  });
}

const k = (n) => n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n);
const median = (xs) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.floor((s.length - 1) / 2)] : 0; };

(async () => {
  const rows = [];
  const tasks = TASKS.filter((t) => !ONLY || ONLY.includes(t.name));
  console.log(`Multi-agent benchmark: lead ${LEAD}, agents ${WORKERS}, ${RUNS} run(s) each${splitHint ? "" : " (no gate in this version)"}\n`);
  for (const task of tasks) for (const multi of [false, true]) {
    const runs = [];
    for (let i = 0; i < RUNS; i++) {
      const r = await runOne(task, multi);
      runs.push(r);
      console.log(`${task.name.padEnd(14)} ${multi ? "multi " : "single"}  ${(r.ms / 1000).toFixed(1).padStart(6)} s  read ${k(r.tokens.read).padStart(6)}  written ${k(r.tokens.written).padStart(5)}` +
        `  agents ${r.agents}${r.unsplit ? ` (not split: ${r.unsplit})` : ""}${r.conflicts ? `  conflicts ${r.conflicts}` : ""}${r.refused ? `  refused ${r.refused}` : ""}  ${r.ok ? "passed" : "FAILED"}${r.error ? `  ${r.error}` : ""}`);
    }
    rows.push({ task: task.name, way: multi ? "multi" : "single", ms: median(runs.map((r) => r.ms)), read: median(runs.map((r) => r.tokens.read)),
      written: median(runs.map((r) => r.tokens.written)), agents: median(runs.map((r) => r.agents)), conflicts: runs.reduce((a, r) => a + r.conflicts, 0),
      refused: runs.reduce((a, r) => a + r.refused, 0), passed: runs.filter((r) => r.ok).length, runs: runs.length,
      unsplit: [...new Set(runs.map((r) => r.unsplit).filter(Boolean))].join(", "), phases: runs[runs.length - 1].phases });
  }
  const table = ["| Task | Way | Time (median) | Tokens read | Tokens written | Agents | Conflicts | Refused edits | Check passed | Not split |",
    "|---|---|---:|---:|---:|---:|---:|---:|---:|---|",
    ...rows.map((r) => `| ${r.task} | ${r.way} | ${(r.ms / 1000).toFixed(1)} s | ${k(r.read)} | ${k(r.written)} | ${r.agents} | ${r.conflicts} | ${r.refused} | ${r.passed}/${r.runs} | ${r.unsplit || ""} |`)].join("\n");
  const phases = rows.filter((r) => r.phases && Object.keys(r.phases).length).map((r) => `- ${r.task}: ` +
    Object.entries(r.phases).map(([name, p]) => `${name} ${(p.ms / 1000).toFixed(1)} s`).join(", ")).join("\n");
  console.log(`\n${table}\n${phases ? `\nWhere a split answer's time went (last run):\n${phases}\n` : ""}`);
  const out = arg("out", null);
  if (out) {
    const commit = spawnSync("git", ["rev-parse", "--short", "HEAD"], { cwd: __dirname, encoding: "utf8" }).stdout.trim();
    const day = new Date().toISOString().slice(0, 10);
    const file = out === true ? path.resolve(__dirname, `../docs/benchmarks/parallel-agents-${day}.md`) : path.resolve(out);
    fs.writeFileSync(file, `# Multi-agent mode benchmark, ${day}\n\nCommit ${commit}. Lead ${LEAD}, agents ${WORKERS}, ${RUNS} run(s) per row ` +
      `(medians). Each run starts from a fresh throwaway Git repository (\`test/split-bench.live.js\`). Tokens are the usage hub's ` +
      `totals before and after (read = fresh input + cache read + cache write).\n\n${table}\n` +
      (phases ? `\nWhere a split answer's time went (last run):\n\n${phases}\n` : ""));
    console.log(`Wrote ${file}`);
  }
  process.exit(rows.every((r) => r.passed === r.runs) ? 0 : 1);
})();
