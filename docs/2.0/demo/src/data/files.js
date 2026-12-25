// The made-up project "Weld cell". `base` is what Git knows. STORY holds the files as they look after the gas pre-flow task. Owner: chat
import { LOGIN, LOGIN_BEFORE } from "../views/chat/apps/login.js"; import { SAMPLE_TESTS } from "./tests.js";   // its tests, so that "39 tests passed" is true (code-side)
const T = (s) => s.replace(/^\n/, "");

export const WELD_CELL = {
  "weld-module/pyproject.toml": T(`
[project]
name = "weld-module"
version = "3.2.0"
requires-python = ">=3.11"

[tool.pytest.ini_options]
testpaths = ["tests"]
`),
  "weld-module/README.md": T(`
# weld-module

The state machine of the weld cell: gas, arc, welding, crater fill.

    pytest -q
`),
  "weld-module/weld/__init__.py": "",
  "weld-module/weld/states.py": T(`
from enum import Enum


class Phase(Enum):
    IDLE = "idle"
    PREFLOW = "preflow"
    IGNITION = "ignition"
    WELDING = "welding"
    CRATER = "crater"


class State:
    phase: Phase = Phase.IDLE
    started_ms: int = 0
`),
  "weld-module/weld/signals.py": T(`
class Signals:
    """Talks to the cell: gas valve, arc, wire feeder."""

    def __init__(self, bus) -> None:
        self.bus = bus

    def gas_valve(self, open: bool) -> None:
        self.bus.write("gas_valve", open)

    def arc(self, on: bool) -> None:
        self.bus.write("arc", on)

    def wire_speed(self, m_per_min: float) -> None:
        self.bus.write("wire_speed", m_per_min)
`),
  "weld-module/weld/preflow.py": T(`
"""Gas pre-flow: shield the seam before the arc starts."""

from dataclasses import dataclass

from .states import Phase, State
from .signals import Signals



@dataclass(frozen=True)
class PreflowSettings:
    gas_preflow_ms: int = 500


class Preflow(State):
    phase = Phase.PREFLOW

    def __init__(self, signals: Signals, settings: PreflowSettings) -> None:
        super().__init__()
        self.signals = signals
        self.settings = settings

    def enter(self, now_ms: int) -> None:
        self.started_ms = now_ms
        self.signals.gas_valve(open=True)

    def update(self, now_ms: int) -> Phase:
        return Phase.IGNITION
`),
  "weld-module/weld/cycle.py": T(`
from .preflow import Preflow, PreflowSettings
from .signals import Signals
from .states import Phase


class WeldCycle:
    """Runs one seam from gas to crater fill."""

    def __init__(self, signals: Signals, settings: PreflowSettings) -> None:
        self.signals = signals
        self.preflow = Preflow(signals, settings)
        self.phase = Phase.IDLE

    def start(self, now_ms: int) -> None:
        self.phase = Phase.PREFLOW
        self.preflow.enter(now_ms)

    def tick(self, now_ms: int) -> Phase:
        if self.phase is Phase.PREFLOW:
            self.phase = self.preflow.update(now_ms)
            if self.phase is Phase.IGNITION:
                self.signals.arc(on=True)
        return self.phase

    def stop(self) -> None:
        self.signals.arc(on=False)
        self.signals.gas_valve(open=False)
        self.phase = Phase.IDLE
`),
  "weld-module/tests/conftest.py": T(`
import pytest

from weld.signals import Signals


class FakeBus:
    def __init__(self) -> None:
        self.log = []

    def write(self, name, value) -> None:
        self.log.append((name, value))


@pytest.fixture
def signals():
    return Signals(FakeBus())
`),
  "weld-module/tests/test_preflow.py": T(`
from weld.preflow import Preflow, PreflowSettings


def test_opens_the_gas_valve(signals):
    state = Preflow(signals, PreflowSettings())
    state.enter(now_ms=0)
    assert ("gas_valve", True) in signals.bus.log
`),
  "cell-api/package.json": T(`
{
  "name": "cell-api",
  "type": "module",
  "version": "2.4.1",
  "scripts": {
    "start": "node src/server.js",
    "test": "node --test"
  },
  "dependencies": {
    "express": "^5.1.0"
  }
}
`),
  "cell-api/src/server.js": T(`
import express from "express";
import { cycle } from "./routes/cycle.js";
import { settings } from "./routes/settings.js";

const app = express();
app.use(express.json());
app.use(settings);
app.use(cycle);

app.listen(8080, () => console.log("cell-api on 8080"));
`),
  "cell-api/src/cell.js": T(`
// The only place that talks to the weld module.
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

export const cell = {
  async set(key, value) {
    const res = await fetch("http://weld-module:9000/settings", {
      method: "PUT",
      body: JSON.stringify({ [key]: value }),
    });
    return res.json();
  },

  async start() {
    await wait(300); // the last setting needs a moment
    await fetch("http://weld-module:9000/start", { method: "POST" });
  },

  async stop() {
    await fetch("http://weld-module:9000/stop", { method: "POST" });
  },
};
`),
  "cell-api/src/limits.js": T(`
export const limits = {
  current: { min: 40, max: 350 },
  wireSpeed: { min: 2, max: 18 },
};
`),
  "cell-api/src/routes/settings.js": T(`
import { Router } from "express";
import { limits } from "../limits.js";
import { cell } from "../cell.js";

export const settings = Router();

settings.put("/settings/wire-speed", async (req, res) => {
  const speed = Number(req.body.wireSpeed);
  if (speed < limits.wireSpeed.min || speed > limits.wireSpeed.max) {
    return res.status(422).json({ error: "wireSpeed must be 2 to 18" });
  }
  await cell.set("wire_speed", speed);
  res.json({ wireSpeed: speed });
});
`),
  "cell-api/src/routes/cycle.js": T(`
import { Router } from "express";
import { cell } from "../cell.js";

export const cycle = Router();

cycle.post("/start", async (req, res) => {
  await cell.start();
  res.json({ welding: true });
});

cycle.post("/stop", async (req, res) => {
  await cell.stop();
  res.json({ welding: false });
});
`),
  "cell-panel/package.json": T(`
{
  "name": "cell-panel",
  "version": "1.9.0",
  "scripts": {
    "dev": "vite --host",
    "test": "vitest run"
  },
  "dependencies": {
    "vue": "^3.5.0"
  },
  "devDependencies": {
    "@vitejs/plugin-vue": "^6.0.0",
    "@vue/test-utils": "^2.4.0",
    "vite": "^8.0.0",
    "vitest": "^4.0.0"
  }
}
`),
  "cell-panel/src/WeldSettings.vue": T(`
<script setup>
import SettingSlider from "./components/SettingSlider.vue";
</script>

<template>
  <main class="panel">
    <SettingSlider label="settings.current" unit="A" :min="40" :max="350" :start="185" />
    <SettingSlider label="settings.wireSpeed" unit="m/min" :min="2" :max="18" :step="0.1" :start="7.2" />
  </main>
</template>

<style>
.panel {
  --background: #f3f4f1;
  --text: #22262a;
  --bar: #2b3238;
  --slider: #48606e;
  --handle: 22px;
  --text-size: 14px;
}
</style>
`),
  [LOGIN]: LOGIN_BEFORE, ...SAMPLE_TESTS,
  "cell-panel/src/components/SettingSlider.vue": T(`
<script setup>
import { ref } from "vue";
const props = defineProps(["label", "unit", "min", "max", "step", "start"]);
const value = ref(props.start);
</script>

<template>
  <label class="field">
    {{ $t(label) }} <b>{{ value }} {{ unit }}</b>
    <input type="range" :min="min" :max="max" :step="step" v-model.number="value" />
  </label>
</template>
`),
  "cell-panel/src/i18n/en.json": T(`
{
  "settings.title": "Weld settings",
  "settings.current": "Current",
  "settings.wireSpeed": "Wire speed",
  "settings.save": "Save"
}
`),
  "cell-panel/src/i18n/de.json": T(`
{
  "settings.title": "Schweißparameter",
  "settings.current": "Strom",
  "settings.wireSpeed": "Drahtvorschub",
  "settings.save": "Speichern"
}
`),
  "cell-deploy/.env.example": T(`
CELL_NAME=cell-1
API_PORT=8080
`),
  "cell-deploy/compose.yaml": T(`
services:
  weld:
    image: weld-module:3.2.0
    env_file: .env
  api:
    image: cell-api:2.4.1
    ports: ["8080:8080"]
  panel:
    image: cell-panel:1.9.0
`),
  "cell-deploy/scripts/update.sh": T(`
#!/usr/bin/env bash
# Puts a new version on a weld cell and goes back if it does not start.
set -euo pipefail

cell="\${1:?Which cell? Example: update.sh cell-1}"
echo "Updating \$cell ..."
docker compose pull
docker compose up -d --wait || { echo "Did not start, going back."; docker compose rollback; exit 1; }
echo "Done."
`),
};

