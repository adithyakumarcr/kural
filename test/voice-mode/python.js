// Which Python the voice mode tests use: KURAL_VOICE_PYTHON, else the dev environment build/voice-dev/venv (made by
// scripts/voice-mode/dev-env.sh), else none (the tests that need the helper skip, saying why).
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

function testPython({ need = ["numpy"] } = {}) {
  const tries = [process.env.KURAL_VOICE_PYTHON, path.join(__dirname, "../../build/voice-dev/venv/bin/python")].filter(Boolean);
  for (const py of tries) {
    if (!fs.existsSync(py)) continue;
    const r = spawnSync(py, ["-c", need.map((m) => `import ${m}`).join(";") || "pass"], { encoding: "utf8" });
    if (r.status === 0) return py;
  }
  return null;
}

module.exports = { testPython, MODELS: path.join(__dirname, "../../build/voice-dev/models") };
