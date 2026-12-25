// Things to try: several agents, the Board, the robot. Owner: agents
import { S } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { add } from "../busy.js";
const inWeld = (page = "chat") => { if (S.stage !== "app" || S.first) A.restart("app", "app"); if (S.projectId !== "weld-cell") A.openProject("weld-cell"); A.setFault(null); S.dialog = null; if (page) A.go(page); };
const plan = (text) => { inWeld(); return A.playSplit("", { text, go: false }); }, until = async (f, n = 200) => { while (n-- && !f()) await A.sleep(300); }, M = "Many agents", W = "When something goes wrong";
const robot = () => { inWeld(); const c = A.newChat(); A.go("chat"); A.name(c, "Restart cell-robot"); A.mine(c, "Restart the program on the robot"); return A.prepareRobot(c); };
// two more projects work while he is in the first one: the tabs on top show it, and every end is a notification
async function projects() {
  inWeld(); S.pins = ["weld-cell", "line-scanner", "weld-timer"]; const change = (path, a, b) => A.edit((F) => (F[path]?.text.includes(a) ? { [path]: F[path].text.replace(a, b) } : {})), JS = "weld-timer/timer.js", PY = "scanner-core/scanner/profile.py", DEF = "def read_profile(port: Port) -> list[float]:\n";
  const t = add("weld-timer", "Friday was longer", "The early shift on Friday was 5.6 hours, not 5.1."), s = add("line-scanner", "Write down the unit", "Say in the code which unit the profile has.");
  A.work(t, [A.look("Read `timer.js`", "Reading the hours", null, 5000), change(JS, "early: [5.1, 4.8, 5.4, 5.0, 5.1]", "early: [5.1, 4.8, 5.4, 5.0, 5.6]"), A.say("Friday is 5.6 hours now for the early shift. Its bar is higher.")]);
  A.work(s, [A.look("Read 2 files in scanner-core", "Reading how a profile comes in", null, 8000), change(PY, DEF, DEF + '    """One height profile, in millimetres."""\n'), A.say("`read_profile` says in its first line that the heights are in millimetres.")]);
}
export default [
  { g: M, id: "tabs", t: "Three projects at the same time", s: "Look at the tabs on top, and wait for the messages", show: projects },
  { g: M, id: "split", t: "Share a big job between agents", s: "Change the plan by writing, then press Start", show: () => plan("Translate the log in page, the error messages and the state names to German") },
  { g: M, id: "split-units", t: "Another big job", s: "A unit beside every value, in three repos", show: () => plan("Add a unit beside every value on the panel, in the API and in the docs") },
  { g: M, id: "split-tests", t: "Tests for everything that has none", s: "Four agents write new files", show: () => plan("Write tests for everything that has none") },
  { g: M, id: "split-idea", t: "Build an idea from last week", s: "“Crater fill”: the new sliders are in the preview", show: async () => { inWeld(); A.openChat("crater", "chat"); await A.sleep(700); A.split(S.chats.find((c) => c.id === "crater"), "Build it"); } },
  { g: M, id: "split-small", t: "Split a job that is too small", s: "Kural does it alone", show: () => plan("Add a save button") },
  { g: M, id: "agent", t: "Talk to one agent", s: "Click its line, then write: Schweißstrom, not Stromstärke", show: async () => { inWeld(); const c = await A.playSplit("", { fast: 1 }); for (const p of c.split?.parts || []) p.sure = true; await A.sleep(1500); const p = c.split?.parts[0]; if (p) A.openChat(p.chat, "chat"); } },
  { g: M, id: "board", t: "A full Board", s: "Three projects, about twenty chats", show: () => { inWeld(null); return A.fullBoard(); } },
  { g: M, id: "robot", t: "Send a command to a robot", s: "Click the button, then hold Enter", show: robot },
  { g: W, id: "split-fail", t: "The tests of one agent fail", s: "Try again, or leave its part out", show: () => { inWeld(); return A.playSplit("fail"); } },
  { g: W, id: "split-dead", t: "An agent gives no sign of life", s: "The others go on", show: () => { inWeld(); return A.playSplit("dead"); } },
  { g: W, id: "clash", t: "A conflict between two agents", s: "You choose, then all tests run", show: async () => { inWeld(); const c = await A.playSplit("clash", { fast: 5 }); if (!c.split) return; await until(() => c.split.state === "done"); if (S.chatId === c.id) A.review(c.id); } },
  { g: W, id: "split-limit", t: "The limit is reached during a split", s: "The agents wait and go on by themselves", show: () => { inWeld(); return A.playSplit("limit"); } },
  { g: W, id: "robot-silent", t: "The robot does not answer", s: "Hold Enter, then wait 10 seconds", show: () => { const it = robot(); S.mute = it.device; } },
];
