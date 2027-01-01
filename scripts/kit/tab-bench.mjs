// Tab completion, key by key, against a model: the same window (bridge/around.js), prompt, stops and tidying as Kural.
//   node scripts/kit/tab-bench.mjs [--only typing|comments|clicks] [--model qwen2.5-coder:1.5b-base] [--url http://127.0.0.1:11434] [--tree <kural checkout>] [--gap 0] [--unload]
// Nothing is downloaded: the model must be there. Prints the time of each place, the median and 90 %, and the suggestions.
import fs from "node:fs"; import path from "node:path"; import { createRequire } from "node:module"; import { execFileSync } from "node:child_process"; import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url)), arg = (n, d) => { const i = process.argv.indexOf(`--${n}`); return i < 0 ? d : process.argv[i + 1]; };
const main = path.resolve(here, "../.."), tree = path.resolve(arg("tree", main)), made = path.join(main, "build/run/kit/bench-sample");
if (!fs.existsSync(made)) { fs.mkdirSync(path.dirname(made), { recursive: true }); execFileSync(path.join(main, "scripts/app/sample.sh"), [made], { stdio: "ignore" }); }
const require = createRequire(import.meta.url), Module = require("module"), root = path.join(made, "line-scanner/scanner-core");
class Position { constructor(line, character) { this.line = line; this.character = character; } }
const uri = (f) => ({ scheme: "file", fsPath: path.join(root, f), toString() { return this.fsPath; } });
const doc = (f, text) => ({ uri: uri(f), languageId: { py: "python", cpp: "cpp", js: "javascript", yaml: "yaml" }[f.split(".").pop()] || "plaintext", text, getText() { return this.text; }, offsetAt(p) { return this.text.split("\n").slice(0, p.line).reduce((n, l) => n + l.length + 1, 0) + p.character; } });
const stub = { Position, workspace: { workspaceFolders: [{ name: "scanner-core", uri: uri("") }], textDocuments: [] } };
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? stub : load.call(this, n, ...a); };
const F = require(`${tree}/app/host/quick/fim.js`), local = require(`${tree}/app/host/quick/local.js`)({ url: arg("url", undefined) }, console.log), around = require(`${tree}/bridge/around.js`)(() => true);

