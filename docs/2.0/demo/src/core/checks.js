// The tests of a repo: do they pass with the text that is there NOW? A result counts only for the text it was made with. Owner: changes
import { watch, toRaw } from "vue";
import { S } from "./store.js";
import * as A from "./actions.js"; import { pytest } from "./shell.js"; import { WELD_CELL } from "../data/files.js"; import { broken } from "./broken.js";
export const CHECK = { "weld-module": "pytest -q", "cell-api": "npm test", "cell-panel": "npm test" };
const key = (pid, repo) => pid + "/" + repo, own = (pid) => !!S.projects.find((p) => p.id === pid)?.own;
const sig = (pid, repo) => { let h = 2166136261, n = 0; for (const [p, f] of Object.entries(S.files[pid] || {})) if (p.startsWith(repo + "/")) for (const x of p + "\n" + f.text) { h = Math.imul(h ^ x.charCodeAt(0), 16777619); n++; } return h + "." + n; };
const clash = (repo, pid) => { const x = S.split?.clash; return !!x && !x.done && (!x.pid || x.pid === pid) && x.path?.startsWith(repo + "/") && (!x.chat || x.chat === S.chatId || S.chats.some((c) => c.id === S.chatId && c.parent === x.chat)); };   // only in the chat that has the conflict
/** {state: "ok" passed | "err" failed | "none" not checked | "run" | "no" this repo has no tests, text, cmd, n, bad, why, out} */
export function checkOf(repo, pid = S.projectId) {
  const cmd = own(pid) ? "" : CHECK[repo]; if (!cmd) return { state: "no", text: "" };
  const c = S.checks[key(pid, repo)]; if (c?.state === "run") return { state: "run", cmd, text: "running" };
  if (clash(repo, pid) || !c || c.sig !== sig(pid, repo)) return { state: "none", cmd, text: "not checked" };
  const l = c.out.join("\n"), n = +(l.match(/(\d+) passed/) || [])[1] || 0, bad = +(l.match(/(\d+) failed/) || [])[1] || 0;
  return c.state === "ok" ? { state: "ok", cmd, n, bad: 0, text: `${n} ${n === 1 ? "test" : "tests"} passed`, out: c.out } : { state: "err", cmd, n, bad, text: bad ? `${bad} of ${n + bad} tests ${bad > 1 ? "fail" : "fails"}` : "tests can’t start", why: c.why?.t || c.why, path: c.why?.path, line: c.why?.line, out: c.out };
}
export async function runCheck(repo, pid = S.projectId) {
  const k = key(pid, repo), cmd = CHECK[repo]; if (!cmd || own(pid)) return true; if (S.checks[k]?.state === "run") return doing[k]; if (clash(repo, pid)) return false;
  S.checks[k] = { state: "run", out: [], sig: sig(pid, repo) }; const it = S.checks[k];
  return (doing[k] = (async () => { const r = await A.run(cmd, { repo, chatItem: it, pid }); it.why = r.why || null; return r.ok; })());
}
const doing = {};
// ---------- what the tests of cell-api and cell-panel say about the text of the files, read from the text itself: one file taken back can break another one
// testsOf(repo, F) -> {total, bad: [{t: test, e: [lines], why, path, line, fix?: (F) => {path: text}}]}. "npm test" in the terminal, the checks in Changes and the pipelines all ask here
const API = "cell-api/src/routes/settings.js", LIM = "cell-api/src/limits.js", T = (F, p) => F[p]?.text ?? F[p] ?? "", at = (t, re) => t.split("\n").findIndex((l) => re.test(l)) + 1, many = (t, re) => (t.match(re) || []).length, add = (F, repo, re) => Object.keys(F).filter((p) => p.startsWith(repo + "/") && /(\.|\/)(test|spec|tests?)[./]/.test(p)).reduce((n, p) => n + many(T(F, p), re), 0);   // every test that is really in the files: 18 and 13 at the start (data/tests.js)
export function testsOf(repo, F) {
  if (repo === "weld-module") { const r = pytest(F); return { total: r.total, bad: r.syntax ? [{ t: "syntax", why: r.bad[0].why, path: r.path, line: r.line, e: [] }] : r.bad.map((b) => ({ ...b, e: b.e ? [b.e].flat() : [] })) }; }
  const bad = [];
  if (repo === "cell-api") {
    const s = T(F, API), l = T(F, LIM); for (const k of new Set([...s.matchAll(/\blimits\.(?!js\b)(\w+)/g)].map((m) => m[1]))) if (!new RegExp(`\\b${k}\\s*:`).test(l)) bad.push({ t: `PUT /settings/${k.replace(/[A-Z]/g, (x) => "-" + x.toLowerCase())}`, e: ["TypeError: Cannot read properties of undefined (reading 'min')", `at src/routes/settings.js:${at(s, new RegExp(`limits\\.${k}`))}`], why: `settings.js uses limits.${k}, but limits.js has no ${k}.`, path: API, line: at(s, new RegExp(`limits\\.${k}`)), fix: k === "gasPreflow" ? (G) => ({ [LIM]: T(G, LIM).replace(/\n};\s*$/, "\n  gasPreflow: { min: 0, max: 5000, step: 100 },\n};\n") }) : null });
    const im = [...s.matchAll(/from "(\.[^"]+)"/g)].map((m) => m[1]).find((x) => !F["cell-api/src/" + x.replace("../", "").replace("./", "routes/")]); if (im) bad.push({ t: "settings routes", e: [`Cannot find module '${im}'`], why: `settings.js needs ${im.split("/").pop()}, and it is not there.`, path: API, line: at(s, new RegExp(im.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))) });
    return { total: add(F, repo, /^\s*(test|it)\(/gm), bad };   // the sample has test files with 18 and 13 tests now (data/tests.js, code-side)
  }
  if (repo === "cell-panel") {
    const lang = {}; for (const x of ["en", "de"]) { const p = `cell-panel/src/i18n/${x}.json`; if (F[p] === undefined) continue; try { lang[x] = JSON.parse(T(F, p)); } catch { bad.push({ t: `${x}.json`, e: ["SyntaxError: this is not valid JSON"], why: `${x}.json is not valid JSON.`, path: p, line: 1 }); } }
    for (const p of Object.keys(F).filter((x) => /^cell-panel\/src\/.*\.vue$/.test(x))) { const x = broken(p, T(F, p)), n = p.split("/").pop(); if (x) bad.push({ t: n, e: [`SyntaxError: ${p.slice(11)}:${x.line}`, x.why], why: `Line ${x.line} of ${n}: ${x.why}`, path: p, line: x.line }); }   // the page can't be shown: the preview says the same
    for (const p of Object.keys(F).filter((x) => /^cell-panel\/src\/.*\.vue$/.test(x))) for (const m of T(F, p).matchAll(/(?:\$t\("|\blabel=")([a-z]\w*\.\w+)"/g)) { const miss = Object.keys(lang).filter((x) => !(m[1] in lang[x])); if (miss.length && !bad.some((b) => b.key === m[1])) bad.push({ key: m[1], t: `${p.split("/").pop()} has a text for ${m[1]}`, e: [`expected “${m[1]}” in ${miss.map((x) => x + ".json").join(" and ")}`], why: `${p.split("/").pop()} shows “${m[1]}”, but ${miss.map((x) => x + ".json").join(" and ")} ${miss.length > 1 ? "don’t" : "doesn’t"} have it.`, path: p, line: at(T(F, p), new RegExp(m[1].replace(".", "\\."))) }); }
    return { total: add(F, repo, /^\s*(test|it)\(/gm), bad };
  } return { total: 0, bad };
}
/** "Fix it" on a red check in Changes */
export function fixCheck(repo, c) {
  const pid = c.project, b = testsOf(repo, S.files[pid]).bad.find((x) => x.fix); if (!b || c.status === "run") return A.fixIt(c); A.tick("fails");
  return A.work(c, [A.look("Read the output of the test", "Reading the output of the test", [b.path], 800), A.edit((F) => b.fix(F)), A.test(repo, CHECK[repo]), A.say((j) => (j.failed ? "One test still fails." : `${b.why} The line is back, and all tests pass.`))], { cost: 0.4 });
}
// tests that ran in a chat or in the terminal count too
const note = (pid, repo, state, out, why) => { if (!own(pid) && S.checks[key(pid, repo)]?.state !== "run") S.checks[key(pid, repo)] = { state, out: out.map((o) => o?.s ?? o), why: why || null, sig: sig(pid, repo) }; };
const seen = new WeakSet(), RESULT = /\d (passed|failed|error)/, finished = () => S.chats.flatMap((c) => c.items.filter((i) => i.k === "term" && !i.made && i.state !== "run").map((i) => [c, i]));
const start = () => { for (const [, i] of finished()) seen.add(toRaw(i)); }; start(); watch(() => S.epoch, start, { flush: "sync" });   // what ran before today says nothing about the code of now
watch(() => finished().length, () => {
  for (const [c, i] of finished()) if (!seen.has(toRaw(i))) { seen.add(toRaw(i)); if (CHECK[i.repo] === i.cmd && i.out?.some((l) => RESULT.test(l?.s ?? l))) note(c.project, i.repo, i.state, i.out, i.why); }
}, { flush: "sync" });
watch(() => S.terms[S.projectId]?.length, () => {
  const t = S.terms[S.projectId]; if (!Array.isArray(t)) return; const l = t[t.length - 1]; if (!l || !/^(ok|err)$/.test(l.c) || !RESULT.test(l.s)) return; const i = t.findLastIndex((x) => x.c === "cmd"), repo = (t[i]?.cwd || "").split("/")[0];
  if (CHECK[repo] && t[i].s.trim() === CHECK[repo]) note(S.projectId, repo, l.c === "ok" ? "ok" : "err", t.slice(i + 1).map((x) => x.s));
}, { flush: "sync" });
