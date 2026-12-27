#!/usr/bin/env bash
# Makes the sample projects for trying Kural 2.0: "weld-cell" with three small Git repositories (Python, Node, web page) that belong
# together, "line-scanner" (Python) and a local folder as the remote. All made up, nothing talks to a machine.
#   scripts/app/sample.sh <folder>        the folder must not exist yet
set -euo pipefail
D="${1:?a new folder}"; [ -e "$D" ] && { echo "$D exists already"; exit 1; }; mkdir -p "$D/remote" "$D/weld-cell" "$D/line-scanner"; D="$(cd "$D" && pwd)"; W="$D/weld-cell"
mkdir -p "$W"/weld-module/{weld,tests} "$W"/cell-api/{src,test} "$W"/cell-panel/src "$D"/line-scanner/scanner-core/{scanner,tests}
cat > "$W/weld-module/weld/preflow.py" <<'X'
"""Gas pre-flow of a weld: how long gas flows before the arc starts."""

DEFAULT_S = 0.5
MAX_S = 5.0


def preflow_seconds(settings: dict) -> float:
    """The pre-flow from the settings, between 0 and MAX_S."""
    value = float(settings.get("gas_preflow", DEFAULT_S))
    return max(0.0, min(MAX_S, value))


def sequence(settings: dict) -> list[tuple[str, float]]:
    """The steps of a weld start with their time in seconds."""
    gas = preflow_seconds(settings)
    return [("gas on", 0.0), ("arc on", gas), ("wire on", gas + 0.1)]
X
cat > "$W/weld-module/tests/test_preflow.py" <<'X'
import unittest

from weld.preflow import MAX_S, preflow_seconds, sequence


class Preflow(unittest.TestCase):
    def test_default(self):
        self.assertEqual(preflow_seconds({}), 0.5)

    def test_limits(self):
        self.assertEqual(preflow_seconds({"gas_preflow": 99}), MAX_S)
        self.assertEqual(preflow_seconds({"gas_preflow": -1}), 0.0)

    def test_arc_waits_for_gas(self):
        self.assertEqual(sequence({"gas_preflow": 2})[1], ("arc on", 2.0))


if __name__ == "__main__":
    unittest.main()
X
touch "$W/weld-module/weld/__init__.py" "$W/weld-module/tests/__init__.py"
cat > "$W/weld-module/main.py" <<'X'
from weld.preflow import sequence


def show(settings):
    for name, at in sequence(settings):
        line = f"{at:4.1f} s  {name}"
        print(line)


if __name__ == "__main__":
    show({"gas_preflow": 1.5})
X
printf '# weld-module\n\nStarts a weld: gas, arc, wire. Tests: `python3 -m unittest`\n' > "$W/weld-module/README.md"; printf '[project]\nname = "weld-module"\nversion = "3.2.0"\n' > "$W/weld-module/pyproject.toml"; printf '__pycache__/\n.env\n' > "$W/weld-module/.gitignore"
cat > "$W/cell-api/src/settings.js" <<'X'
// The settings an operator may change, with their limits.
export const limits = { gasPreflow: { min: 0, max: 5, unit: "s" }, wireSpeed: { min: 1, max: 20, unit: "m/min" } };

/** "" when the value is allowed, else a sentence for the operator. */
export function problem(name, value) {
  const l = limits[name];
  if (!l) return `Unknown setting ${name}`;
  if (typeof value !== "number" || Number.isNaN(value)) return `${name} must be a number`;
  return value < l.min || value > l.max ? `${name} must be between ${l.min} and ${l.max} ${l.unit}` : "";
}
X
cat > "$W/cell-api/src/server.js" <<'X'
import http from "node:http";
import { limits, problem } from "./settings.js";

const settings = { gasPreflow: 0.5, wireSpeed: 8 };
http.createServer((req, res) => {
  const url = new URL(req.url, "http://localhost");
  res.setHeader("content-type", "application/json"); res.setHeader("access-control-allow-origin", "*");
  if (url.pathname === "/settings") return res.end(JSON.stringify({ settings, limits }));
  if (url.pathname === "/check") return res.end(JSON.stringify({ problem: problem(url.searchParams.get("name"), Number(url.searchParams.get("value"))) }));
  res.statusCode = 404; res.end("{}");
}).listen(process.env.PORT || 4010, "127.0.0.1", () => console.log("API on http://localhost:" + (process.env.PORT || 4010)));
X
cat > "$W/cell-api/test/settings.test.js" <<'X'
import test from "node:test";
import assert from "node:assert/strict";
import { problem } from "../src/settings.js";

