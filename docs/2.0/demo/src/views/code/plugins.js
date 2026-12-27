// Plugins: what the AI learns. A marketplace is a Git repo with plugins in it. Owner: code-side
import { computed, reactive, watch } from "vue"; import { S, project, files } from "../../core/store.js"; import * as A from "../../core/actions.js"; import { EXTS } from "./exts.js";
const P = (id, s, adds, tokens = 300) => ({ id, s, adds, tokens });   // adds: [[kind, name, what it does]] kind: Skill | Agent | Hook | Connector
const MARKETS = {
  anthropic: { id: "anthropic", t: "Anthropic", at: "Built into Claude Code", fixed: true, list: [
    P("code-review", "Reviews a change before you commit it", [["Skill", "/code-review", "Looks at the changed lines and lists what matters"], ["Agent", "reviewer", "Reads one file at a time, changes nothing"]], 420),
    P("feature-dev", "Plans a feature first, then builds it", [["Skill", "/feature-dev", "Asks, plans, builds, checks"], ["Agent", "explorer", "Finds the code that matters"], ["Agent", "architect", "Compares two ways to build it"]], 610),
    P("frontend-design", "Pages that do not look like a template", [["Skill", "frontend-design", "Used by itself when Kural builds a page"]], 260),
    P("security-guidance", "Warns before a risky change", [["Hook", "Before a file changes", "Looks for keys, shell commands and unsafe HTML"]], 90) ] },
}, TEAM = () => [
  P("release-notes", "Writes them from the commits", [["Skill", "/release-notes", "One page for the service team, from the last tag on"]], 210),
  P("weld-review", "Checks a change the way your team does", [["Skill", "/weld-review", "Units, limits, tests for every new time"], ["Hook", "After a file changed", "Runs pytest -q in weld-module"]], 340),
  P("test-plan", "What a person has to try before a release", [["Skill", "/test-plan", "A list for the cell, from the changed files"]], 180) ];
export const markets = computed(() => [MARKETS.anthropic, ...S.plugs.from]), allPlugins = computed(() => markets.value.flatMap((m) => m.list.map((p) => ({ ...p, m, key: `${p.id}@${m.id}` })))), pluginOf = (key) => allPlugins.value.find((p) => p.key === key);
export const haveOf = (key) => S.plugs.have.find((h) => h.id === key && (h.where === "all" || h.pid === S.projectId));
export const WHERE = [["all", "All my projects", ""], ["team", "This project, for everyone", ".claude/settings.json, goes into Git"], ["me", "This project, only for me", ".claude/settings.local.json"]], whereName = (w) => ({ all: "All my projects", team: "This project, for everyone", me: "This project, only for me" })[w];

// ---------- adding a marketplace. job: {name, at, state: "read" | "no"}
export const job = reactive({ at: "", name: "", state: "" });
const GOOD = /^(git@[\w.-]+:\S+|(https|ssh):\/\/[^\s/]+\/\S+|[\w.-]+\/[\w.-]+)$/, nameOf = (u) => u.replace(/\/+$|\.git$/g, "").split(/[/:]/).pop().toLowerCase();
export function badAddress(u) { const v = u.trim(); if (!v) return "Paste the address of a Git repo."; if (!GOOD.test(v)) return "Write it like git@ssh.dev.azure.com:v3/org/project/repo, or owner/repo for GitHub."; if (markets.value.some((m) => m.id === nameOf(v))) return `${nameOf(v)} is already here.`; return ""; }
export async function addMarket(u) { const at = u.trim(), me = S.epoch; Object.assign(job, { at, name: nameOf(at), state: "read" }); await A.sleep(1400); if (me !== S.epoch || job.at !== at) return; if (/private|denied/i.test(at) || S.fault === "offline") return (job.state = "no"); S.plugs.from.push({ id: job.name, t: job.name, at, list: TEAM() }); job.state = ""; }
export function dropMarket(m) { const i = S.plugs.from.findIndex((x) => x.id === m.id), [x] = S.plugs.from.splice(i, 1), had = S.plugs.have.filter((h) => h.id.endsWith("@" + m.id)); had.forEach((h) => remove(h.id, true)); A.toast(`${m.t} is removed`, () => { S.plugs.from.splice(i, 0, x); had.forEach((h) => install(h.id, h.where)); }); }

// ---------- installing. "For everyone" is a real file in the repo, so it shows up in Source Control
const fileOf = () => `${project.value.repos[0]?.id}/.claude/settings.json`;
function write(key, on) { const p = fileOf(), f = files.value[p]; let j = {}; try { j = JSON.parse(f?.text || "{}"); } catch { return; } const e = (j.enabledPlugins ||= {}); if (on === null) delete e[key]; else e[key] = on; if (!Object.keys(e).length) delete j.enabledPlugins; if (!Object.keys(j).length && f && !f.base) { delete files.value[p]; const c = S.code[S.projectId]; if (c?.open?.includes(p)) A.closeFile(p); return; } const t = JSON.stringify(j, null, 2) + "\n"; if (f) f.text = t; else files.value[p] = { text: t, base: "", isNew: true }; }
export function install(key, where = "all") { const h = haveOf(key); if (h) { if (h.where === "team") write(key, null); S.plugs.have.splice(S.plugs.have.indexOf(h), 1); } S.plugs.have.push({ id: key, where, on: true, pid: S.projectId }); if (where === "team") write(key, true); }
export function remove(key, quiet) { const h = haveOf(key); if (!h) return; const o = { ...h }; if (h.where === "team") write(key, null); S.plugs.have.splice(S.plugs.have.indexOf(h), 1); if (!quiet) A.toast(`${key.split("@")[0]} is removed`, () => install(key, o.where)); }
export function toggle(key) { const h = haveOf(key); h.on = !h.on; if (h.where === "team") write(key, h.on); }
/** The question after "Install": where should it go? For the small list at the top (Pick.vue) */
export const askWhere = (key, then) => ({ hint: `Where should ${key.split("@")[0]} go?`, items: WHERE.map(([w, t, d]) => ({ t, d: haveOf(key)?.where === w ? "now" : d, do: () => { install(key, w); then?.(); } })) });
/** The name of a page in the editor: @x/ext/py, @x/plugin/code-review@anthropic */
export const xTitle = (p) => { const [, k, ...r] = p.split("/"), id = r.join("/"); return k === "ext" ? `Extension: ${EXTS.find((e) => e.id === id)?.n || id}` : `Plugin: ${id.split("@")[0]}`; };
const EXT0 = JSON.stringify(EXTS); watch(() => S.epoch, () => { EXTS.splice(0, EXTS.length, ...JSON.parse(EXT0)); Object.assign(job, { at: "", name: "", state: "" }); });
