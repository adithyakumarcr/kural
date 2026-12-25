// Things to try in the editor. show() puts him in front of it, the key is his. Owner: code-edit
import { S, files, mod, alt } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { api } from "../../core/commands.js";
const PRE = "weld-module/weld/preflow.py", CY = "weld-module/weld/cycle.py", K = "Code", ENV = "cell-deploy/.env";
const inWeld = () => { if (S.stage !== "app" || S.first) A.restart("app", "app"); if (S.projectId !== "weld-cell") A.openProject("weld-cell"); A.setFault(null); S.dialog = null; };
const at = (p, re) => (files.value[p]?.text || "").split("\n").findIndex((l) => re.test(l)) + 1 || 1, ready = async () => { for (let i = 0; i < 40 && !api.value?.ask; i++) await new Promise((r) => setTimeout(r, 50)); await A.sleep(350); return api.value; };
const open = async (p, re) => { inWeld(); A.openFile(p, at(p, re)); return ready(); };
export default [
  { g: K, id: "k-change", get t() { return `Change lines where they are, ${mod.value} K`; }, s: "The words are there. Press Enter, then keep it or not", show: async () => (await open(PRE, /class PreflowSettings/))?.ask({ words: "maximum to three seconds" }) },
  { g: K, id: "k-ask", get t() { return `Ask inside the code, ${alt.value} Enter`; }, s: "The answer has a button that does it", show: async () => (await open(PRE, /def update/))?.ask({ go: "ask" }) },
  { g: K, id: "undo-mine", t: "Undo leaves your own lines", s: "Kural and you changed this file. Press Undo", show: async () => { inWeld(); if (!S.pending[PRE]) { if (/elapsed/.test(files.value[PRE].text)) A.setText(PRE, files.value[PRE].base); A.newChat(); await A.storyPreflow(); } A.openFile(PRE); await ready(); const t = files.value[PRE].text; if (!/# my own note/.test(t)) A.setText(PRE, t.replace(/(import Signals\n)/, "$1# my own note: ask Jonas about the valve\n")); } },
  { g: K, id: "names", t: "Go to a name, F12", s: "Shift F12 shows all places, F2 renames them", show: async () => { const x = await open(CY, /self\.preflow\.enter/); if (S.mark) S.mark.col = 22; x?.cursor(at(CY, /self\.preflow\.enter/), 24); } },
  { g: K, id: "k-secret", t: "A file with passwords", s: "Kural sends nothing of it", show: async () => { inWeld(); files.value[ENV] ||= { text: "CELL_NAME=cell-1\nAPI_PORT=8080\nROBOT_PASSWORD=not-a-real-one\n", base: "CELL_NAME=cell-1\nAPI_PORT=8080\nROBOT_PASSWORD=not-a-real-one\n" }; A.openFile(ENV, 3); (await ready())?.ask({}); } },
];
