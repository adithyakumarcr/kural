// Made-up repos for the New project dialog, for people who don't want to use their own files. Owner: around
import { WELD_CELL, LINE_SCANNER } from "../../data/files.js";
export const GRIPPER = {
  "gripper-module/README.md": "# gripper-module\n\nOpens and closes the gripper and checks if there is a part in it.\n\n    pytest -q\n",
  "gripper-module/pyproject.toml": '[project]\nname = "gripper-module"\nversion = "0.3.0"\nrequires-python = ">=3.12"\n',
  "gripper-module/gripper/grip.py": 'from dataclasses import dataclass\n\n\n@dataclass(frozen=True)\nclass Grip:\n    force_n: int = 40\n    width_mm: float = 62.0\n\n\ndef has_part(measured_mm: float, grip: Grip, tolerance_mm: float = 0.5) -> bool:\n    """A part is in the gripper when it can not close completely."""\n    return abs(measured_mm - grip.width_mm) <= tolerance_mm\n',
  "gripper-module/tests/test_grip.py": "from gripper.grip import Grip, has_part\n\n\ndef test_part_in_gripper():\n    assert has_part(62.2, Grip())\n\n\ndef test_empty_gripper():\n    assert not has_part(0.0, Grip())\n",
  "gripper-api/package.json": '{\n  "name": "gripper-api",\n  "version": "0.2.0",\n  "type": "module",\n  "scripts": { "start": "node src/server.js" }\n}\n',
  "gripper-api/src/server.js": 'import { createServer } from "node:http";\nimport { grip } from "./routes/grip.js";\n\ncreateServer(async (req, res) => {\n  if (req.url === "/grip") return grip(req, res);\n  res.writeHead(404).end();\n}).listen(8090);\n',
  "gripper-api/src/routes/grip.js": 'export function grip(req, res) {\n  res.writeHead(200, { "content-type": "application/json" });\n  res.end(JSON.stringify({ part: true, widthMm: 62.1 }));\n}\n',
  "gripper-panel/package.json": '{\n  "name": "gripper-panel",\n  "version": "0.1.0",\n  "scripts": { "dev": "vite" }\n}\n',
  "gripper-panel/src/App.vue": '<script setup>\nimport { ref } from "vue";\nconst part = ref(true);\n</script>\n\n<template>\n  <main>\n    <h1>Gripper</h1>\n    <p>{{ part ? "Part in the gripper" : "Empty" }}</p>\n  </main>\n</template>\n',
  "gripper-docs/README.md": "# Gripper\n\n- wiring.md: the plugs of the gripper\n- Force: 40 N, never more than 60 N with thin sheets\n",
  "gripper-docs/wiring.md": "# Wiring\n\n| Pin | Signal |\n|---|---|\n| 1 | 24 V |\n| 2 | Open |\n| 3 | Close |\n| 4 | Part there |\n",
};
const DOCS = { "cell-docs/README.md": "# cell-docs\n\nHow the weld cell is built and serviced.\n\n- service.md: what to check every 500 hours\n", "cell-docs/service.md": "# Service, every 500 hours\n\n1. Change the contact tip.\n2. Clean the gas nozzle.\n3. Check the gas flow: 12 to 15 litres a minute.\n4. Save the settings of the panel.\n" };
const TOOLS = { "seam-tools/README.md": "# seam-tools\n\nSmall helpers for seam tracking.\n", "seam-tools/LICENSE": "MIT License\n", "seam-tools/seam/line.py": 'def middle(profile: list[float]) -> float:\n    """The place of the deepest point, between 0 and 1."""\n    return profile.index(min(profile)) / max(1, len(profile) - 1)\n' };
const only = (all, repo) => Object.fromEntries(Object.entries(all).filter(([p]) => p.startsWith(repo + "/")));
// repos on a server. ssh: the key is refused the first time. foreign: written by someone he doesn't know
export const SERVER = [
  { id: "gripper-module", on: "azure", at: "https://dev.azure.com/weld/cell/_git/gripper-module" }, { id: "cell-docs", on: "azure", at: "git@ssh.dev.azure.com:v3/weld/cell/cell-docs" }, { id: "weld-module", on: "azure", at: "https://dev.azure.com/weld/cell/_git/weld-module" },
  { id: "scanner-view", on: "github", at: "https://github.com/weld/scanner-view" }, { id: "seam-tools", on: "github", at: "https://github.com/open-seam/seam-tools", foreign: true },
];
export function filesOf(repo) { for (const all of [GRIPPER, DOCS, TOOLS, WELD_CELL, LINE_SCANNER]) { const f = only(all, repo); if (Object.keys(f).length) return f; } return { [`${repo}/README.md`]: `# ${repo}\n\nThis demo has no network, so only this page is here.\n` }; }
