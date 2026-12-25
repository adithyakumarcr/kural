// Things to try: look at changes, notes, commit, pull requests, and what can go wrong with them. Owner: changes
import { S, didOf } from "../../core/store.js"; import * as A from "../../core/actions.js";
const C = "Chat", W = "When something goes wrong", PRE = "weld-module/weld/preflow.py";
/** Every entry starts on a fresh app (Tour.vue restarts first): Kural builds the gas time in front of him, 7 files in 3 repos wait then */
async function built() { if (S.projectId !== "weld-cell") A.openProject("weld-cell"); const at = S.epoch; await A.storyPreflow(); await A.sleep(400); const c = S.chats.find((x) => x.project === "weld-cell" && !x.parent && x.status !== "run" && didOf(x).includes(PRE)); if (!c || at !== S.epoch) return null; A.openChat(c.id, "chat"); return c; }
export default [
  { g: C, id: "review", t: "Look at what changed", s: "All files of a chat, repo by repo", show: async () => { if (await built()) { A.review(); A.tick("review"); } } },
  { g: C, id: "notes", t: "Write a note on a line", s: "Click a line number, for example: 3 seconds are enough", show: async () => { if (!(await built())) return; A.review(); S.rev.at = { path: PRE, n: Math.random() }; await A.sleep(700); [...document.querySelectorAll(`[data-file="${PRE}"] .dl.a`)].find((l) => /MAX_PREFLOW_MS =/.test(l.innerText))?.querySelector(".no")?.click(); } },
  { g: C, id: "look", t: "Let another AI look", s: "Sonnet reads what Opus wrote", show: async () => { const c = await built(); if (c) { A.review(); await A.sleep(400); A.lookAgain(c, true); } } },
  { g: C, id: "commit", t: "Commit and open pull requests", s: "One message per repo, one button", show: async () => { if (await built()) A.openCommit(); } },
  { g: W, id: "undo-line", t: "Undo after you changed the same line", s: "Your line stays until you say so", show: async () => { if (!(await built())) return; const f = S.files["weld-cell"][PRE]; A.review(); await A.sleep(900); f.text = f.text.replace("MAX_PREFLOW_MS = 5000", "MAX_PREFLOW_MS = 4000"); await A.sleep(1300); if (!A.undoFile(PRE)) S.rev.at = { path: PRE, n: Math.random() }; A.tick("undo-line"); } },
  { g: W, id: "refused", t: "Somebody was faster", s: "main has 2 newer commits when you want to send yours", show: async () => { if (!(await built())) return; A.refuseNext("cell-panel"); A.openCommit(); A.tick("refused"); } },
  { g: W, id: "pipeline", t: "A pipeline turns red", s: "Commit, wait some seconds, then press Fix it", show: async () => { if (!(await built())) return; A.redNext("cell-api"); A.openCommit(); } },
];
