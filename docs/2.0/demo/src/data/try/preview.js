// Things to try: the preview. Owner: preview
import { S, chat } from "../../core/store.js"; import * as A from "../../core/actions.js";
const panel = async (id = "gas") => { if (S.stage !== "app") S.stage = "app"; A.mendApp(); A.openChat(id, "chat"); A.show("preview"); const c = chat.value, a = A.apps("weld-cell")[0]; A.setPage(c, a, id === "tablet" ? "/login" : "/settings"); if (a.state !== "run") await A.startApp(a); return a; }, wait = (ms) => A.sleep(ms);
export default [
  { g: "Chat", id: "pv-pick", t: "Point at something on the page", s: "Click a slider, then write “make this bigger”", show: async () => { await panel(); S.pv.pick = true; } },
  { g: "Chat", id: "pv-tablet", t: "See the page on a tablet", s: "The log in button and the keyboard on the screen", show: () => panel("tablet") },
  { g: "Code", id: "pv-code", t: "Change the code and watch the page", s: "Write --handle: 60px in WeldSettings.vue", show: async () => { if (S.stage !== "app") S.stage = "app"; A.mendApp(); A.openChat("gas", "code"); const a = A.apps("weld-cell")[0]; A.setPage(chat.value, a, "/settings"); if (a.state !== "run") await A.startApp(a); A.openFile("cell-panel/src/WeldSettings.vue"); A.show("preview"); await wait(300); if (!S.narrow) S.code["weld-cell"].split = "cell-panel/src/WeldSettings.vue"; } },
  { g: "When something goes wrong", id: "pv-off", t: "The page is not running", s: "Start it beside the chat", show: async () => { const a = await panel(); await wait(400); A.stopApp(a); } },
  { g: "When something goes wrong", id: "pv-crash", t: "The page does not start", s: "Someone made a typo in the start command", show: async () => { await panel(); await wait(400); await A.crashApp(); } },
  { g: "When something goes wrong", id: "pv-errors", t: "The page shows 2 errors", s: "Two German texts are missing", show: async () => { await panel(); await wait(400); A.errorApp(); } },
  { g: "When something goes wrong", id: "pv-broken", t: "The code of the page is broken", s: "Kural says where, and repairs it", show: async () => { await panel(); await wait(400); A.breakApp(); } },
  { g: "When something goes wrong", id: "pv-port", t: "The port is taken", s: "The page runs on the next one", show: async () => { await panel(); await wait(400); await A.takePort(); } },
];
