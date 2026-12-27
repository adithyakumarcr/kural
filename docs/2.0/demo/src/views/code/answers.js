// Ctrl K, Alt Enter: answers about the lines. Written by hand for the sample files; for all other code only what can be read from the text. Never a made-up answer. Owner: code-edit
import { files, base } from "../../core/store.js";
import { shape } from "./tasks.js";
import { references } from "./names.js";
const has = (p, re) => re.test(files.value[p]?.text || ""), PRE = "weld-module/weld/preflow.py";
// [line, what it is, more: [question, answer, the change it offers]]
const KNOW = {
  "preflow.py": () => [
    [/def __post_init__/, "Runs by itself when the settings are made. A time outside 0 to 5000 ms raises `ValueError`, so a wrong value never reaches the cell."],
    [/class PreflowSettings/, "The times of the gas step. `frozen=True` means nobody can change them after they are made. 500 is in milliseconds." + (has(PRE, /__post_init__/) ? "" : " Any number is taken, also a negative one."), has(PRE, /__post_init__/) ? "" : "add a check for negative values"],
    [/gas_preflow_ms/, "How long the gas flows before the arc starts, in milliseconds. 500 is half a second."],
    [/def update/, has(PRE, /elapsed/) ? "Runs in every cycle of the controller. It counts how long the gas has flowed, and only then goes on to ignition." : "Runs in every cycle of the controller. It goes to ignition at once: `gas_preflow_ms` is read nowhere, so the gas gets no time to flow.", has(PRE, /elapsed/) ? "" : "wait for the gas time"],
    [/def enter/, "Runs once, when the step begins. It remembers the time and opens the gas valve."], [/def __init__/, "Keeps the wires to the cell (`signals`) and the times (`settings`)."], [/class Preflow\(/, "The gas step of the weld cycle. `enter` opens the valve, `update` says when the arc may start."], [/started_ms/, "The time when the step began. `update` can count from here."], [/gas_valve/, "Opens the gas valve through the bus."], [/import/, "Brings in the names that this file uses from `states.py` and `signals.py`."],
  ],
  "cycle.py": () => [[/def tick/, "One step of the controller. In the gas step it asks `preflow.update`, and switches the arc on when that says ignition."], [/def start/, "Sets the phase to gas and opens the valve with `preflow.enter`."], [/def stop/, "Arc off first, then the gas valve, then idle. The gas stops at the same moment as the arc."], [/def __init__/, "Makes the gas step with the same signals, and starts idle."], [/class WeldCycle/, "Runs one seam from gas to crater fill. `start` begins, `tick` goes one step on, `stop` ends it."]],
  "signals.py": () => [[/def gas_valve/, "Writes `gas_valve` to the bus. True opens the valve."], [/def arc/, "Writes `arc` to the bus. Nothing here checks if gas is flowing."], [/def wire_speed/, "Writes the speed of the wire feeder, in metres per minute. The limits, 2 to 18, are in cell-api.", "add a check for negative values"], [/class Signals/, "The wires to the cell: gas valve, arc and wire feeder. The tests give it a pretended bus."]],
  "states.py": () => [[/class Phase/, "The names of all steps of a weld cycle, in their order."], [/class State/, "What every step has: its name and the time when it started."]],
  "limits.js": () => [[/wireSpeed/, "The smallest and the largest wire speed, in metres per minute."], [/current/, "The smallest and the largest current, in ampere."], [/gasPreflow/, "The gas time, 0 to 5000 ms in steps of 100."], [/limits/, "The smallest and the largest value for each setting. `routes/settings.js` refuses everything outside."]],
  "settings.js": () => [[/wire-speed|speed/, "Takes a new wire speed from the panel. Outside 2 to 18 it answers 422 and the cell gets nothing. A text that is no number becomes `NaN`, and `NaN` passes this check.", "add a check for negative values"], [/gas-preflow|gasPreflow/, "Takes a new gas time in milliseconds, 0 to 5000. Outside it answers 422."], [/Router|import/, "Makes the routes for the settings of the cell."]],
  "cell.js": () => [[/set\(|fetch|cell/, "Sends one value to the weld module. It does not look at the answer: when the module says no, nobody notices.", "handle the error"]],
  "server.js": () => [[/./, "Starts the API on port 8080 and adds the routes for the settings."]],
  "WeldSettings.vue": () => [[/SettingSlider label/, "One slider for the operator, with its unit, limits and start value."], [/--/, "The colours and sizes of the panel."], [/./, "The page that the operator sees, one slider for each value."]],
  "SettingSlider.vue": () => [[/./, "One slider: a name, a value and a unit."]],
  "conftest.py": () => [[/class FakeBus|def write|log/, "A pretended bus. It writes down what a real cell would get, so the tests can look at it."], [/fixture|def signals/, "Gives every test its own signals with a pretended cell."]],
  "test_preflow.py": () => [[/opens_the_gas/, "Starts the gas step and looks if the valve was opened."], [/waits_for_gas/, "After 799 ms it still waits, after 800 ms it goes on."], [/rejects/, "A gas time of 60 seconds must raise `ValueError`."]],
  "port.py": () => [[/./, "Opens a connection to the scanner on port 5020 and reads bytes from it."]], "profile.py": () => [[/./, "Reads 4096 bytes and makes one height from every two of them. The heights are in millimetres."]],
};
const list = (a) => (a.length < 2 ? a.join("") : a.slice(0, -1).join(", ") + " and " + a.at(-1)), many = (n, w) => `${n} ${w}${n === 1 ? "" : "s"}`;
/** words may be empty (= what does this do). Gives {t, do?}: do = words for apply() */
export function answer(words, { path, text, from, to }) {
  const t = words.trim().toLowerCase(), rows = text.split(/\r?\n/), L = rows.slice(from - 1, to), s = shape(path, text, from, to), know = KNOW[base(path)]?.();
  if (s && (/\b(where|who|used|uses)\b/.test(t) || (!s.cls && /\bcalls?\b|\bcallers?\b/.test(t)))) {
    const col = rows[s.i - 1].indexOf(s.n) + 2, r = references(path, s.i, col).filter((x) => !(x.path === path && x.line === s.i)); if (!r.length) return { t: `\`${s.n}\` is used nowhere else in this repo.` };
    const by = new Map(); for (const x of r) by.set(x.path, [...(by.get(x.path) || []), x.line]); return { t: `\`${s.n}\` is used in ${list([...by].slice(0, 4).map(([p, l]) => `${base(p)} ${l.length > 1 ? "lines" : "line"} ${list([...new Set(l)].slice(0, 5).map(String))}`))}.` };
  }
  if (/negative|below zero|minus|too (big|high|long|large)|wrong value|invalid/.test(t) && s) { const g = rows.slice(s.i - 1, s.i + 24).findIndex((x) => /\b(if|assert)\b.*(<|>)/.test(x)); if (g < 0 && /\.py$|\.js$/.test(path)) return { t: "Nothing stops it here. The value is taken as it is.", do: "add a check for negative values" }; if (g >= 0) return { t: `Line ${s.i + g} checks it.` }; }
  const plain = !t || /^(what|how|explain|tell|describe|why|is|does)\b/.test(t) && /\b(this|these|mean|here|line|lines|function|class|code)\b/.test(t);
  if (plain && know) { const at = L.map((x) => x.trim() && know.find(([re]) => re.test(x))).find(Boolean) || (s && know.find(([re]) => re.test(rows[s.i - 1]))); if (at) return { t: at[1], do: at[2] || "" }; }
  if (plain && s) { const a = s.args.split(/,(?![^[]*\])/).map((x) => x.split(/[:=]/)[0].trim()).filter((x) => x && !/^(self|cls)$/.test(x)), r = references(path, s.i, rows[s.i - 1].indexOf(s.n) + 2).length - 1; return { t: `${s.in ? `Part of \`${s.n}\`` : s.cls ? `The class \`${s.n}\`` : `The function \`${s.n}\``}, line ${s.i}.${s.cls || s.in ? "" : a.length ? ` It takes ${list(a.map((x) => "`" + x + "`"))}${s.ret && s.ret !== "None" ? ` and gives back \`${s.ret}\`` : ""}.` : ""}${r > 0 ? ` It is used in ${many(r, "place")}.` : ""}` }; }
  return { t: "This demo has no AI behind it, so there is no answer here.", none: true };
}
