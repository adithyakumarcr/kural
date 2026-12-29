// Rules on the page: the words for when one holds, who has it, and the ways to where they stand (views/Rules.vue). The host keeps them (host/rules).
import { S, project, repoName } from "./store.js"; import * as A from "./actions.js"; import { many } from "./words.js";
export const WHEN = { always: ["Always", "Kural has it in mind in every chat"], files: ["For certain files", "When Kural works on files like *.py"], fits: ["When it fits", "For the kind of work you describe"], named: ["Only when I name it", "With @ and its name in a message"] };
const several = () => (project.value.repos?.length || 0) > 1;
/** When it holds, in a few words: the small line under a rule. */
export const holds = (r) => [r.on === false ? "Off" : "", r.when === "files" ? `For ${r.globs.join(", ")}` : r.when === "fits" ? `When it fits: ${r.about}` : r.when === "named" ? `Only with @${r.name}` : "Always", r.repo && several() ? `in ${repoName(r.repo)}` : "", r.from === "cursor" ? "from .cursor/rules" : ""].filter(Boolean).join(" · ");
/** Who has it: the lines of a menu. r: {who, repo}. */
export function whose(r, run) {
  if (project.value.none) return []; const repos = project.value.repos || [], more = several(), on = (who, repo = "") => r.who === who && (r.repo || "") === repo, shut = (x) => x.trust !== "yes" || x.missing, every = ["-", { t: "All projects", s: "One of the Kural Rules", on: r.who === "every", run: () => run("every", "") }];
  const me = { t: more ? "The whole project" : "Only me", s: more ? "" : "Kural keeps it, not the repository", on: on("me"), run: () => run("me", "") };
  if (!more) return [me, ...repos.map((x) => ({ t: "The team", s: shut(x) ? "Trust the folder first" : "A file in .kural/rules, it goes along with a commit", off: shut(x), on: on("team", x.id), run: () => run("team", x.id) })), ...every];
  const each = (who) => repos.map((x) => ({ t: x.name || x.id, end: who === "team" && shut(x) ? "Not trusted" : "", off: who === "team" && shut(x), on: on(who, x.id), run: () => run(who, x.id) }));
  return [{ cap: "Only me" }, me, ...each("me"), { cap: "The team, as a file in" }, ...each("team"), ...every];
}
export const who = (r) => (r.who === "every" ? "All projects" : `${r.who === "me" ? "Only me" : "The team"}${r.repo && several() ? `, in ${repoName(r.repo)}` : ""}`);
/** To Kural Rules: those for all projects. */
export const toKural = () => A.settingsRow("KuralRules", "New rule");
/** To the rules of this project. text: stands in the field already. */
export function toRules(text = "") { if (project.value.none) return toKural(); S.rulesAt = { text, n: (S.rulesAt?.n || 0) + 1 }; A.go("project"); }
/** A new rule for the project of a chat, and what he can do about it at once. */
export async function make(o) {
  const r = await A.act("rules.add", o); if (r.ok && r.had) A.toast("Kural follows this rule already."); else if (r.ok) A.toast("Kural follows it from the next message on.", () => A.act("rules.remove", { ...(o.project ? { project: o.project } : {}), id: r.id })); return r;
}
/** What he should look at, in the words of the line above the box. */
export const waits = (pid) => { const n = S.rules.wait[pid] || 0; return n ? `${many(n, "rule")} of this project ${n === 1 ? "is" : "are"} new or changed. Kural doesn’t follow ${n === 1 ? "it" : "them"} yet.` : ""; };