const file = (f) => fs.readFileSync(path.join(root, f), "utf8"), profile = file("scanner/profile.py"), tests = file("tests/test_profile.py");
// each place: the file, what is there, and what he types at its end
const PLACES = [
  ["scanner/profile.py", profile, "\n\ndef mean_height(points):\n    return sum(p[1] for p in points) / len(points)\n"],
  ["scanner/profile.py", profile, "\n\ndef width(points):\n    xs = [p[0] for p in points]\n    return max(xs) - min(xs)\n"],
  ["tests/test_profile.py", tests, "\n\ndef test_empty():\n    assert gap_width([]) == 0\n"],
  ["scanner/profile.py", profile, "\n\n# largest step in height between two neighbours\ndef step_height(points):\n    steps = [abs(b[1] - a[1]) for a, b in zip(points, points[1:])]\n"],
]; 
// other languages: a file, what stands before the cursor, what he types, what stands after it
const CPP = `#include <algorithm>\n#include <vector>\n#include <cmath>\n\nstruct Point { double x; double z; };\n\nclass Profile {\npublic:\n  explicit Profile(std::vector<Point> points) : points_(std::move(points)) {}\n\n  double width() const {\n    if (points_.empty()) return 0.0;\n    return points_.back().x - points_.front().x;\n  }\n\n`;
const JS = `import express from "express";\nimport { readFile } from "node:fs/promises";\n\nconst app = express();\napp.use(express.json());\n\napp.get("/parts", async (req, res) => {\n  const parts = JSON.parse(await readFile("parts.json", "utf8"));\n  res.json(parts);\n});\n`;
const YAML = `services:\n  api:\n    image: cell-api:latest\n    restart: unless-stopped\n    ports:\n      - "8000:8000"\n    environment:\n      - LOG_LEVEL=info\n`;
PLACES.push(
  ["src/profile.cpp", CPP, "  double maxHeight() const {\n    double best = 0.0;\n    for (const auto& p : points_) best = std::max(best, p.z);\n    return best;\n  }\n", "\nprivate:\n  std::vector<Point> points_;\n};\n"],
  ["src/server.js", JS, "\napp.get(\"/parts/:id\", async (req, res) => {\n  const parts = JSON.parse(await readFile(\"parts.json\", \"utf8\"));\n  const part = parts.find((p) => p.id === req.params.id);\n  if (!part) return res.status(404).json({ error: \"not found\" });\n  res.json(part);\n});\n", "\napp.listen(3000);\n"],
  ["compose.yaml", YAML, "  db:\n    image: postgres:16\n    restart: unless-stopped\n    ports:\n      - \"5432:5432\"\n", ""],
  ["scanner/profile.py", "import math\n\n\ndef distance(a, b):\n    return math.hypot(", "b[0] - a[0], b[1] - a[1]", ")\n\n\ndef total(points):\n    return sum(distance(a, b) for a, b in zip(points, points[1:]))\n"],
);
// comments: a file, what stands before the cursor (his "#" and words), what after it, and what a useful answer looks like.
// "words" = words on this line and nothing else; "code" = code on the next lines.
const SH = `#!/bin/bash\nset -e\n\nSERVER=cell-3\nBUILD=dist\n\n`, MD = `# Line scanner\n\nReads height profiles of a line scanner and finds the gap between two sheets.\n\n`, SQL = `CREATE TABLE parts (id INTEGER PRIMARY KEY, name TEXT, weight REAL);\n\n`;
const COMMENTS = [
  ["scanner/new.py", "#", "", "any"], ["scanner/new.py", "# ", "", "any"], ["scanner/new.py", "# read the", "", "words"],
  ["scanner/profile.py", "# ", `\n${profile}`, "any"],
  ["scanner/profile.py", `${profile}\n\n#`, "", "words"], ["scanner/profile.py", `${profile}\n\n# `, "", "words"], ["scanner/profile.py", `${profile}\n\n# largest`, "", "words"], ["scanner/profile.py", `${profile}\n\n# the smallest height of`, "", "words"],
  ["scanner/profile.py", `${profile}\n\n# smallest height of all points`, "", "code"], ["scanner/profile.py", `${profile}\n\n# smallest height of all points\n`, "", "code"],
  ["scanner/profile.py", `${profile}\n\ndef width(points):\n    #`, "\n    xs = [p[0] for p in points]\n    return max(xs) - min(xs)\n", "words"], ["scanner/profile.py", `${profile}\n\ndef width(points):\n    # `, "\n    xs = [p[0] for p in points]\n    return max(xs) - min(xs)\n", "words"],
  ["scanner/profile.py", `${profile}\n\ndef width(points):\n    """`, '"""\n    xs = [p[0] for p in points]\n    return max(xs) - min(xs)\n', "words"], ["scanner/profile.py", `${profile}\n\ndef width(points):\n    """`, "\n    xs = [p[0] for p in points]\n    return max(xs) - min(xs)\n", "words"],
  ["src/profile.cpp", `${CPP}  //`, "\nprivate:\n  std::vector<Point> points_;\n};\n", "words"], ["src/profile.cpp", `${CPP}  // highest`, "\nprivate:\n  std::vector<Point> points_;\n};\n", "words"], ["src/profile.cpp", "#", `\n${CPP}`, "any"],
  ["src/server.js", `${JS}\n//`, "\napp.listen(3000);\n", "words"], ["src/server.js", `${JS}\n// `, "\napp.listen(3000);\n", "words"], ["src/server.js", `${JS}\n// one part by its id`, "\napp.listen(3000);\n", "code"], ["src/server.js", `${JS}\n/**`, ' */\nfunction total(parts) {\n  return parts.reduce((n, p) => n + p.count, 0);\n}\n', "words"], ["src/server.js", `${JS}\n/*`, ' */\nfunction total(parts) {\n  return parts.reduce((n, p) => n + p.count, 0);\n}\n', "words"],
  ["compose.yaml", "#", `\n${YAML}`, "words"], ["compose.yaml", `${YAML}  #`, "", "words"], ["compose.yaml", `${YAML}  # the data`, "", "words"], ["compose.yaml", `${YAML}  # database\n`, "", "code"],
  ["deploy.sh", "#", "", "shebang"], ["deploy.sh", `${SH}#`, "", "words"], ["deploy.sh", `${SH}# `, "", "words"], ["deploy.sh", `${SH}# copy`, "", "words"], ["deploy.sh", `${SH}# copy the build to the server`, "", "code"], ["deploy.sh", `${SH}# copy the build to the server\n`, "", "code"],
  ["README.md", "#", "", "any"], ["README.md", "# ", "", "any"], ["README.md", `${MD}#`, "", "words"], ["README.md", `${MD}## `, "", "words"], ["README.md", `${MD}## Inst`, "", "words"], ["README.md", `${MD}## Installation\n\n`, "", "code"], ["README.md", `${MD}<!--`, " -->\n", "any"],
  ["queries.sql", `${SQL}--`, "", "words"], ["queries.sql", `${SQL}-- the heaviest`, "", "words"], ["queries.sql", `${SQL}-- the ten heaviest parts\n`, "", "code"],
  ["scanner/profile.py", `${profile}\n\n# sort the points by x coordinate`, "", "code"], ["scanner/profile.py", `${profile}\n\n# height of the points`, "", "code"], ["scanner/profile.py", `${profile}\n\ndef width(points):\n    # all the x coordinates`, "\n", "code"], ["src/server.js", `${JS}\n// add a part`, "\n\napp.listen(3000);\n", "code"], ["deploy.sh", `${SH}# restart the server`, "", "code"],
  [".gitignore", "node_modules/\n#", "", "any"], ["Dockerfile", "FROM node:22\nWORKDIR /app\n#", "\nCOPY package.json .\nRUN npm ci\n", "words"], ["style.css", "/*", " */\n.card { padding: 12px; }\n", "words"], ["settings.toml", "#", "\n[tool.black]\nline-length = 100\n", "words"],
];
// clicks: the cursor is put there, nothing is typed. "none": there is nothing to add.
const CLICKS = [
  ["scanner/profile.py", `${profile}\n\n`, "", "code"], ["scanner/profile.py", `${profile}\n\ndef width(points):\n    `, "\n", "code"], ["scanner/profile.py", `${profile}\n\ndef width(points):`, "\n", "code"], ["scanner/profile.py", `${profile}\n\ndef width(points):\n    xs = [p[0] for p in points]\n    `, "\n", "code"],
  ["scanner/profile.py", `${profile}\n\ndef width(points):\n    xs = [p[0] for p in points]\n    return max(`, ")\n", "code"], ["scanner/profile.py", `${profile}\n\ndef width(points):\n    xs = [p[0] for p in points]\n    return max(xs) - min(xs)`, "\n", "none"],
  ["src/server.js", `${JS}\n`, "\napp.listen(3000);\n", "code"], ["src/server.js", JS.trimEnd(), "\n\napp.listen(3000);\n", "none"], ["src/profile.cpp", `${CPP}  `, "\nprivate:\n  std::vector<Point> points_;\n};\n", "code"], ["compose.yaml", `${YAML}`, "", "any"], ["deploy.sh", `${SH}`, "", "code"], ["README.md", MD, "", "any"],
];
const only = arg("only", "");
const right = { shown: 0, line: 0, word: 0, keys: 0, saved: 0, lost: 0 };
const model = arg("model", "qwen2.5-coder:1.5b-base"), gap = +arg("gap", 0), times = [], shown = [];
const found = await local.look(model);
if (found.state !== "ready" && !process.argv.includes("--any")) { console.log(`Ollama: ${found.state}. No fill-in model there.`); process.exit(1); }
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

