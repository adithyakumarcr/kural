// Things to try: the chat box, the Ctrl P box and voice. Owner: composer
import { S, chat, mod, alt } from "../../core/store.js"; import * as A from "../../core/actions.js";
const inWeld = (page) => { if (S.stage !== "app" || S.first) A.restart("app", "app"); if (S.projectId !== "weld-cell") A.openProject("weld-cell"); if (page) A.go(page); };
const C = "Chat", K = "Code", W = "When something goes wrong", Y = "Make it yours", PRE = "weld-module/weld/preflow.py";
// writes into the box letter by letter, as he would, and stops before Enter
async function write(t) { const d = chat.value.draft; if (d.text.trim()) d.text += " "; S.line.focus = Math.random(); await A.sleep(350); for (const x of t) { d.text += x; await A.sleep(45); } S.line.focus = Math.random(); }
const LOG = Array.from({ length: 400 }, (_, i) => `17:20:${String(Math.floor(i / 8)).padStart(2, "0")}.${String((i % 8) * 125).padStart(3, "0")}  arc  I=${(180 + ((i * 37) % 23)).toFixed(1)} A  U=${(24 + ((i * 13) % 9) / 10).toFixed(1)} V${i === 311 ? "  ARC LOST" : ""}`).join("\n");
export default [
  { g: C, id: "at", t: "Add a file with @", s: "Files, folders, chats, projects and devices in one list", show: async () => { inWeld("chat"); await write("Look at @pre"); document.querySelector(".bx textarea")?.dispatchEvent(new KeyboardEvent("keyup", { key: "e" })); } },
  { g: C, id: "log", t: "Paste a long log", s: "It becomes one small chip. Click it to read it", show: async () => { inWeld("chat"); A.addPasted(LOG); await write("Why does the arc go out?"); } },
  { g: C, id: "draft", t: "Leave a sentence half written", s: "It waits in its chat, the list says Draft", show: async () => { inWeld("chat"); A.openChat("gas", "chat"); if (!chat.value.draft.text) await write("Make the labels a bit "); await A.sleep(700); const o = S.chats.find((c) => c.project === S.projectId && c.id !== "gas" && c.items.length); if (o) A.openChat(o.id, "chat"); } },
  { g: K, id: "find", t: "Find anything", get s() { return `${mod.value === "⌘" ? "⌘P" : "Ctrl P"}: files, text, chats, settings, commands`; }, show: () => { inWeld(); A.quick("gas valve"); } },
  { g: K, id: "goto", t: "Jump to a line or a name", s: "Write :15, limits.js:3 or @enter", show: () => { inWeld(); A.openFile(PRE); A.quick(""); } },
  { g: K, id: "lines", t: "Ask about some lines", s: "Mark them, they go along by themselves", show: async () => { inWeld(); const L = S.files["weld-cell"][PRE].text.split("\n"), n = Math.max(1, L.findIndex((l) => /def enter/.test(l)) + 1); let e = n; while (e < L.length && /^\s{8}\S/.test(L[e])) e++; A.openFile(PRE, n, e); await A.sleep(700); A.addLines(PRE, n, e); await write("What does this do?"); } },
  { g: Y, id: "voice", t: "Turn on voice", get s() { return `Then hold ${alt.value} K and talk. The demo gives you sentences to click`; }, show: async () => { inWeld("chat"); if (!S.voice.on) await A.turnOnVoice(); await A.sleep(900); A.listen(); } },
  { g: W, id: "secret", t: "Add a file with a password", s: "Kural asks before it goes along", show: () => { inWeld("chat"); A.addFiles([new File(["DB_PASSWORD=..."], ".env", { type: "text/plain" })]); } },
  { g: W, id: "nomic", t: "Kural may not use the microphone", s: "One line, one button", show: () => { inWeld("chat"); S.voice.have = true; A.voice(true); S.voice.denied = true; A.listen(); } },
];
