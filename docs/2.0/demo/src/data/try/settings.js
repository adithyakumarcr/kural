// Things to try in the settings and on the page of a project. show() puts him in front of it, the click is his. Owner: settings
import { S } from "../../core/store.js";
import * as A from "../../core/actions.js";
const inWeld = (page) => { if (S.stage !== "app" || S.first) A.restart("app", "app"); if (S.projectId !== "weld-cell") A.openProject("weld-cell"); if (page) A.go(page); };
const G = "Make it yours";
export default [
  { g: G, id: "colour", t: "Choose your colour", s: "Ten colours, or the plus: #E2001A for example", show: () => { inWeld(); A.settingsPage("Look"); } },
  { g: G, id: "font", t: "Choose your fonts and the text size", s: "The app changes while you click", show: async () => { inWeld(); A.settingsPage("Look"); await A.sleep(300); S.menu = "font-ui"; } },
  { g: G, id: "mode", t: "Light and dark", s: "Or like your computer", show: async () => { inWeld(); A.settingsPage("Look"); await A.sleep(700); A.setLook({ mode: A.mode() === "dark" ? "light" : "dark" }); } },
  { g: G, id: "rule", t: "Let Kural write a rule file", s: "It reads the repo first", show: async () => { inWeld(); A.openProject("weld-timer", "project"); await A.sleep(700); const p = await A.writeRule("weld-timer", "CLAUDE.md", "weld-timer"); if (p) A.showRule(p, "weld-timer"); A.tick("rule"); } },
  { g: G, id: "memory", t: "Let Kural remember something", s: "One line in the chat says so, with Undo", show: async () => { inWeld("chat"); A.openChat("gas", "chat"); await A.sleep(500); A.remember("cell 3 is only for training", "weld-cell", S.chats.find((c) => c.id === "gas")); } },
  { g: G, id: "device", t: "Add a device", s: "192.168.0.20 answers, 192.168.0.99 is switched off", show: () => { inWeld(); A.settingsPage("Connections"); S.dialog = { name: "device" }; A.tick("device"); } },
  { g: G, id: "editor", t: "Change a setting of the editor", s: "The minimap, or the size of the code", show: () => { inWeld(); A.editorSettings(); A.tick("editor"); } },
];
