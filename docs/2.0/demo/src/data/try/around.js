// Things to try around the work: the first start, the update, folders and repos, and what happens when something goes wrong. Owner: around
import { S, chat } from "../../core/store.js";
import * as A from "../../core/actions.js";
const inWeld = (page) => { if (S.stage !== "app" || S.first) A.restart("app", "app"); if (S.projectId !== "weld-cell") A.openProject("weld-cell"); if (page) A.go(page); A.setFault(null); };
const G = { a: "Start", w: "When something goes wrong" };
export default [
  { g: G.a, id: "first", t: "The first start", s: "No project, and Claude Code is missing", show: async () => { A.restart("app", "first"); await A.sleep(300); A.setFault("claude"); } },
  { g: G.a, id: "update", t: "Update Kural 1.3 to 2.0", s: "Your last chat opens again", show: () => A.restart("old", "old") },
  { g: G.a, id: "own", t: "Open a folder from your computer", s: "It stays in this page, nothing is sent", show: () => { inWeld(); S.dialog = { name: "project", step: "folder" }; } },
  { g: G.a, id: "clone", t: "Clone a repo", s: "Take cell-docs: the server refuses the key first", show: () => { inWeld(); S.dialog = { name: "project", step: "clone" }; } },
  { g: G.w, id: "limit", t: "The 5 hours are used up", s: "Kural waits, or ChatGPT continues", show: () => { inWeld("chat"); A.setFault("limit"); } },
  { g: G.w, id: "offline", t: "The internet is gone", s: "Your message waits and goes out by itself", show: async () => { inWeld("chat"); A.openChat("gas", "chat"); A.setFault("offline"); await A.sleep(1200); await A.send(chat.value, "Make the handles bigger, for gloves"); await A.sleep(4500); if (S.fault === "offline") A.setFault(null); } },
  { g: G.w, id: "agentstop", t: "An agent stops by itself", s: "Its files are kept, press Continue", show: () => { inWeld("chat"); A.setFault("agent"); } },
  { g: G.w, id: "signfail", t: "A sign-in that doesn’t work", s: "Press Sign in, then Try again", show: () => { inWeld("chat"); S.signFails = 1; A.setFault("login"); } },
  { g: G.w, id: "nogit", t: "There is no Git", s: "Work waits, Source Control says so", show: () => { inWeld("code"); A.setFault("git"); if (S.code["weld-cell"]) S.code["weld-cell"].side = "git"; } },
  { g: G.w, id: "tooold", t: "Claude Code is too old", s: "The command stands in the terminal, you press Enter", show: () => { inWeld("chat"); A.setFault("claude", "old"); } },
  { g: G.w, id: "quit", t: "Close Kural while an agent works", s: "It finishes, and you get a notification", show: () => { inWeld(); S.dialog = { name: "quit" }; } },
  { g: G.w, id: "upfail", t: "An update that fails", s: "You keep the version you have", show: () => { inWeld(); S.update = { state: "ready", fails: 1 }; S.menu = "update"; } },
];
