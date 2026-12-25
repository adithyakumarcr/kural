// Big jobs that Kural can share between several agents. Owner: agents
// A job: { id, re, title, page?: what the preview shows, agree, parts, extra, clash }. A part: { n, repo, min: minutes of work, after?, need?: a command it has to ask for, check, msg: what it did, for the commit, task, steps }
// A step: [text] something it reads, or [text, path, (text, files) => new text] a real change in the sample project. The change starts from what is in the file NOW, so his own edits stay.
const T = (s) => s.replace(/^\n/, ""), once = (t, re, to) => (t ?? "").replace(re, to), neu = (fn) => Object.assign(fn, { neu: true }), make = (text) => neu((t) => t || T(text));   // neu: writes a file that is not there yet
// adds or changes words in a JSON file ([old, new]: only where it still is the old one), before the last one, so that the difference stays small
const words = (o) => (t) => { let j; try { j = JSON.parse(t); } catch { return t; } const old = Object.entries(j).map(([k, v]) => [k, Array.isArray(o[k]) ? (v === o[k][0] ? o[k][1] : v) : o[k] ?? v]), neu = Object.entries(o).filter(([k, v]) => !(k in j) && !Array.isArray(v)); return JSON.stringify(Object.fromEntries([...old.slice(0, -1), ...neu, ...old.slice(-1)]), null, 2) + "\n"; };
const API = "cell-api/src/routes/settings.js", LIM = "cell-api/src/limits.js", EN = "cell-panel/src/i18n/en.json", DE = "cell-panel/src/i18n/de.json", PAGE = "cell-panel/src/WeldSettings.vue", SLIDER = "cell-panel/src/components/SettingSlider.vue", LOGIN = "cell-panel/src/LoginForm.vue", CYCLE = "weld-module/weld/cycle.py";
const gas = (f) => /gasPreflow/.test(f[LIM]?.text || "");

