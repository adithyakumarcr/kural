// Grey suggestions for the sample files, written by hand. In your own files only one careful rule: repeat the pattern of the line above.
import { S, files, base } from "../../core/store.js";
import { STORY } from "../../data/files.js";
const story = (path, re, n) => { const l = STORY[path].split("\n"), i = l.findIndex((x) => re.test(x)); return l.slice(i, i + n); };
const has = (p, re) => re.test(files.value[p]?.text || "");
// block = lines as they would stand in the file. in: only below this class
const KNOWN = {
  "weld-module/weld/preflow.py": () => [
    { in: "Preflow", b: ["    def remaining_ms(self, now_ms: int) -> int:", "        elapsed = now_ms - self.started_ms", "        return max(0, self.settings.gas_preflow_ms - elapsed)"] },
    { in: "PreflowSettings", b: story("weld-module/weld/preflow.py", /def __post_init__/, 3), if: has("weld-module/weld/preflow.py", /^MAX_PREFLOW_MS/m) },
    { in: "", b: ["MAX_PREFLOW_MS = 5000"] },
    { in: "Preflow", b: story("weld-module/weld/preflow.py", /def update/, 5), keep: true },
  ],
  "weld-module/weld/states.py": () => [{ in: "Phase", b: ['    FAULT = "fault"'] }, { in: "Phase", b: ['    POSTFLOW = "postflow"'] }],
  "weld-module/weld/signals.py": () => [{ in: "Signals", b: ["    def all_off(self) -> None:", "        self.arc(on=False)", "        self.gas_valve(open=False)"] }],
  "weld-module/tests/test_preflow.py": () => [{ in: "", b: ["def test_half_a_second_is_normal():", "    assert PreflowSettings().gas_preflow_ms == 500"] }],
  "cell-api/src/limits.js": () => [{ b: ["  gasPreflow: { min: 0, max: 5000, step: 100 },"] }, { b: ["  voltage: { min: 14, max: 32 },"] }, { b: ["  craterFill: { min: 0, max: 100 },"] }],
  "cell-api/src/routes/settings.js": () => [{ b: story("cell-api/src/routes/settings.js", /gas-preflow/, 8), if: has("cell-api/src/limits.js", /gasPreflow/) }],
  "cell-panel/src/WeldSettings.vue": () => [{ b: story("cell-panel/src/WeldSettings.vue", /gasPreflow/, 1) }],
};
const NAMES = { gasPreflow: "Gas pre-flow|Gasvorströmzeit", gasPostflow: "Gas post-flow|Gasnachströmzeit", voltage: "Voltage|Spannung", craterFill: "Crater fill|Kraterfüllen" };
const cls = (l, n) => { for (let i = n; i >= 0; i--) { const m = /^class (\w+)/.exec(l[i]); if (m) return m[1]; if (/^\S/.test(l[i]) && i < n && !/^[@)#\]]/.test(l[i])) return ""; } return ""; };

/** The text that could follow the cursor, or "". A bracket or quote that the editor closed by itself may stand behind the cursor. */
export function suggest(path, lines, line, col) {
  const rest = (lines[line - 1] ?? "").slice(col - 1).trim(); if (rest && !/^["')\]}]+$/.test(rest)) return ""; const s = find(path, lines, line, col); let i = 0; for (const ch of s) if (ch === rest[i]) i++; return i === rest.length ? s : "";
}
function find(path, lines, line, col) {
  const cur = lines[line - 1] ?? "", pre = cur.slice(0, col - 1), t = pre.trimStart(), ind = pre.slice(0, pre.length - t.length);
  const above = [...lines.slice(0, line - 1)].reverse().find((x) => x.trim()) || "", all = lines.filter((_, i) => i !== line - 1).join("\n");
  for (const k of (S.projectId === "weld-cell" && KNOWN[path]?.()) || []) {
    if (k.if === false || (k.in !== undefined && cls(lines, line - 1) !== k.in && !(k.in === "" && !ind && cls(lines, line - 1) === ""))) continue; const b = k.b;
    for (let i = 0; i < b.length; i++) {
      const w = b[i].trim(), own = b[i].slice(0, b[i].length - b[i].trimStart().length); if (i ? above.trim() !== b[i - 1].trim() || lines[line - 2]?.trim() !== b[i - 1].trim() : t.length < 2 || all.includes(w)) continue; if (!w.startsWith(t) || w === t && i === b.length - 1) continue;
      if (i && b.slice(i).every((x) => all.includes(x.trim())) && k.keep) continue; if (i && !t && all.includes(w) && !k.keep && b.length < 3) continue;
      const shift = (x) => (x.startsWith(own) ? ind + x.slice(own.length) : x); return [(!t && own.length > ind.length ? own.slice(ind.length) : "") + w.slice(t.length), ...b.slice(i + 1).map((x) => (own.length > ind.length && !t ? x : shift(x)))].join("\n");
    }
  }
  let m;
  if (S.projectId === "weld-cell") {
    if (path === "cell-api/src/limits.js" && (m = /^(\w+):\s*(\{?)$/.exec(t)) && ind) { const s = /\s$/.test(t) || m[2] ? "" : " "; return s + (m[2] ? " min: 0, max: 100 }," : "{ min: 0, max: 100 },"); }
    // a text that one language file has and the other does not
    if ((m = /i18n\/(en|de)\.json$/.exec(path)) && /^"[\w.]*("(:\s*)?)?$/.test(t)) {
      const other = path.replace(/(en|de)\.json$/, m[1] === "en" ? "de.json" : "en.json"), keys = [...(files.value[other]?.text || "").matchAll(/"([\w.]+)":/g)].map((x) => x[1]), mine = new Set([...all.matchAll(/"([\w.]+)":/g)].map((x) => x[1])), name = /"([\w.]*)/.exec(t)[1], top = name.slice(0, name.lastIndexOf(".") + 1), key = keys.find((x) => !mine.has(x) && x.startsWith(name)) || (top && name !== top ? Object.keys(NAMES).map((x) => top + x).find((x) => !mine.has(x) && x.startsWith(name)) : ""); if (!key) return "";
      const w = NAMES[key.split(".").pop()]?.split("|")[m[1] === "en" ? 0 : 1] || "", full = `"${key}": "${w}"${/^\s*"/.test(lines[line] || "") ? "," : ""}`; return full.startsWith(t) ? full.slice(t.length) : "";
    }
  }
  // same pattern as the line above: "self.signals = signals" gives "self.settings = " its "settings"
  if ((m = /^((?:[\w$]+\.)*([\w$]+))(\s*[=:]\s+)$/.exec(t))) { const a = above.trim().match(/^((?:[\w$]+\.)*([\w$]+))(\s*[=:]\s+)(.+)$/); if (a && a[2].length > 2 && a[1].slice(0, -a[2].length) === m[1].slice(0, -m[2].length) && a[3].trim() === m[3].trim() && new RegExp(`\\b${a[2].replace(/\$/g, "\\$")}\\b`).test(a[4]) && above.match(/^\s*/)[0] === ind) return a[4].split(a[2]).join(m[2]); }
  return "";
}
