// Things to try in the side bar and the terminals. Owner: code-side
import { S, files, code } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { others, git, status } from "../../core/git.js"; import { ensure, commitRepo, layout } from "../../views/code/util.js";
const PRE = "weld-module/weld/preflow.py", LIM = "cell-api/src/limits.js";
const weld = () => { if (S.stage !== "app") S.stage = "app"; if (S.projectId !== "weld-cell") A.openProject("weld-cell"); A.go("code"); return ensure(); };
const side = (id) => { const c = weld(); c.side = id; layout.side(true); return c; };
// Mira works in the same repo
const mira = (clash) => [{ msg: "docs: how to start the API", who: "Mira", at: "today, 9:12", set: { "cell-api/README.md": () => "# cell-api\n\nThe API of the weld cell.\n\n    npm start\n" } }, { msg: clash ? "fix: wire speed up to 20 m/min" : "chore: log every new value", who: "Mira", at: "today, 9:40", set: clash ? { [LIM]: (t) => t.replace(/(wireSpeed: \{ min: 2, max: )18/, "$120") } : { "cell-api/src/cell.js": (t) => t.replace("  async set(key, value) {\n", "  async set(key, value) {\n    console.log(\"set\", key, value);\n") } }];
async function ready(clash) {   // his own commit in cell-api that is not on the server yet
  const c = side("git"); c.allRepos = false; c.gitRepo = "cell-api"; const g = git("cell-api"); if (g.merge || g.theirs.length) return false; others("cell-api", mira(clash)); await A.sleep(500);
  const f = files.value[LIM], t = f.text.replace(/(wireSpeed: \{ min: 2, max: \d+)( \})/, "$1, step: 0.1$2"); if (t === f.text || status("cell-api").work.length) return true; f.text = t; await A.sleep(500); commitRepo("cell-api", "feat: wire speed in steps of 0.1"); return true;
}
export default [
  { g: "Code", id: "robot-terminal", t: "A terminal on the robot", s: "Kural writes the command, you hold Enter", show: () => { weld(); return A.openDevice("cell-robot", "docker compose restart weld"); } },
  { g: "Code", id: "terminal-fail", t: "A command that fails", s: "The bulb beside it puts it into the chat", show: async () => { const c = weld(); S.termOpen = true; c.tab = "term"; S.cwd["weld-cell"] = "cell-panel"; await A.run("npm run lint"); } },
  { g: "Code", id: "marketplace", t: "Your team’s plugins", s: "A marketplace on Azure DevOps, added by its Git address", show: async () => { const c = side("ext"); c.ext = "Plugins"; await A.sleep(700); if (S.plugs.from.some((m) => m.id === "team-plugins")) return; const { addMarket } = await import("../../views/code/plugins.js"); await addMarket("git@ssh.dev.azure.com:v3/weldcell/tools/team-plugins"); } },
  { g: "Code", id: "debug", t: "Step through the code", s: "F5 starts, F10 is one line further", show: async () => { weld(); A.openFile(PRE); await A.sleep(300); const { startDebug } = await import("../../views/code/debug.js"); return startDebug(); } },
  { g: "When something goes wrong", id: "push-refused", t: "Push is refused", s: "Somebody was faster: pull first", show: async () => { if (!(await ready(false))) return; await A.sleep(400); const { sync } = await import("../../views/code/util.js"); await sync("cell-api", "push"); } },
  { g: "When something goes wrong", id: "merge-conflict", t: "A merge conflict", s: "Two people changed one line. Kural can join them", show: async () => { if (!(await ready(true))) return; await A.sleep(400); const { sync } = await import("../../views/code/util.js"); await sync("cell-api", "pull"); if (git("cell-api").merge) A.openFile(LIM); } },
];
