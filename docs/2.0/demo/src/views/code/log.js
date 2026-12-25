// What was committed before today, for the sample repos: the terminal (git log), the graph and the timeline read the same list, S.commits. Owner: code-side
import { watch } from "vue";
import { S, repoOf } from "../../core/store.js";
const P = "weld-module/", A = "cell-api/", V = "cell-panel/", OLD = { "weld-cell": [
  ["cell-panel", "feat: settings page for the operator", "Tuesday", "You", ["cell-panel/src/WeldSettings.vue", "cell-panel/src/components/SettingSlider.vue"]],
  ["weld-module", "fix: stop the wire feeder before the arc", "Monday", "Jonas", [P + "weld/cycle.py", P + "weld/signals.py"]],
  ["cell-api", "fix: clearer errors when a value is outside the limits", "last week", "Mira", [A + "src/routes/settings.js", A + "src/limits.js"]],
  ["cell-panel", "feat: German texts on the panel", "last week", "Mira", [V + "src/i18n/de.json", V + "src/i18n/en.json"]],
  ["weld-module", "feat: crater fill at the end of the seam", "last week", "You", [P + "weld/states.py", P + "weld/cycle.py"]],
  ["cell-deploy", "chore: quicker update script", "last week", "Jonas", ["cell-deploy/scripts/update.sh"]],
  ["weld-module", "test: a pretended cell for the tests", "last week", "You", [P + "tests/conftest.py", P + "tests/test_preflow.py"]] ] };
const WHO = { "fix: login field too small on the tablet": ["You", ["cell-panel/src/LoginForm.vue"]] };
// puts them into S.commits, once per start
export function seed(pid) { const c = S.commits[pid], l = OLD[pid]; if (!c || !l || c.some((x) => x.old)) return; for (const x of c) if (WHO[x.msg]) { [x.who, x.paths] = WHO[x.msg]; x.old = x.sent = true; } for (const [repo, msg, at, who, paths] of l) c.push({ repo, msg, at, who, paths, files: paths.length, old: true, sent: true }); }
watch(() => S.commits, () => { for (const pid of Object.keys(OLD)) seed(pid); }, { immediate: true, flush: "sync" });
// what these commits did to the files: the text before, made from the text after. null = the file was new. So git show, diff and the graph have something real to say
const cut = (...l) => (t) => l.reduce((a, [re, to]) => a.replace(re, to), t), fresh = () => null;
export const OLDER = {
  "fix: login field too small on the tablet": { [V + "src/LoginForm.vue"]: cut([/ inputmode="numeric"/, ""]) }, "feat: settings page for the operator": { [V + "src/WeldSettings.vue"]: fresh, [V + "src/components/SettingSlider.vue"]: fresh },
  "fix: stop the wire feeder before the arc": { [P + "weld/signals.py"]: cut([/\n    def wire_speed[\s\S]*?m_per_min\)\n/, ""]), [P + "weld/cycle.py"]: cut([/        self\.signals\.arc\(on=False\)\n        self\.signals\.gas_valve\(open=False\)\n/, "        self.signals.gas_valve(open=False)\n        self.signals.arc(on=False)\n"]) },
  "fix: clearer errors when a value is outside the limits": { [A + "src/routes/settings.js"]: cut([/"wireSpeed must be 2 to 18"/, '"bad value"']) }, "feat: German texts on the panel": { [V + "src/i18n/de.json"]: fresh, [V + "src/i18n/en.json"]: cut([/  "settings\.save": "Save"\n/, '  "settings.save": "OK"\n']) },
  "feat: crater fill at the end of the seam": { [P + "weld/states.py"]: cut([/    CRATER = "crater"\n/, ""]) }, "chore: quicker update script": { "cell-deploy/scripts/update.sh": cut([/ --wait/, ""]) }, "test: a pretended cell for the tests": { [P + "tests/conftest.py"]: fresh, [P + "tests/test_preflow.py"]: fresh },
};
/** All commits of the branch he is on, the newest first. The first version is always the last one. */
export const logOf = (repo, pid = S.projectId, branch) => log(repo, branch, pid);
/** the commits that changed this file: [{c, from, to}] */
export const touched = (path) => { const repo = repoOf(path), l = logOf(repo), tip = tipOf(repo, branchOf(repo), path); return l.map((c, i) => ({ c, ...setOf(repo, l, i, path, tip) })).filter((x) => x.from !== x.to); };
export { ahead } from "../../core/git.js"; import { log, setOf, tipOf, branchOf } from "../../core/git.js";
