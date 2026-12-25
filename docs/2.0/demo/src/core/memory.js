// Rules are files, memory is one text per project. Owner: settings
import { ref, watch } from "vue"; import { S, code, repoOf } from "./store.js";
import { sleep, tick, toast, uid } from "./actions.js";
import { ruleFiles, rulePath } from "./rules.js";
export * from "./prefs.js";
const line1 = (t) => { const s = t.trim(); return s[0].toUpperCase() + s.slice(1).replace(/[.\s]*$/, "."); }, low = (t) => t.trim().replace(/[.\s]*$/, ".");
// ---------- one grey line in the chat says what happened, with Undo: {k:"line", t, undo: id}. The way back is kept here, an item is only text
const BACK = new Map();
function say(c, t, back) { const id = uid(); BACK.set(id, back); if (c?.items) c.items.push({ k: "line", t, undo: id }); return id; }
export function undoLine(it) { const f = BACK.get(it.undo); BACK.delete(it.undo); delete it.undo; if (f) { f(); it.t = "Taken back."; } }
// ---------- memory: {at, sum, text}
const put = (pid, v) => { if (v) S.memory[pid] = v; else delete S.memory[pid]; };
export function remember(text, pid = S.projectId, c = null) {   // Kural writes it into the memory of the project
  const old = S.memory[pid] ? { ...S.memory[pid] } : null, t = line1(text), m = old || { sum: "", text: "" };
  const now = { at: "just now", sum: (m.sum + " " + t).trim(), text: /## New\n/.test(m.text) ? m.text.replace(/\n*$/, ` ${t}\n`) : `${m.text}${m.text ? "\n" : ""}## New\n\n${t}\n` }; put(pid, now); tick("memory");
  const back = () => { const n = S.memory[pid]; if (!n) return; if (n.text === now.text) return put(pid, old); const text = n.text.replace(t, "").replace(/ {2,}/g, " ").replace(/## New\s*$/, "").trim(); put(pid, text ? { at: "just now", sum: n.sum.replace(t, "").replace(/ {2,}/g, " ").trim() || text, text: text + "\n" } : null); };   // what he wrote since then stays
  if (c) say(c, "Remembered: " + low(text), back); else if (S.page !== "project" || S.projectId !== pid) toast("Remembered: " + low(text), back);
}
// ---------- rules
export function addRule(text, pid = S.projectId, c = null) {   // a rule is a line in the main rule file of the repo he works in
  const l = ruleFiles(pid), repo = repoOf(code.value.active || ""), f = l.find((x) => x.repo === repo && /(CLAUDE|AGENTS)\.md$/i.test(x.name)) || l.find((x) => /(CLAUDE|AGENTS)\.md$/i.test(x.name)), t = `- ${line1(text)}`, r = f?.repo || S.projects.find((p) => p.id === pid)?.repos[0]?.id; let path = f?.path, back;
  if (f) { S.files[pid][path].text = f.text.replace(/\n*$/, `\n${t}\n`); back = () => { const x = S.files[pid]?.[path]; if (x) x.text = x.text.replace(t + "\n", ""); }; }
  else if (r) { path = addRuleFile(r, "CLAUDE.md", `# ${r}\n\n${t}\n`, pid, true); back = () => delete S.files[pid][path]; } else return remember(text, pid, c);
  tick("memory"); if (c) say(c, `New rule in ${path}: ${low(text)}`, back); else if (S.page !== "project") toast(`New rule in ${path}`, back); return path;
}
export function addRuleFile(repo, name, text, pid = S.projectId, quiet = false) {   // CLAUDE.md and AGENTS.md at the top of the repo, everything else in .claude/rules
  const path = rulePath(repo, name), f = S.files[pid][path]; tick("memory"); if (f) { const old = f.text; f.text = `${old.replace(/\n*$/, "")}\n\n${text}`; if (!quiet) toast(`Added to ${path}`, () => (f.text = old)); return path; }
  S.files[pid][path] = { text, base: "" }; if (!quiet) toast(`${path} is new`, () => { delete S.files[pid][path]; }); return path;
}
// which rule file is open on the page of the project, and which one is new and marked for a moment
export const ruleOpen = ref(""), ruleNew = ref(""), ruleEdit = ref("");   // ruleEdit: this one opens with the cursor in it
export function showRule(path, pid = S.projectId, edit = false) { ruleEdit.value = edit ? pid + "/" + path : ""; const k = pid + "/" + path; ruleOpen.value = ruleNew.value = k; setTimeout(() => ruleNew.value === k && (ruleNew.value = ""), 2600); }
watch(() => S.epoch, () => { ruleOpen.value = ruleNew.value = ""; });
// ---------- Kural reads a repo and writes a first rule file. Only facts that are in the files, so it also fits his own folder
export async function writeRule(repo, name, pid = S.projectId) { await sleep(1600); if (!S.files[pid]) return null; return addRuleFile(repo, name, ruleText(repo, name, pid), pid, true); }
export function ruleText(repo, name, pid = S.projectId) {
  const all = Object.keys(S.files[pid] || {}).filter((p) => p.startsWith(repo + "/")).map((p) => p.slice(repo.length + 1)), text = (p) => S.files[pid][repo + "/" + p]?.text || "", has = (re) => all.some((p) => re.test(p)), first = (re) => all.find((p) => re.test(p));
  let pkg = {}; try { pkg = JSON.parse(text(first(/^package\.json$/) || "") || "{}"); } catch {} const sc = pkg.scripts || {}, py = has(/\.py$/), vue = has(/\.vue$/), web = vue || has(/\.(jsx|tsx|css|html)$/), cpp = has(/\.(cpp|cc|hpp|ino)$/), server = has(/server\.|routes?\//) || /express|fastify|flask|fastapi/i.test(JSON.stringify(pkg.dependencies || {}) + text("pyproject.toml"));
  const test = sc.test ? "npm test" : py && has(/(^|\/)tests?\//) ? "pytest -q" : "", env = has(/(^|\/)\.env(\.\w+)?$/), tests = first(/(^|\/)tests?\//)?.split("/").slice(0, -1).join("/") || first(/\.(test|spec)\.\w+$/)?.split("/").slice(0, -1).join("/"), code = first(/(^|\/)(src|lib|app|weld|scanner)\//)?.split("/")[0] || [...new Set(all.filter((p) => p.includes("/") && !/^(\.|tests?\/|docs?\/)/.test(p)).map((p) => p.split("/")[0]))][0];
  const kind = String(name).replace(/\.md$/i, "").toLowerCase(), list = (l) => l.filter(Boolean).map((x) => `- ${x}`).join("\n") + "\n", head = (t, l, paths) => `${paths ? `---\npaths: ["${paths}"]\n---\n\n` : ""}# ${t}\n\n${list(l)}`;
  if (kind === "security") return head("Security", ["No password, key or customer address in the code.", env && "Secrets belong in `.env`. `.env.example` shows only their names.", server ? "Check every value on the server, also when the page has checked it already." : "Every value from outside has a lowest and a highest limit.", "Write to the log what changed and when, never who was logged in.", "No new package without asking."]);
  if (kind === "design") { const vars = [...new Set(all.filter((p) => /\.(vue|css)$/.test(p)).flatMap((p) => [...text(p).matchAll(/--([\w-]+):/g)].map((m) => m[1])))].slice(0, 4); return head("Design", [vars.length > 1 && `Colours and sizes come from the variables at the top: ${vars.map((v) => "`--" + v + "`").join(", ")}.`, "Every value stands beside its unit.", has(/i18n\//) && "Every text in all languages, in the `i18n` folder.", "One page, one job.", "Try every change in the browser before you say it is done."], vue ? "**/*.vue" : web ? "**/*.{html,css,js}" : ""); }
  if (kind === "testing") return head("Testing", [test ? `Run \`${test}\` after every change.` : "This repo has no tests yet. Write one with the next change.", tests && `Tests are in \`${tests}\`.`, "Every fix gets a test that fails without it.", py && "One test, one reason to fail. The name says which.", "Never change a test only to make it pass."], "");
  const about = text(first(/^readme\.md$/i) || "").split("\n").map((l) => l.trim()).find((l) => l && !/^[#`|>!<-]/.test(l)), lang = [py && "Python", vue ? "Vue" : web && "HTML and JavaScript", !vue && !web && has(/\.[jt]s$/) && "Node", cpp && "C++"].filter(Boolean).join(" and ");
  if (!/^(claude|agents)$/.test(kind)) return head(kind[0].toUpperCase() + kind.slice(1).replace(/[-_]/g, " "), [`Written for ${repo}. Change it as you like.`, test && `Run \`${test}\` after every change.`, "Ask before you add a new package."]);
  const where = [...new Set(all.map((p) => p.split("/")).map((a) => (a.length > 1 ? a[0] + "/" : a[0])))].filter((p) => !/^\.|^readme|lock/i.test(p)).slice(0, 5), WHAT = (p) => ({ "tests/": "the tests", "test/": "the tests", "src/": "the code", "docs/": "notes", "scripts/": "small helpers", "package.json": "packages and commands", "pyproject.toml": "packages and tools", "index.html": "the page" })[p] || (p === code + "/" ? "the code" : p.endsWith("/") ? "" : /\.(js|py)$/.test(p) ? "the code" : "");
  return `# ${repo}\n\n${about || (lang ? `Written in ${lang}.` : "Not much in here yet.")}\n\n## Where things are\n\n${list(where.map((p) => `\`${p}\`${WHAT(p) ? ": " + WHAT(p) : ""}`))}\n## How we work\n\n${list([test ? `Run \`${test}\` after every change.` : "There are no tests yet. Try every change by hand and say what you tried.", sc.dev && "`npm run dev` starts it.", py && "Type hints everywhere.", "Small changes, one thing at a time.", "No new package without asking."])}`;
}