for (const [path_, was, typed, below = ""] of only && only !== "typing" ? [] : PLACES) {
  const d = doc(path_, was + below), other = path_.startsWith("tests") ? doc("scanner/profile.py", profile) : doc("tests/test_profile.py", tests);
  stub.workspace.textDocuments = [d, other];
  const at = () => { const l = head.split("\n"); return around.at(d, new Position(l.length - 1, l.at(-1).length)); };
  let head = was;
  const ask = () => ({ project: "Line scanner", path: `scanner-core/${path_}`, ...at() });
  await local.warm(model, ask());
  let k = 0;
  for (const ch of typed) {
    k++; head += ch; d.text = head + below; if (ch === " " && head.endsWith("  ")) continue;      // the editor indents by itself
    const a = ask(), t0 = performance.now(), r = await local.complete(model, a, new AbortController().signal), ms = performance.now() - t0;
    if (r.cancelled) { right.lost++; if (typed.slice(k).split("\n")[0].trim()) right.keys++; continue; }      // nobody took it back: an answer thrown away
    if (r.error) { console.log(`error: ${r.error}`); process.exit(1); }
    times.push({ ms, block: F.spot(a.path, a.before, a.after).block });
    // what he goes on to type: is it what was offered?
    const go = typed.slice(k), line = go.split("\n")[0].trimEnd(), got = (r.text || "").split("\n")[0].trimEnd();
    if (line.trim()) { right.keys++; if (got.trim()) { right.shown++; if (got === line) { right.line++; right.saved += line.length; } const w = /^\s*[\w.]+|^\s*\S/.exec(line)?.[0]; if (w && got.startsWith(w)) right.word++; } }
    if (r.text && (ch === "\n" || /[(=:.]/.test(ch))) shown.push(`${String(Math.round(ms)).padStart(5)} ms  ${JSON.stringify(a.before.slice(a.before.lastIndexOf("\n") + 1)).padEnd(40)} + ${JSON.stringify(r.text)}`);
    if (gap) await sleep(gap);
  }
}
const report = (name, l) => { if (!l.length) return; const s = l.map((x) => x.ms).sort((a, b) => a - b), q = (p) => Math.round(s[Math.min(s.length - 1, Math.floor(s.length * p))]); console.log(`${name.padEnd(9)} ${String(s.length).padStart(4)} keys   median ${q(0.5)} ms   90 % ${q(0.9)} ms   worst ${q(1)} ms   within 150 ms: ${Math.round((100 * s.filter((x) => x <= 150).length) / s.length)} %`); };
/** One answer for each place, and whether it is of the kind that belongs there. */
async function places(name, list, calm) {
  const l = []; let ok = 0, some = 0, lost = 0;
  for (const [path_, before, below, want] of list) {
    const d = doc(path_, before + below), other = doc("tests/test_profile.py", tests), lines = before.split("\n"); stub.workspace.textDocuments = [d, other];
    const a = { calm, project: "Line scanner", path: `scanner-core/${path_}`, ...around.at(d, new Position(lines.length - 1, lines.at(-1).length)) };
    await local.warm(model, { ...a, before: a.before.slice(0, a.before.lastIndexOf("\n") + 1) });
    const t0 = performance.now(), r = await local.complete(model, a, new AbortController().signal), ms = performance.now() - t0, t = r.text || "", first = t.split("\n")[0];
    if (r.cancelled) lost++; if (t) some++; l.push({ ms, block: true });
    const good = want === "any" ? true : want === "none" ? !t : want === "shebang" ? /^!\/\S+/.test(t) : want === "code" ? !!t && !/^\s*(#|\/\/|--)/.test(t.trim()) : !!first.trim() && !t.includes("\n") && /[a-z]{3}/i.test(first) && !/[;{=]\s*$|\breturn \w+[.(]/.test(first);
    if (good) ok++;
    console.log(`${good ? "  " : "x "}${String(Math.round(ms)).padStart(4)} ms ${want.padEnd(7)} ${path_.split("/").pop().padEnd(13)} ${JSON.stringify(before.slice(before.lastIndexOf("\n", before.length - 2) + 1)).slice(0, 46).padEnd(46)} + ${r.cancelled ? "THROWN AWAY" : JSON.stringify(t)}`);
  }
  report(name, l); console.log(`${name}: something at ${some} of ${list.length}, of the right kind ${ok}, thrown away ${lost}\n`);
}
if (!only || only === "comments") await places("comments", COMMENTS);
if (!only || only === "clicks") await places("clicks", CLICKS, true);
console.log(shown.join("\n"));
console.log(`\n${model} at ${arg("url", process.env.KURAL_TEST_OLLAMA || "127.0.0.1:11434")}`);
report("all", times); report("one line", times.filter((x) => !x.block)); report("block", times.filter((x) => x.block));
const pc = (a, b) => `${Math.round((100 * a) / Math.max(1, b))} %`;
if (times.length) console.log(`suggestion shown at ${pc(right.shown, right.keys)} of ${right.keys} keys, thrown away ${right.lost}; of all keys: next word right ${pc(right.word, right.keys)}, whole rest of the line right ${pc(right.line, right.keys)}`);
if (process.argv.includes("--unload")) await local.unload(model);