test("inside the limits", () => assert.equal(problem("gasPreflow", 2), ""));
test("outside the limits", () => assert.match(problem("gasPreflow", 9), /between 0 and 5 s/));
test("no number", () => assert.match(problem("gasPreflow", "a"), /must be a number/));
X
printf '{\n  "name": "cell-api",\n  "version": "2.4.1",\n  "type": "module",\n  "scripts": { "start": "node src/server.js", "test": "node --test" }\n}\n' > "$W/cell-api/package.json"; printf '# cell-api\n\nThe settings of the weld cell.\n' > "$W/cell-api/README.md"; printf 'node_modules/\n.env\n' > "$W/cell-api/.gitignore"; echo 'SECRET_KEY=only-a-sample' > "$W/cell-api/.env"
cat > "$W/cell-panel/index.html" <<'X'
<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>Operator panel</title>
    <link rel="stylesheet" href="src/panel.css" />
  </head>
  <body>
    <main>
      <h1>Weld settings</h1>
      <label>Wire speed <output id="wire-out"></output><input id="wire" type="range" min="1" max="20" value="8" /></label>
      <button id="save">Save</button>
      <p id="note" role="status"></p>
    </main>
    <script type="module" src="src/panel.js"></script>
  </body>
</html>
X
cat > "$W/cell-panel/src/panel.js" <<'X'
const wire = document.querySelector("#wire");
const out = document.querySelector("#wire-out");
const show = () => (out.textContent = `${wire.value} m/min`);
wire.addEventListener("input", show);
document.querySelector("#save").addEventListener("click", () => (document.querySelector("#note").textContent = "Saved"));
show();
X
cat > "$W/cell-panel/src/panel.css" <<'X'
body { font: 18px system-ui, sans-serif; margin: 0; background: #f4f4f2; color: #1c1c1a; }
main { max-width: 480px; margin: 48px auto; display: grid; gap: 24px; }
label { display: grid; gap: 8px; }
button { background: #1f6f6b; color: white; border: 0; border-radius: 6px; padding: 12px; font: inherit; }
X
cat > "$W/cell-panel/serve.js" <<'X'
// A tiny server for the panel that reloads the page when a file changes.
import http from "node:http"; import fs from "node:fs"; import path from "node:path"; import { fileURLToPath } from "node:url";
const root = path.dirname(fileURLToPath(import.meta.url)), type = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" }, open = new Set();
fs.watch(root, { recursive: true }, () => open.forEach((r) => r.write("data: 1\n\n")));
http.createServer((q, r) => {
  if (q.url === "/reload") { r.writeHead(200, { "content-type": "text/event-stream" }); open.add(r); return q.on("close", () => open.delete(r)); }
  const f = path.join(root, path.normalize(q.url.split("?")[0]).replace(/\/$/, "/index.html")); if (!f.startsWith(root) || !fs.existsSync(f)) { r.statusCode = 404; return r.end(); }
  let t = fs.readFileSync(f); if (f.endsWith(".html")) t = String(t).replace("</body>", '<script>new EventSource("/reload").onmessage = () => location.reload()</script></body>'); r.setHeader("content-type", type[path.extname(f)] || "text/plain"); r.end(t);
}).listen(process.env.PORT || 5180, "127.0.0.1", () => console.log("Panel on http://localhost:" + (process.env.PORT || 5180)));
X
printf '{\n  "name": "cell-panel",\n  "version": "1.9.0",\n  "type": "module",\n  "scripts": { "dev": "node serve.js" }\n}\n' > "$W/cell-panel/package.json"; printf '# cell-panel\n\nThe page of the operator. `npm run dev`\n' > "$W/cell-panel/README.md"
printf '"""Reads height profiles."""\n\n\ndef gaps(profile: list[float | None]) -> list[int]:\n    """The places where the scanner saw nothing."""\n    return [i for i, z in enumerate(profile) if z is None]\n' > "$D/line-scanner/scanner-core/scanner/profile.py"; touch "$D/line-scanner/scanner-core/scanner/__init__.py" "$D/line-scanner/scanner-core/tests/__init__.py"
printf 'import unittest\n\nfrom scanner.profile import gaps\n\n\nclass Gaps(unittest.TestCase):\n    def test_gaps(self):\n        self.assertEqual(gaps([1.0, None, 2.0, None]), [1, 3])\n' > "$D/line-scanner/scanner-core/tests/test_profile.py"; printf '__pycache__/\n' > "$D/line-scanner/scanner-core/.gitignore"
for r in weld-cell/weld-module weld-cell/cell-api weld-cell/cell-panel line-scanner/scanner-core; do
  n="$(basename "$r")"; git init -q --bare -b main "$D/remote/$n.git"
  (cd "$D/$r"; git init -q -b main; git config user.name "Sample User"; git config user.email sample@example.com; git add -A; git commit -qm "feat: first version"; git remote add origin "$D/remote/$n.git"; git push -q -u origin main)
done
echo "Made in $D: weld-cell/{weld-module,cell-api,cell-panel}, line-scanner/scanner-core, remotes in remote/"