export const STORY = {
  "weld-module/weld/preflow.py": T(`
"""Gas pre-flow: shield the seam before the arc starts."""

from dataclasses import dataclass

from .states import Phase, State
from .signals import Signals

MAX_PREFLOW_MS = 5000


@dataclass(frozen=True)
class PreflowSettings:
    gas_preflow_ms: int = 500

    def __post_init__(self) -> None:
        if not 0 <= self.gas_preflow_ms <= MAX_PREFLOW_MS:
            raise ValueError("gas_preflow_ms out of range")


class Preflow(State):
    phase = Phase.PREFLOW

    def __init__(self, signals: Signals, settings: PreflowSettings) -> None:
        super().__init__()
        self.signals = signals
        self.settings = settings

    def enter(self, now_ms: int) -> None:
        self.started_ms = now_ms
        self.signals.gas_valve(open=True)

    def update(self, now_ms: int) -> Phase:
        elapsed = now_ms - self.started_ms
        if elapsed >= self.settings.gas_preflow_ms:
            return Phase.IGNITION
        return Phase.PREFLOW
`),
  "weld-module/tests/test_preflow.py": T(`
import pytest

from weld.preflow import Preflow, PreflowSettings
from weld.states import Phase


def test_opens_the_gas_valve(signals):
    state = Preflow(signals, PreflowSettings())
    state.enter(now_ms=0)
    assert ("gas_valve", True) in signals.bus.log


def test_waits_for_gas(signals):
    state = Preflow(signals, PreflowSettings(gas_preflow_ms=800))
    state.enter(now_ms=0)
    assert state.update(now_ms=799) is Phase.PREFLOW
    assert state.update(now_ms=800) is Phase.IGNITION


def test_rejects_out_of_range():
    with pytest.raises(ValueError):
        PreflowSettings(gas_preflow_ms=60000)
`),
  "cell-api/src/limits.js": T(`
export const limits = {
  current: { min: 40, max: 350 },
  wireSpeed: { min: 2, max: 18 },
  gasPreflow: { min: 0, max: 5000, step: 100 },
};
`),
  "cell-api/src/routes/settings.js": T(`
import { Router } from "express";
import { limits } from "../limits.js";
import { cell } from "../cell.js";

export const settings = Router();

settings.put("/settings/wire-speed", async (req, res) => {
  const speed = Number(req.body.wireSpeed);
  if (speed < limits.wireSpeed.min || speed > limits.wireSpeed.max) {
    return res.status(422).json({ error: "wireSpeed must be 2 to 18" });
  }
  await cell.set("wire_speed", speed);
  res.json({ wireSpeed: speed });
});

settings.put("/settings/gas-preflow", async (req, res) => {
  const ms = Number(req.body.gasPreflowMs);
  if (ms < limits.gasPreflow.min || ms > limits.gasPreflow.max) {
    return res.status(422).json({ error: "gasPreflowMs must be 0 to 5000" });
  }
  await cell.set("gas_preflow_ms", ms);
  res.json({ gasPreflowMs: ms });
});
`),
  "cell-panel/src/WeldSettings.vue": T(`
<script setup>
import SettingSlider from "./components/SettingSlider.vue";
</script>

<template>
  <main class="panel">
    <SettingSlider label="settings.current" unit="A" :min="40" :max="350" :start="185" />
    <SettingSlider label="settings.wireSpeed" unit="m/min" :min="2" :max="18" :step="0.1" :start="7.2" />
    <SettingSlider label="settings.gasPreflow" unit="s" :min="0" :max="5" :step="0.1" :start="0.5" />
  </main>
</template>

<style>
.panel {
  --background: #f3f4f1;
  --text: #22262a;
  --bar: #2b3238;
  --slider: #48606e;
  --handle: 22px;
  --text-size: 14px;
}
</style>
`),
  "cell-panel/src/i18n/en.json": T(`
{
  "settings.title": "Weld settings",
  "settings.current": "Current",
  "settings.wireSpeed": "Wire speed",
  "settings.gasPreflow": "Gas pre-flow",
  "settings.save": "Save"
}
`),
  "cell-panel/src/i18n/de.json": T(`
{
  "settings.title": "Schweißparameter",
  "settings.current": "Strom",
  "settings.wireSpeed": "Drahtvorschub",
  "settings.gasPreflow": "Gasvorströmzeit",
  "settings.save": "Speichern"
}
`),
};
// this one needs his OK, because cell-deploy is "ask first"
export const STORY_ASK = { "cell-deploy/.env.example": "CELL_NAME=cell-1\nAPI_PORT=8080\nGAS_PREFLOW_MS=500\n" };

