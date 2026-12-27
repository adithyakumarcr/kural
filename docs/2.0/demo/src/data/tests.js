// The tests of the sample project, so that the numbers are true: 38 + test_preflow.py in weld-module, 18 in cell-api, 13 in cell-panel. files.js puts them into the project. Owner: code-side
// core/pyrun.js really runs the Python ones: after a change here "pytest -q" must still say 39 at the start and 41 after the gas pre-flow
const T = (s) => s.replace(/^\n/, "");
export const SAMPLE_TESTS = {
  "weld-module/weld/ramp.py": T(`
"""A straight ramp. The current goes up with it after the ignition."""

from dataclasses import dataclass


@dataclass(frozen=True)
class Ramp:
    start: float
    end: float
    duration_ms: int

    def value(self, elapsed_ms: int) -> float:
        if elapsed_ms >= self.duration_ms:
            return self.end
        if elapsed_ms <= 0:
            return self.start
        return self.start + (self.end - self.start) * elapsed_ms / self.duration_ms

    def done(self, elapsed_ms: int) -> bool:
        return elapsed_ms >= self.duration_ms
`),
  "weld-module/weld/faults.py": T(`
"""What the cell reports when something is wrong."""

from enum import Enum


class Fault(Enum):
    NO_GAS = 1
    NO_ARC = 2
    WIRE_STUCK = 3
    WATER_WARM = 4
    DOOR_OPEN = 5


TEXT = {
    Fault.NO_GAS: "No gas flow",
    Fault.NO_ARC: "The arc did not start",
    Fault.WIRE_STUCK: "The wire is stuck",
    Fault.WATER_WARM: "The cooling water is too warm",
    Fault.DOOR_OPEN: "The door of the cell is open",
}

# These stop the arc at once. With the others the seam is finished first.
STOP_AT_ONCE = [Fault.NO_GAS, Fault.WIRE_STUCK, Fault.DOOR_OPEN]


def read(word: int) -> list[Fault]:
    """The faults in a status word: bit 0 is fault 1, bit 1 is fault 2."""
    return [fault for fault in Fault if word & (1 << (fault.value - 1))]


def must_stop(word: int) -> bool:
    return any(fault in STOP_AT_ONCE for fault in read(word))
`),
  "weld-module/tests/test_ramp.py": T(`
import pytest

from weld.ramp import Ramp


@pytest.mark.parametrize(
    "elapsed_ms, value",
    [(-10, 40), (0, 40), (250, 80), (500, 120), (750, 160), (1000, 200), (5000, 200)],
)
def test_goes_up_in_a_straight_line(elapsed_ms, value):
    assert Ramp(40, 200, 1000).value(elapsed_ms) == value


@pytest.mark.parametrize("elapsed_ms, value", [(0, 200), (400, 120), (800, 40), (900, 40)])
def test_goes_down(elapsed_ms, value):
    assert Ramp(200, 40, 800).value(elapsed_ms) == value


def test_without_time_it_is_at_the_end():
    assert Ramp(40, 200, 0).value(0) == 200


@pytest.mark.parametrize("elapsed_ms, done", [(0, False), (999, False), (1000, True)])
def test_says_when_it_is_done(elapsed_ms, done):
    assert Ramp(40, 200, 1000).done(elapsed_ms) is done
`),
  "weld-module/tests/test_faults.py": T(`
import pytest

from weld.faults import TEXT, Fault, must_stop, read


@pytest.mark.parametrize("fault", list(Fault))
def test_every_fault_has_a_text(fault):
    assert TEXT[fault]


@pytest.mark.parametrize(
    "word, faults",
    [
        (0, []),
        (1, [Fault.NO_GAS]),
        (2, [Fault.NO_ARC]),
        (16, [Fault.DOOR_OPEN]),
        (5, [Fault.NO_GAS, Fault.WIRE_STUCK]),
        (31, list(Fault)),
    ],
)
def test_reads_the_status_word(word, faults):
    assert read(word) == faults


@pytest.mark.parametrize(
    "word, stop",
    [(0, False), (1, True), (2, False), (4, True), (8, False), (16, True)],
)
def test_knows_what_stops_the_arc(word, stop):
    assert must_stop(word) is stop
`),
  "weld-module/tests/test_states.py": T(`
import pytest

from weld.states import Phase, State


@pytest.mark.parametrize(
    "phase, name",
    [
        (Phase.IDLE, "idle"),
        (Phase.PREFLOW, "preflow"),
        (Phase.IGNITION, "ignition"),
        (Phase.WELDING, "welding"),
        (Phase.CRATER, "crater"),
    ],
)
def test_the_api_knows_these_names(phase, name):
    assert phase.value == name


def test_a_state_starts_idle():
    assert State().phase is Phase.IDLE
`),
  "cell-api/test/settings.test.js": T(`
import test, { after, before, beforeEach } from "node:test";
import assert from "node:assert";
import express from "express";
import { cell } from "../src/cell.js";
import { limits } from "../src/limits.js";
import { cycle } from "../src/routes/cycle.js";
import { settings } from "../src/routes/settings.js";

// a pretended cell that only remembers what it was told
let said = [], server, url;
cell.set = async (key, value) => said.push([key, value]);
cell.start = async () => said.push(["start"]);
cell.stop = async () => said.push(["stop"]);

before(async () => {
  const app = express().use(express.json(), settings, cycle);
  await new Promise((done) => (server = app.listen(0, done)));
  url = \`http://localhost:\${server.address().port}\`;
});
after(() => server.close());
beforeEach(() => (said = []));

const send = (method, path, body) =>
  fetch(url + path, { method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body) });
const wire = (wireSpeed) => send("PUT", "/settings/wire-speed", { wireSpeed });

test("every setting has a lowest and a highest value", () => {
  for (const { min, max } of Object.values(limits)) assert.ok(min < max);
});
test("the current goes up to 350 A", () => assert.equal(limits.current.max, 350));

test("takes a wire speed", async () => assert.equal((await wire(7.2)).status, 200));
test("answers with the new wire speed", async () => assert.deepEqual(await (await wire(7.2)).json(), { wireSpeed: 7.2 }));
test("takes the lowest wire speed", async () => assert.equal((await wire(limits.wireSpeed.min)).status, 200));
test("takes the highest wire speed", async () => assert.equal((await wire(limits.wireSpeed.max)).status, 200));
test("takes a number that comes as text", async () => assert.deepEqual(await (await wire("7.2")).json(), { wireSpeed: 7.2 }));
test("refuses a wire speed that is too low", async () => assert.equal((await wire(limits.wireSpeed.min - 0.1)).status, 422));
test("refuses a wire speed that is too high", async () => assert.equal((await wire(limits.wireSpeed.max + 0.1)).status, 422));
test("says what is allowed", async () => assert.match((await (await wire(99)).json()).error, /wireSpeed must be/));
test("tells the cell the new wire speed", async () => {
  await wire(7.2);
  assert.deepEqual(said, [["wire_speed", 7.2]]);
});
test("tells the cell nothing when it refuses", async () => {
  await wire(99);
  assert.deepEqual(said, []);
});
test("does not know other settings", async () => assert.equal((await send("PUT", "/settings/colour", {})).status, 404));

test("start starts the cell", async () => {
  await send("POST", "/start");
  assert.deepEqual(said, [["start"]]);
});
test("start says that it welds", async () => assert.deepEqual(await (await send("POST", "/start")).json(), { welding: true }));
test("stop stops the cell", async () => {
  await send("POST", "/stop");
  assert.deepEqual(said, [["stop"]]);
});
test("stop says that it no longer welds", async () => assert.deepEqual(await (await send("POST", "/stop")).json(), { welding: false }));
test("opening /start in the browser starts nothing", async () => {
  await send("GET", "/start");
  assert.deepEqual(said, []);
});
`),
  "cell-panel/test/WeldSettings.test.js": T(`
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import WeldSettings from "../src/WeldSettings.vue";
import de from "../src/i18n/de.json";
import en from "../src/i18n/en.json";

const page = () => mount(WeldSettings, { global: { mocks: { $t: (key) => en[key] } } });
const field = (text) => page().findAll(".field").find((one) => one.text().startsWith(text));

test("shows the current in ampere", () => expect(field("Current").text()).toMatch(/ A$/));
test("shows the wire speed in metres per minute", () => expect(field("Wire speed").text()).toMatch(/ m\\/min$/));
test("the current goes from 40 to 350", () => {
  expect(field("Current").find("input").attributes()).toMatchObject({ min: "40", max: "350" });
});
test("the wire speed goes from 2 to 18", () => {
  expect(field("Wire speed").find("input").attributes()).toMatchObject({ min: "2", max: "18" });
});
test("the wire speed moves in steps of 0.1", () => {
  expect(field("Wire speed").find("input").attributes("step")).toBe("0.1");
});
test("the number follows the slider", async () => {
  const current = field("Current");
  await current.find("input").setValue(200);
  expect(current.find("b").text()).toBe("200 A");
});
test("every text is there in English and in German", () => {
  expect(Object.keys(de)).toEqual(Object.keys(en));
});
`),
  "cell-panel/test/LoginForm.test.js": T(`
import { mount } from "@vue/test-utils";
import { expect, test } from "vitest";
import LoginForm from "../src/LoginForm.vue";

test("asks for a name and a PIN", () => {
  expect(mount(LoginForm).findAll("label").map((one) => one.text())).toEqual(["Name", "PIN"]);
});
test("nobody can read the PIN", () => {
  expect(mount(LoginForm).findAll("input")[1].attributes("type")).toBe("password");
});
test("the tablet shows digits for the PIN", () => {
  expect(mount(LoginForm).findAll("input")[1].attributes("inputmode")).toBe("numeric");
});
test("sends the name and the PIN", async () => {
  const form = mount(LoginForm), [name, pin] = form.findAll("input");
  await name.setValue("Mira");
  await pin.setValue("4711");
  await form.trigger("submit");
  expect(form.emitted("login")).toEqual([["Mira", "4711"]]);
});
test("sends nothing before the button", async () => {
  const form = mount(LoginForm);
  await form.find("input").setValue("Mira");
  expect(form.emitted("login")).toBeUndefined();
});
test("the button says Log in", () => {
  expect(mount(LoginForm).find("button").text()).toBe("Log in");
});
`),
};
