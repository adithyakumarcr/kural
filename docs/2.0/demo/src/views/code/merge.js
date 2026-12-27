// "Resolve with Kural": both sides of a conflict in one text. It runs as a normal job in the chat. Owner: code-side
import { S, base, chat } from "../../core/store.js"; import * as A from "../../core/actions.js";
import { git, three, marks, settleFile } from "../../core/git.js"; import { layout, openTab } from "./util.js";
const words = (t) => t.match(/\s+|[\w.]+|[^\s\w]/g)?.map((w) => JSON.stringify(w)).join("\n") + "\n", plain = (t) => t.split("\n").filter(Boolean).map((w) => JSON.parse(w)).join("");
// word by word: when both sides fit into one line, they do. Else both lines stay, his first
function both(ours, theirs, old) { if (ours.length === theirs.length && old.length === ours.length) { const l = ours.map((o, i) => three(words(old[i]), words(o), words(theirs[i]))); if (l.every((x) => !x.clash)) return l.map((x) => plain(x.text)); } return [...ours, ...theirs.filter((x) => !ours.includes(x))]; }
export function resolved(text, f) {
  const out = [], L = text.split("\n"), B = f.base.split("\n"); for (let i = 0; i < L.length; i++) { if (!/^<{7}/.test(L[i])) { out.push(L[i]); continue; } const a = [], b = []; for (i++; !/^={7}/.test(L[i]); i++) a.push(L[i]); for (i++; !/^>{7}/.test(L[i]); i++) b.push(L[i]); const at = B.findIndex((x, k) => x === out[out.length - 1] && (k || !out.length)) + 1; out.push(...both(a, b, B.slice(at, at + a.length))); } return out.join("\n");
}
export async function resolve(repo) {
  const g = git(repo), m = g.merge; if (!m) return; let c = chat.value; if (!c || c.status === "run" || c.parent || c.status === "ask") c = A.newChat(`Merge in ${repo}`); const pid = S.projectId, all = S.files[pid], list = Object.keys(m.files).filter((p) => !m.files[p].done || marks(all[p].text)), names = list.map((p) => "`" + base(p) + "`").join(" and "); if (!list.length) return;
  A.name(c, `Merge in ${repo}`); layout.chat(true); openTab(list[0], true); A.mine(c, `Resolve the merge conflict in ${list.map(base).join(" and ")}.`, list.map((p) => ({ k: "file", t: base(p), path: p })));
  return A.work(c, [A.look(`Read ${names}, both versions`, `Reading ${names}, both versions`, list, 1300), A.edit((F) => Object.fromEntries(list.map((p) => [p, resolved(F[p].text, m.files[p])]))), [() => { for (const p of list) if (git(repo, pid).merge === m) settleFile(repo, p); }, 300], A.say(`${names} ${list.length > 1 ? "have" : "has"} both changes now, yours and ${m.theirs[0]?.who || "theirs"}’s. Look at it, then commit the merge.`)], { cost: 0.5 });
}