export const LINE_SCANNER = {
  "scanner-core/scanner/port.py": T(`
import socket


class Port:
    def __init__(self, host: str) -> None:
        self.sock = socket.create_connection((host, 5020), timeout=0.2)

    def read(self, n: int) -> bytes:
        return self.sock.recv(n)
`),
  "scanner-core/scanner/profile.py": T(`
from .port import Port


def read_profile(port: Port) -> list[float]:
    raw = port.read(4096)
    return [int.from_bytes(raw[i:i + 2]) / 100 for i in range(0, len(raw), 2)]
`),
  "scanner-core/README.md": "# scanner-core\n\nReads height profiles from the line scanner.\n",
  "scanner-view/package.json": '{ "name": "scanner-view", "version": "0.4.0" }\n',
  "scanner-view/src/ProfileChart.vue": T(`
<template>
  <canvas ref="chart" width="640" height="240" />
</template>
`),
};
export const WELD_TIMER = {
  "weld-timer/index.html": T(`
<!doctype html>
<meta charset="utf-8">
<title>Arc-on time</title>
<link rel="stylesheet" href="timer.css">
<h1>Arc-on time per shift</h1>
<div id="legend"></div>
<div id="chart"></div>
<script src="timer.js"></script>
`),
  "weld-timer/timer.js": T(`
// Arc-on hours per shift, Monday to Friday. Change the numbers here
const hours = { early: [5.1, 4.8, 5.4, 5.0, 5.1], late: [4.2, 4.5, 4.1, 4.4, 4.2] };
const days = ["Mon", "Tue", "Wed", "Thu", "Fri"];
const highest = Math.ceil(Math.max(...Object.values(hours).flat()) / 2) * 2;

const make = (tag, name, text = "") => Object.assign(document.createElement(tag), { className: name, textContent: text });

// one day: a bar for every shift, and the name of the day
function column(day, i) {
  const box = make("div", "day");
  for (const [shift, list] of Object.entries(hours)) {
    const bar = make("i", shift);
    bar.style.height = \`\${(list[i] / highest) * 100}%\`;
    bar.title = \`\${day}, \${shift} shift: \${list[i]} hours\`;
    box.append(bar);
  }
  box.append(make("small", "", day));
  return box;
}

// the hours of a whole week, with the colour of the shift
const week = ([shift, list]) => make("span", shift, \`\${shift[0].toUpperCase() + shift.slice(1)} shift \${list.reduce((a, b) => a + b, 0).toFixed(1)} h\`);

document.querySelector("#legend").append(...Object.entries(hours).map(week));
document.querySelector("#chart").append(...days.map(column));
`),
  "weld-timer/timer.css": T(`
body {
  margin: 28px 32px;
  font: 14px/20px "IBM Plex Sans", system-ui, sans-serif;
  color: #1f2528;
}
h1 {
  font-size: 20px;
}
#legend span {
  margin-right: 20px;
}
#legend span::before {
  content: "";
  display: inline-block;
  width: 10px;
  height: 10px;
  margin-right: 8px;
  background: var(--shift);
}
#chart {
  display: flex;
  height: 280px;
  margin: 32px 0 40px;
}
.day {
  flex: 1;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  gap: 2px;
  position: relative;
}
.day i {
  width: 24px;
  border-radius: 4px 4px 0 0;
  background: var(--shift);
}
.day small {
  position: absolute;
  top: 100%;
  padding-top: 8px;
}
.early {
  --shift: #1f74b8;
}
.late {
  --shift: #c8701d;
}
`),
};