const GERMAN = {
  id: "german", re: /translat|german|deutsch/i, title: "Translate the rest to German", page: "/settings", lang: "de", agree: ["Formal German, keys like `login.name`"],
  parts: [
    { n: "Panel texts", repo: "cell-panel", min: 11, need: "npm ci", check: "npm test", msg: "feat: log in page in German, clearer words on the panel", task: "The log in page in German, and a look at the German texts that are there.", steps: [
      ["Read `LoginForm.vue`, `WeldSettings.vue` and `de.json`"], ["Compared `en.json` with `de.json`"],
      ["Changed `en.json`", EN, words({ "login.name": "Name", "login.pin": "PIN", "login.button": "Log in" })],
      ["Changed `de.json`", DE, words({ "settings.current": ["Strom", "Stromstärke"], "login.name": "Name", "login.pin": "PIN", "login.button": "Anmelden" })],
      ["Changed `LoginForm.vue`", LOGIN, (t) => [[/<label>Name </, '<label>{{ $t("login.name") }} <'], [/<label>PIN </, '<label>{{ $t("login.pin") }} <'], [/<button>Log in</, '<button>{{ $t("login.button") }}<']].reduce((x, [r, y]) => once(x, r, y), t)],
      ["Looked for words that are in one language only"]] },
    { n: "Error messages", repo: "cell-api", min: 8, need: "npm ci", check: "npm test", msg: "feat: error messages in English and German", task: "What the API answers when it refuses a value, in English and German.", steps: [
      ["Read `routes/settings.js` and `limits.js`"], ["Listed the errors an operator can see"],
      ["Wrote `messages.js`", "cell-api/src/messages.js", neu((t, f) => t || T(`
// What the panel shows when the API refuses a value. English when a language is missing.
const messages = {
  "wireSpeed.range": {
    en: "Wire speed must be {min} to {max} m/min",
    de: "Der Drahtvorschub muss zwischen {min} und {max} m/min liegen",
  },${gas(f) ? `
  "gasPreflow.range": {
    en: "Gas pre-flow must be {min} to {max} ms",
    de: "Die Gasvorströmzeit muss zwischen {min} und {max} ms liegen",
  },` : ""}
};

export function message(key, req, values = {}) {
  const lang = req.acceptsLanguages("de", "en") || "en";
  const text = messages[key]?.[lang] ?? messages[key]?.en ?? key;
  return text.replace(/\\{(\\w+)\\}/g, (_, name) => values[name] ?? "");
}
`))],
      ["Changed `routes/settings.js`", API, (t) => { const x = once(once(t, /error: "wireSpeed must[^"]*"/, 'error: message("wireSpeed.range", req, limits.wireSpeed)'), /error: "gasPreflowMs must[^"]*"/, 'error: message("gasPreflow.range", req, limits.gasPreflow)'); return x === t || /messages\.js/.test(x) ? x : once(x, /(import \{ cell \}[^\n]*\n)/, '$1import { message } from "../messages.js";\n'); }],
      ["Read the changes once more"]] },
    { n: "Glossary", repo: "cell-panel", min: 5, need: "npm ci", check: "npm test", msg: "docs: one German word for one thing", task: "One German word for one thing, as in the manual.", steps: [
      ["Read every word on the panel and in the module"], ["Chose one German word for each of 6"],
      ["Wrote `i18n/glossary.md`", "cell-panel/src/i18n/glossary.md", make(`
# Words on the panel

One German word for one thing, as in the manual.

| English | German |
|---|---|
| current | Schweißstrom |
| wire speed | Drahtvorschub |
| gas pre-flow | Gasvorströmzeit |
| ignition | Zünden |
| crater fill | Kraterfüllen |
| weld settings | Schweißparameter |
`)],
      ["Needs `Schweißstrom` in `de.json`, a file of Panel texts"]] },
    { n: "State names", repo: "weld-module", min: 5, after: "Glossary", check: "pytest -q", msg: "feat: German names for the phases", task: "A German name for every phase of the weld cycle.", steps: [
      ["Read `states.py` and the glossary"],
      ["Wrote `names.py`", "weld-module/weld/names.py", make(`
"""German names of the phases, the same words as in the glossary of cell-panel."""

from .states import Phase

NAMES = {
    Phase.IDLE: "Bereit",
    Phase.PREFLOW: "Gasvorströmen",
    Phase.IGNITION: "Zünden",
    Phase.WELDING: "Schweißen",
    Phase.CRATER: "Kraterfüllen",
}


def name(phase: Phase) -> str:
    return NAMES.get(phase, phase.value)
`)],
      ["Changed `cycle.py`", CYCLE, (t) => (/names import/.test(t) ? t : once(once(t, /(from \.preflow import)/, "from .names import name\n$1"), /\n*$/, "\n\n    @property\n    def phase_name(self) -> str:\n        return name(self.phase)\n"))]] }],
  extra: [
    { n: "Help texts", repo: "cell-panel", min: 6, need: "npm ci", check: "npm test", re: /help/i, msg: "docs: help texts in English and German", task: "The help beside every slider, in English and German.", steps: [
      ["Read the sliders of the page"],
      ["Wrote `help/en.md`", "cell-panel/src/help/en.md", make(`
# Help

## Current
More current goes deeper into the metal and makes more heat.

## Wire speed
Faster wire needs more current. Change both in small steps.
`)],
      ["Wrote `help/de.md`", "cell-panel/src/help/de.md", make(`
# Hilfe

## Schweißstrom
Mehr Strom dringt tiefer in das Metall ein und erzeugt mehr Wärme.

## Drahtvorschub
Ein schnellerer Draht braucht mehr Strom. Ändern Sie beides in kleinen Schritten.
`)]] },
    { n: "Read me", repo: "weld-module", min: 4, check: "", re: /read ?me|docs?\b/i, msg: "docs: read me in German", task: "The README of the weld module in German.", steps: [
      ["Read `README.md`"],
      ["Wrote `README.de.md`", "weld-module/README.de.md", make(`
# weld-module

Der Zustandsautomat der Schweißzelle: Gas, Lichtbogen, Schweißen, Kraterfüllen.

    pytest -q
`)]] }],
  // both want this line: a is in the file, b is what the other one needs
  clash: { path: DE, a: "Panel texts", b: "Glossary", re: /^\s*"settings\.current":\s*"([^"]*)"/, from: "Stromstärke", to: "Schweißstrom" },
};

