// Skills and connectors on the page: when to ask the host again, and what the "/" list offers. The host's side is app/host/skills.
import { reactive } from "vue"; import { S } from "./store.js"; import * as A from "./actions.js"; import { aiOf } from "./ais.js"; import { firstLine, matching } from "./shortcuts.js";
/** n: goes up whenever the lists changed. */
export const K = reactive({ n: 0 });
export function onSkills(a) { K.n++; if (a.signed) A.toast(a.ok ? `You are signed in to ${a.signed}` : `The sign-in to ${a.signed} didn’t work`); }

const FROM = { own: "Your skills", project: "Skills of this project", plugin: "From plugins", built: "Claude Code" };
/** What else stands in the "/" list, above the skills: functions (q, chat) -> [{t, s, cap, put: what is typed for it | run}]. For whatever has a name to call. */
export const SLASH = [(q) => matching(q, S.shortcuts.list).map((s, i) => ({ t: `/${s.name}`, s: firstLine(s.text), cap: i ? "" : "Your shortcuts", put: `/${s.name}`, own: s }))];
/** The best first: the name begins with it, a word of the name does, it stands in the name, in what it does. 0: no. */
export const fit = (q, x) => { q = q.toLowerCase(); const n = x.name.toLowerCase(); return !q ? 1 : n.startsWith(q) ? 5 : n.split(/[-:_.]/).some((w) => w.startsWith(q)) ? 4 : n.includes(q) ? 3 : q.length > 2 && (x.say || "").toLowerCase().split(/[^\p{L}\p{N}]+/u).some((w) => w.startsWith(q)) ? 2 : 0; };
/** r: the answer of skills.list. What he can call in this chat, best first, in groups. */
export function offered(r, q, gpt) {
  const had = new Set(), l = [...r.list, ...(gpt ? [] : r.built)].filter((x) => x.hand && !x.off && !had.has(x.name) && had.add(x.name)).map((x) => ({ x, n: fit(q, x) })).filter((x) => x.n), order = Object.keys(FROM);
  l.sort((a, b) => (q ? b.n - a.n : 0) || order.indexOf(a.x.from) - order.indexOf(b.x.from) || a.x.name.localeCompare(b.x.name)); let cap = "";
  return l.slice(0, 80).map(({ x }) => { const c = q ? "" : FROM[x.from], row = { t: `/${x.name}`, hint: x.hint || "", s: x.say, cap: c !== cap ? c : "", put: `/${x.name}` }; cap = c; return row; });
}
/** Whether "New skill..." (or name: another) stands under the list: nothing typed yet, or it is what they look for. */
export const makes = (q, name = "new-skill") => !q || fit(q, { name }) > 3;
export const onGpt = (c) => aiOf(c?.model) === "codex";
/** "Decide": the first folder of the open project he hasn't trusted, by name, also one he said no to before. */
export const decide = () => { const p = S.projects.find((x) => x.id === S.projectId), r = p?.repos.find((x) => x.trust !== "yes" && !x.missing); if (r) S.dialog = { name: "trust", project: p.id, repo: r.id }; };
/** The skill he is writing. It outlives the page: Settings closes with one key, and what he wrote is still there when he comes back. n: which wish it belongs to, on: the page is open, kept: a new one that waits while he changes another. */
export const blank = () => ({ step: "", id: "", wish: "", name: "", say: "", text: "", repo: "", busy: false, err: "" }), D = reactive(blank()), W = { n: 0, on: false, kept: null };
/** Find skills: open instead of his own (on), what he looks for, the address he typed. They outlive the page, too. */
export const Find = reactive({ on: false, q: "", adr: false, at: "" });
export const newSkill = () => { Find.on = false; S.newSkill = true; A.settingsPage("Skills"); };