// ---------- other files Kural changes in a prepared story
export const CELL_NOW = T(`
// The only place that talks to the weld module.
let last = Promise.resolve(); // the setting that is on its way

export const cell = {
  async set(key, value) {
    last = fetch("http://weld-module:9000/settings", {
      method: "PUT",
      body: JSON.stringify({ [key]: value }),
    });
    const res = await last;
    return res.json();
  },

  async start() {
    await last;
    await fetch("http://weld-module:9000/start", { method: "POST" });
  },

  async stop() {
    await fetch("http://weld-module:9000/stop", { method: "POST" });
  },
};
`);
export const PROFILE_ETH = {
  "scanner-core/scanner/port.py": T(`
import socket


class Port:
    def __init__(self, host: str) -> None:
        self.sock = socket.create_connection((host, 5020), timeout=0.2)
        self.sock.setsockopt(socket.IPPROTO_TCP, socket.TCP_NODELAY, 1)

    def read(self, n: int) -> bytes:
        """Waits until all n bytes are there, in one go."""
        return self.sock.recv(n, socket.MSG_WAITALL)
`),
  "scanner-core/scanner/profile.py": T(`
from array import array

from .port import Port


def read_profile(port: Port) -> list[float]:
    points = array("H", port.read(4096))
    points.byteswap()
    return [p / 100 for p in points]
`),
};
export const PROFILE_USB = {
  "scanner-core/scanner/port.py": T(`
import serial


class Port:
    def __init__(self, device: str) -> None:
        self.usb = serial.Serial(device, 12_000_000, timeout=0.2)
        self.usb.set_buffer_size(rx_size=16_384)

    def read(self, n: int) -> bytes:
        return self.usb.read(n)
`),
  "scanner-core/scanner/profile.py": PROFILE_ETH["scanner-core/scanner/profile.py"],
};