const UNITS = {
  id: "units", re: /\bunits?\b(?! tests?)/i, title: "Add a unit beside every value", page: "/settings", agree: ["A, m/min and ms, with a space before the unit"],
  parts: [
    { n: "Panel", repo: "cell-panel", min: 8, need: "npm ci", check: "npm test", msg: "feat: a unit beside every value", task: "A unit beside the value and at both ends of every slider.", steps: [
      ["Read `WeldSettings.vue` and `SettingSlider.vue`"],
      ["Wrote `format.js`", "cell-panel/src/format.js", make(`
// 185 and "A" become "185 A". Without a unit only the number.
export const withUnit = (value, unit) => (unit ? \`\${value} \${unit}\` : String(value));
`)],
      ["Changed `SettingSlider.vue`", SLIDER, (t) => (/withUnit/.test(t) ? t : [[/(import \{ ref \} from "vue";\n)/, '$1import { withUnit } from "../format.js";\n'], [/\{\{ value \}\} \{\{ unit \}\}/, "{{ withUnit(value, unit) }}"], [/(\n *)(<input type="range"[^\n]*)/, '$1$2$1<span class="ends"><i>{{ withUnit(min, unit) }}</i><i>{{ withUnit(max, unit) }}</i></span>']].reduce((x, [r, y]) => once(x, r, y), t))],
      ["Looked at both sliders in the preview"]] },
    { n: "API", repo: "cell-api", min: 6, need: "npm ci", check: "npm test", msg: "feat: units in limits, answers and errors", task: "The unit in every limit, answer and error of the API.", steps: [
      ["Read `limits.js` and `routes/settings.js`"],
      ["Changed `limits.js`", LIM, (t) => [["current", "A"], ["wireSpeed", "m/min"], ["gasPreflow", "ms"]].reduce((x, [k, u]) => once(x, new RegExp(`(${k}: \\{(?:(?!unit).)*?) \\}`), `$1, unit: "${u}" }`), t)],
      ["Changed `routes/settings.js`", API, (t) => [[/must be 2 to 18"/, 'must be 2 to 18 m/min"'], [/must be 0 to 5000"/, 'must be 0 to 5000 ms"'], [/res\.json\(\{ wireSpeed: speed \}\)/, "res.json({ wireSpeed: speed, unit: limits.wireSpeed.unit })"], [/res\.json\(\{ gasPreflowMs: ms \}\)/, "res.json({ gasPreflowMs: ms, unit: limits.gasPreflow.unit })"]].reduce((x, [r, y]) => once(x, r, y), t)],
      ["Read the changes once more"]] },
    { n: "State machine", repo: "weld-module", min: 5, check: "pytest -q", msg: "feat: the unit of every value for the cell", task: "The unit of every value that goes to the cell.", steps: [
      ["Read `signals.py` and `preflow.py`"],
      ["Wrote `units.py`", "weld-module/weld/units.py", make(`
"""The unit of every value that goes to the cell."""

UNITS = {
    "current": "A",
    "wire_speed": "m/min",
    "gas_preflow_ms": "ms",
}


def with_unit(key: str, value: float) -> str:
    return f"{value:g} {UNITS[key]}"
`)],
      ["Changed `README.md`", "weld-module/README.md", (t) => (/units\.py/.test(t) ? t : t.replace(/\n*$/, "\n\nEvery value has a unit, see `weld/units.py`.\n"))]] },
    { n: "Docs", repo: "cell-api", min: 4, after: "API", check: "", msg: "docs: table of values, limits and units", task: "A table with every value, its limits and its unit.", steps: [
      ["Read the new `limits.js`"],
      ["Wrote `README.md`", "cell-api/README.md", neu((t, f) => (/\| Value \|/.test(t || "") ? t : `${t ? t.replace(/\n*$/, "\n\n") : "# cell-api\n\nThe API between the operator panel and the weld module.\n\n"}| Value | Smallest | Largest | Unit |\n|---|---|---|---|\n| current | 40 | 350 | A |\n| wireSpeed | 2 | 18 | m/min |\n${gas(f) ? "| gasPreflow | 0 | 5000 | ms |\n" : ""}`))]] }],
  extra: [],
};

const TESTS = {
  id: "tests", re: /\btests?\b/i, title: "Write the missing tests", agree: ["Only new test files, no other code changes"],
  parts: [
    { n: "Weld cycle", repo: "weld-module", min: 9, check: "pytest -q", msg: "test: the cycle from gas to crater fill", task: "Tests for the cycle from gas to crater fill.", steps: [
      ["Read `cycle.py` and `conftest.py`"], ["Listed what can go wrong between gas and arc"],
      ["Wrote `test_cycle.py`", "weld-module/tests/test_cycle.py", make(`
from weld.cycle import WeldCycle
from weld.preflow import PreflowSettings
from weld.states import Phase


def test_starts_with_gas(signals):
    cycle = WeldCycle(signals, PreflowSettings())
    cycle.start(now_ms=0)
    assert cycle.phase is Phase.PREFLOW
    assert ("gas_valve", True) in signals.bus.log


def test_arc_comes_after_the_gas(signals):
    cycle = WeldCycle(signals, PreflowSettings(gas_preflow_ms=500))
    cycle.start(now_ms=0)
    assert cycle.tick(now_ms=500) is Phase.IGNITION
    assert signals.bus.log[-1] == ("arc", True)


def test_stop_closes_everything(signals):
    cycle = WeldCycle(signals, PreflowSettings())
    cycle.start(now_ms=0)
    cycle.stop()
    assert signals.bus.log[-2:] == [("arc", False), ("gas_valve", False)]
    assert cycle.phase is Phase.IDLE
`)]] },
    { n: "API routes", repo: "cell-api", min: 7, need: "npm ci", check: "npm test", msg: "test: what the API refuses", task: "Tests for what the API takes and what it refuses.", steps: [
      ["Read `routes/settings.js` and `settings.test.js`"],
      ["Wrote `routes.test.js`", "cell-api/test/routes.test.js", make(`
import assert from "node:assert";
import { once } from "node:events";
import test from "node:test";
import express from "express";
import { settings } from "../src/routes/settings.js";

async function put(path, body) {
  const server = express().use(express.json()).use(settings).listen(0);
  await once(server, "listening");
  const res = await fetch(\`http://localhost:\${server.address().port}\${path}\`, {
    method: "PUT",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  server.close();
  return res.status;
}

test("refuses a wire that is too fast", async () => {
  assert.equal(await put("/settings/wire-speed", { wireSpeed: 19 }), 422);
});

test("refuses a wire that is too slow", async () => {
  assert.equal(await put("/settings/wire-speed", { wireSpeed: 1 }), 422);
});
`)]] },
    { n: "Slider", repo: "cell-panel", min: 7, need: "npm ci", check: "npm test", msg: "test: the slider of the panel", task: "Tests for the slider the operator uses.", steps: [
      ["Read `SettingSlider.vue`"],
      ["Wrote `SettingSlider.test.js`", "cell-panel/test/SettingSlider.test.js", make(`
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import SettingSlider from "../src/components/SettingSlider.vue";

const slider = () =>
  mount(SettingSlider, {
    props: { label: "settings.current", unit: "A", min: 40, max: 350, start: 185 },
    global: { mocks: { $t: (key) => key } },
  });

test("shows the value with its unit", () => {
  expect(slider().text()).toContain("185 A");
});

test("follows the handle", async () => {
  const s = slider();
  await s.find("input").setValue(200);
  expect(s.text()).toContain("200 A");
});
`)]] },
    { n: "Signals", repo: "weld-module", min: 4, check: "pytest -q", msg: "test: the signals to the cell", task: "Tests for the wires to the cell.", steps: [
      ["Read `signals.py`"],
      ["Wrote `test_signals.py`", "weld-module/tests/test_signals.py", make(`
def test_gas_valve(signals):
    signals.gas_valve(open=True)
    signals.gas_valve(open=False)
    assert signals.bus.log == [("gas_valve", True), ("gas_valve", False)]


def test_arc(signals):
    signals.arc(on=True)
    assert signals.bus.log == [("arc", True)]


def test_wire_speed(signals):
    signals.wire_speed(7.2)
    assert signals.bus.log == [("wire_speed", 7.2)]
`)]] }],
  extra: [],
};

const CRATER = {
  id: "crater", re: /crater/i, title: "Build the crater fill", page: "/settings", agree: ["`crater_ms` is 800, `crater_current` is 40 %"],
  parts: [
    { n: "State machine", repo: "weld-module", min: 9, check: "pytest -q", msg: "feat: crater fill after welding", task: "A new step after welding that lowers the current and then stops the arc.", steps: [
      ["Read `cycle.py`, `preflow.py` and `states.py`"],
      ["Wrote `crater.py`", "weld-module/weld/crater.py", make(`
"""Crater fill: lower the current at the end of the seam, then stop the arc."""

from dataclasses import dataclass

from .states import Phase, State


@dataclass(frozen=True)
class CraterSettings:
    crater_ms: int = 800
    crater_current: float = 0.4  # part of the welding current


class CraterFill(State):
    phase = Phase.CRATER

    def __init__(self, settings: CraterSettings) -> None:
        super().__init__()
        self.settings = settings

    def enter(self, now_ms: int) -> None:
        self.started_ms = now_ms

    def current(self, welding_current: float, now_ms: int) -> float:
        """Goes down in a straight line."""
        part = min(1.0, (now_ms - self.started_ms) / self.settings.crater_ms)
        return welding_current * (1 - part * (1 - self.settings.crater_current))

    def update(self, now_ms: int) -> Phase:
        if now_ms - self.started_ms >= self.settings.crater_ms:
            return Phase.IDLE
        return Phase.CRATER
`)],
      ["Read the changes once more"]] },
    { n: "API", repo: "cell-api", min: 6, need: "npm ci", check: "npm test", msg: "feat: crater fill time and current", task: "Limits and routes for the two new values.", steps: [
      ["Read `limits.js` and `routes/settings.js`"],
      ["Changed `limits.js`", LIM, (t) => (/craterMs/.test(t) ? t : once(t, /\n\};\n?$/, "\n  craterMs: { min: 0, max: 3000, step: 100 },\n  craterCurrent: { min: 20, max: 100 },\n};\n"))],
      ["Changed `routes/settings.js`", API, (t) => (/crater-time/.test(t || "") ? t : (t || "").replace(/\n*$/, `\n${[["crater-time", "craterMs", "crater_ms", "0 to 3000"], ["crater-current", "craterCurrent", "crater_current", "20 to 100"]].map(([url, key, name, range]) => `
settings.put("/settings/${url}", async (req, res) => {
  const value = Number(req.body.${key});
  if (!(value >= limits.${key}.min && value <= limits.${key}.max)) {
    return res.status(422).json({ error: "${key} must be ${range}" });
  }
  await cell.set("${name}", value);
  res.json({ ${key}: value });
});
`).join("")}`))],
      ["Read the changes once more"]] },
    { n: "Panel", repo: "cell-panel", min: 6, need: "npm ci", check: "npm test", msg: "feat: sliders for the crater fill", task: "Two sliders for the operator, in English and German.", steps: [
      ["Read `WeldSettings.vue`"],
      ["Changed `en.json`", EN, words({ "settings.craterTime": "Crater fill time", "settings.craterCurrent": "Crater fill current" })],
      ["Changed `de.json`", DE, words({ "settings.craterTime": "Kraterfüllzeit", "settings.craterCurrent": "Kraterfüllstrom" })],
      ["Changed `WeldSettings.vue`", PAGE, (t) => (/craterTime/.test(t) ? t : once(t, /([ \t]*<SettingSlider\b[^>]*\/>\n)(?![\s\S]*<SettingSlider\b)/, '$1    <SettingSlider label="settings.craterTime" unit="s" :min="0" :max="3" :step="0.1" :start="0.8" />\n    <SettingSlider label="settings.craterCurrent" unit="%" :min="20" :max="100" :start="40" />\n'))]] },
    { n: "Tests", repo: "weld-module", min: 4, after: "State machine", check: "pytest -q", msg: "test: crater fill", task: "Tests for the new step.", steps: [
      ["Read `crater.py`"],
      ["Wrote `test_crater.py`", "weld-module/tests/test_crater.py", make(`
from weld.crater import CraterFill, CraterSettings
from weld.states import Phase


def test_current_goes_down():
    step = CraterFill(CraterSettings())
    step.enter(now_ms=0)
    assert step.current(200, now_ms=0) == 200
    assert round(step.current(200, now_ms=800)) == 80


def test_ends_after_its_time():
    step = CraterFill(CraterSettings(crater_ms=500))
    step.enter(now_ms=0)
    assert step.update(now_ms=499) is Phase.CRATER
    assert step.update(now_ms=500) is Phase.IDLE
`)]] }],
  extra: [],
};

export const JOBS = { "weld-cell": [GERMAN, UNITS, TESTS, CRATER] };
// what a repo is called when there is no prepared job, and the words that point at it
export const REPOS = { "cell-panel": ["Panel", /panel|page|slider|button|screen|operator/i], "cell-api": ["API", /\bapi\b|route|server|endpoint|limit|answer/i], "weld-module": ["State machine", /module|state|python|arc\b|gas\b|wire|cycle/i], "cell-deploy": ["Setup", /deploy|setup|controller|compose|update/i], "scanner-core": ["Driver", /driver|core|read|port|python/i], "scanner-view": ["Chart", /chart|view|draw|show/i] };
