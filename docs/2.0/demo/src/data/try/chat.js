// Things to try in a chat. The words come into the box in front of him, as if he typed them. Owner: chat
import { S, chat, files } from "../../core/store.js"; import * as A from "../../core/actions.js";
const C = "Chat", W = "When something goes wrong", VUE = "cell-panel/src/WeldSettings.vue", PRE = "weld-module/weld/preflow.py";
const inWeld = () => { if (S.stage !== "app" || S.first) A.restart("app", "app"); if (S.projectId !== "weld-cell") A.openProject("weld-cell"); A.setFault(null); S.dialog = null; S.menu = null; };
/** a new chat (or this one), the words appear, then they go out */
async function say(text, { mode, stay } = {}) {
  inWeld(); if (!stay) A.newChat(); A.go("chat"); const c = chat.value; if (mode) c.mode = mode; if (c.status === "run") return A.send(c, text);
  c.draft.text = ""; for (const w of text.split(/(?<= )/)) { if (S.chatId !== c.id) return; c.draft.text += w; await A.sleep(70); } await A.sleep(450); if (S.chatId !== c.id || c.draft.text !== text) return; c.draft.text = ""; return A.send(c, text);
}
const until = async (f, n = 100) => { while (n-- && !f()) await A.sleep(200); return f(); }, GAS = "Let the operator set a gas pre-flow time, 0 to 5 seconds";
export default [
  { g: C, id: "build", t: "Let Kural build something", s: "Three repos, one question at the end", show: () => say(GAS) },
  { g: C, id: "vibe", t: "Change the look of the panel", s: "Make the handles bigger, for gloves", show: () => say("Make the handles bigger, for gloves") },
  { g: C, id: "steer", t: "Write while it works", s: "Kural reads it at its next step", show: async () => { const p = say(GAS); await until(() => chat.value.items.some((i) => i.k === "files" && i.f.length > 1) || chat.value.status === "ask"); if (chat.value.status === "run") A.send(chat.value, "also in German"); A.tick("steer"); return p; } },
  { g: C, id: "plan", t: "Only a plan first", s: "Then press Build it, or write what should be different", show: () => say(GAS, { mode: "plan" }) },
  { g: C, id: "long", t: "Read a long answer", s: "Explain the weld cycle", show: () => say("Explain the weld cycle") },
  { g: C, id: "where", t: "Ask where something is", s: "The answer opens the file at the line", show: () => { A.tick("where"); return say("Where does the gas valve open?"); } },
  { g: C, id: "choose", t: "Answer three questions", s: "Click, or write your own words in the box", show: () => { A.tick("choose"); return say("Record every weld"); } },
  { g: C, id: "goback", t: "Go back to an earlier message", s: "Point at your message: Edit, Go back to here, Fork", show: async () => { await say("Make the panel dark"); await until(() => chat.value.status !== "run"); await say("Make the text on the panel bigger", { stay: true }); await until(() => chat.value.status !== "run"); } },
  { g: C, id: "undo", t: "Undo an answer after you changed the file", s: "A line of yours is in the file now. Press Undo", show: async () => { await say("Make the handles bigger, for gloves"); await until(() => chat.value.status !== "run"); A.setText(VUE, files.value[VUE].text.replace("<main", "<!-- my own note -->\n  <main")); } },
  { g: C, id: "context", t: "A repo that is context only", s: "Kural asks and changes nothing", show: async () => { inWeld(); A.tick("context"); const r = S.projects.find((p) => p.id === "weld-cell").repos.find((x) => x.id === "cell-panel"), was = r.access; r.access = "context"; await say("Make the handles smaller"); await until(() => chat.value.status !== "run"); r.access = was; } },
  { g: C, id: "organise", t: "Put a chat in a folder", s: "The menu of a chat: Rename, Pin, Move to folder", show: () => { inWeld(); A.go("chat"); if (S.narrow) S.list = true; setTimeout(() => (S.menu = S.narrow ? "row" + S.chatId : "chat"), 60); } },
  { g: W, id: "fails", t: "A test fails", s: "One reason, one button", show: async () => { inWeld(); A.newChat(); A.go("chat"); const f = files.value[PRE]; A.setText(PRE, f.text.replace(/ *self\.signals\.gas_valve\(open=True\)\n/, "")); return say("Run the tests", { stay: true }); } },
  { g: W, id: "stop", t: "Stop it in the middle", s: "Continue later, or discard", show: async () => { say(GAS); const c = chat.value; await until(() => c.items.some((i) => i.k === "files" && i.f.length > 2)); A.stopJob(c); } },
];
