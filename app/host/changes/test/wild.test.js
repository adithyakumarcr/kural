// Three chats and he write in the same few lines, word by word; undo, redo, commit, commit taken back, git checkout, in any order.
// Every word somebody writes is new, so it is known whose it is. SEEDS=1,2,3 plays others.
const test = require("node:test"), assert = require("node:assert/strict"), { start, git, T } = require("./kit"), { words, ops, lines: cut } = require("../merge");
const rnd = (seed) => () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff), WHY = /^(ask|stays|none|clash|gone|branch|later|sent|busy|big)$/;

/** steps: how many, or which ones: every step has random numbers of its own, so others can be left out to find the shortest way to a fault. two: only the two files of Git, as when FOUND was found. */
async function play(seed, trace = false, steps = 26, two = false) {
  let r = rnd(seed * 6007 + 11); const n = (k) => Math.floor(r() * k), pick = (l) => l[n(l.length)], files = ["one/x.txt", "one/y.txt", ...(two || seed % 3 ? [] : ["one/new.txt"])], base = T(...Array.from({ length: 8 }, (_, i) => `k${i} = 0.${i}5 # z${i}`)), w = await start({ one: { "x.txt": base, "y.txt": base } }), dir = w.dir("one"), chats = ["Alpha", "Beta", "Gamma"].map((t) => w.chat(t)), P = "abc"; let id = 0; const log = [], say = (...x) => { log.push(x.join(" ")); if (trace) console.log(...x); }, text = () => files.map(w.read);
  if (files[2]) w.write(files[2], base);      // not in Git: he only just made it
  const word = (p) => pick([() => `${p === "h" ? "his" : p}${++id}`, () => `${10 + ++id}.${p === "h" ? 9 : "abc".indexOf(p) + 1}`])(), all = new Set(words(base)), whose = new Map(); const fresh = (p) => { const x = word(p); all.add(x); whose.set(x, p); return x; };
  const edit = (t, p) => { const l = t.split("\n").slice(0, -1); for (let k = 0; k <= n(2); k++) { const i = n(l.length), how = r(); if (how < 0.55 && l[i]) { const x = l[i].split(" "), j = n(x.length); x[j] = fresh(p); l[i] = x.join(" "); } else if (how < 0.75) l.splice(i, 0, `${fresh(p)} = ${fresh(p)}`); else if (l.length > 4) l.splice(i, 1); } for (const x of l) for (const y of words(x)) all.add(y); return l.length ? l.join("\n") + "\n" : "\n"; };
  const count = (t, p) => { const m = new Map(); for (const x of t.flatMap(words)) if (whose.get(x) === p) m.set(x, (m.get(x) || 0) + 1); return m; };
  const known = (what) => { for (const x of text().flatMap(words)) assert.ok(all.has(x) || !x.trim(), `seed ${seed}: ${what} wrote ${x}\n${log.join("\n")}`); }, kept = (was, what) => { const now = count(text(), "h"), old = count(was, "h"); for (const x of old.keys()) assert.ok(now.has(x), `seed ${seed}: ${what} lost his ${x}\n${was.join("\n")}\n=>\n${text().join("\n")}\n${log.join("\n")}`); known(what); };
  const items = new Map(chats.map((c) => [c, []])), done = [];
  const may = async (what, f, quiet = true) => { const was = text(); try { const x = await f(); if (quiet) kept(was, what); return x; } catch (e) { if (!WHY.test(e.why || "")) throw Object.assign(new Error(`seed ${seed}: ${what}: ${e.stack}\n${log.join("\n")}`)); say("  ", e.why, e.message); assert.deepEqual(text(), was, `seed ${seed}: ${what} refused and wrote\n${log.join("\n")}`); return null; } };
  /** What a chat still shows as added in Changes. What an "Undo anyway" had to leave in the line of another chat is that one's now. */
  const claims = async (c) => { const m = new Set(); for (const f of (await w.of(c)).files) if (!f.undone) { const d = await w.H["changes.diff"]({ id: c, path: f.path }), b = new Set(words(d.before || "")); for (const x of words(d.after || "")) if (!b.has(x)) m.add(x); } return m; };
  /** What every chat shows now, for a look at a fault: play(seed, true, steps). */
  const state = async () => { for (const c of chats) for (const f of (await w.of(c)).files) { const d = await w.H["changes.diff"]({ id: c, path: f.path }), B = cut(d.before || ""); console.log(`  [${P[chats.indexOf(c)]} ${f.path}${f.undone ? " undone" : ""}] ${f.wait || ""}\n${ops(B, cut(d.after || "")).flatMap((o) => [...B.slice(o.s, o.e).map((l) => "      -" + l), ...o.l.map((l) => "      +" + l)]).join("")}`); } };
  const commit = async (c) => {
    if (trace) await state();
    const i = chats.indexOf(c), was = text(), p = await w.H["commit.plan"]({ id: c }), row = p.repos[0], of = await w.of(c); for (const f of of.files) if (!f.wait && !f.undone) assert.ok(row?.files.includes(f.path), `seed ${seed}: ${f.path} of ${P[i]} is in Changes and not on the commit page ${JSON.stringify([row, of.files])}\n${log.join("\n")}`); if (!row || row.stop) return 0;
    const said = new Map(); for (const f of of.files) if (row.files.includes(f.path)) { const d = await w.H["changes.diff"]({ id: c, path: f.path }), B = cut(d.before || ""); said.set(f.path, ops(B, cut(d.after || "")).flatMap((o) => [...B.slice(o.s, o.e).map((l) => "-" + l.trimEnd()), ...o.l.map((l) => "+" + l.trimEnd())])); }
    const { item } = await w.H["commit.run"]({ id: c, branch: p.branch, what: "commit", msgs: {} }), x = w.item(c, item).list[0]; say("commit", P[i], p.branch, x.state, x.text, row.why); assert.deepEqual(text(), was, `seed ${seed}: a commit wrote into his files\n${log.join("\n")}`); assert.equal(x.state, "committed", `seed ${seed}: ${JSON.stringify(x)} ${JSON.stringify(row)}\n${log.join("\n")}`); if (!x.id) return 1; done.push([c, item]);
    const lines = git(dir, "show", "--format=", x.id).split("\n"), out = new Set(lines.filter((l) => /^-[^-]/.test(l)).flatMap((l) => words(l.slice(1)))), blobs = files.map((f) => { try { return git(dir, "show", `${x.id}:${f.slice(4)}`) + "\n"; } catch { return ""; } }); for (const y of blobs.flatMap(words)) assert.ok(all.has(y) || !y.trim(), `seed ${seed}: the commit holds ${y}\n${log.join("\n")}`);
    // the commit is what the review showed. A line that was never in Git and that the chat took out: a commit can't show that. Nor a line it brought back that this branch never lost. Two lines that changed places can be shown in two ways
    const net = (l) => { const m = [...l]; for (const x of l) if (x[0] === "+" && m.includes(x) && m.includes("-" + x.slice(1))) { m.splice(m.indexOf(x), 1); m.splice(m.indexOf("-" + x.slice(1)), 1); } return m.sort(); };
    for (const f of files) {
      const old = (() => { try { return cut(git(dir, "show", `${x.id}^:${f.slice(4)}`) + "\n").map((l) => l.trimEnd()); } catch { return []; } })(), went = net(git(dir, "show", "--format=", x.id, "--", f.slice(4)).split("\n").filter((l) => /^[+-]([^+-]|$)/.test(l)).map((l) => l.trimEnd())), show = net(said.get(f) || []).filter((l) => went.includes(l) || old.includes(l.slice(1)) === (l[0] === "-"));
      for (const l of said.get(f) || []) if (l[0] === "-" && !old.includes(l.slice(1))) { const x = went.findIndex((y) => y[0] === "-" && !show.includes(y)); if (x >= 0) went.splice(x, 1); }      // he stands on another branch, where that line reads differently: the review shows it as it is there
      assert.deepEqual(went, show, `seed ${seed}: the commit of ${P[i]} is not what the review showed\n${JSON.stringify([f, went, show])}\n${log.join("\n")}`);
    }
    for (const l of lines) if (/^\+[^+]/.test(l)) for (const y of words(l.slice(1))) { const q = whose.get(y); if (q && q !== P[i] && q !== "h" && !out.has(y) && (await claims(chats[P.indexOf(q)])).has(y)) return assert.fail(`seed ${seed}: ${y} of another chat is in the commit of ${P[i]}: ${l}\n${lines.join("\n")}\n${log.join("\n")}`); } return 1;
  };
  try {
    for (const step of Array.isArray(steps) ? steps : Array.from({ length: steps }, (_, i) => i)) {
      r = rnd(seed * 6007 + step * 104729 + 11); r(); r();
      const f = pick(files), a = r(), i = n(3), c = chats[i];
      if (a < 0.5) { say("edit", P[i], f); items.get(c).push((await w.end(c, await w.edit(c, { [f]: (t) => edit(t, P[i]) }))).item); } else if (a < 0.62) { say("he", f); w.write(f, edit(w.read(f), "h")); }
      else if (a < 0.72) { const l = items.get(c).filter(Boolean); if (l.length) { const o = r() < 0.5 ? { item: pick(l) } : { paths: [f] }; say("undo", P[i], JSON.stringify(o)); await may("undo", () => w.undo(c, o)) || await may("undo anyway", () => w.undo(c, { ...o, force: true })); } }
      else if (a < 0.8) { const l = items.get(c).filter(Boolean); if (l.length) { const o = r() < 0.5 ? { item: pick(l) } : { paths: [f] }; say("redo", P[i], JSON.stringify(o)); await may("redo", () => w.H["changes.redo"]({ id: c, ...o })); } }
      else if (a < 0.9) await commit(c); else if (a < 0.94 && done.length) { const [x, item] = done.pop(); say("take back", P[chats.indexOf(x)]); await may("take back", () => w.H["commit.takeBack"]({ id: x, item, repo: "one" })); }
      else if (a < 0.97) { say("checkout", f); try { git(dir, "checkout", "--", f.slice(4)); } catch { /* not in this commit */ } }
      if (trace) console.log(w.read(f)); known("step");
    }
    // everything that can go in goes in, and a chat that waits is only sent to one that has something to do
    for (let go = 1, k = 0; go && k < 12; k++) { go = 0; for (const c of chats) go += (await commit(c)) || 0; } const l = new Map(); for (const c of chats) l.set(c, (await w.of(c)).files);
    for (const c of chats) for (const f of l.get(c)) if (f.waitFor) { assert.ok(l.get(f.waitFor).some((x) => x.path === f.path), `seed ${seed}: ${P[chats.indexOf(c)]} is sent to a chat with nothing to do: ${f.wait} ${JSON.stringify([w.read(f.path), l.get(f.waitFor)])}\n${log.join("\n")}`); const seen = new Set([c]); for (let x = f; x?.waitFor; x = l.get(x.waitFor).find((y) => y.path === f.path)) { assert.ok(!seen.has(x.waitFor), `seed ${seed}: chats wait for each other ${JSON.stringify(chats.map((x) => l.get(x).filter((y) => y.path === f.path).map((y) => [y.wait, y.waitFor && P[chats.indexOf(y.waitFor)], y.add, y.rem, y.undone])))}\n${log.join("\n")}`); seen.add(x.waitFor); } }
    assert.deepEqual(w.logs.filter((x) => /Error/.test(x)), [], `seed ${seed}`);
  } finally { await w.close(); }
}
module.exports = { play };
// what these once found: a neighbour's word in a commit, a unit that was a name, thrown away edits that came back, a review that showed less than the commit took
const FOUND = [[400015, [3, 4, 11, 12, 16]], [502037, [8, 10, 11, 14, 15]], [506029, [1, 4, 5, 10, 11, 12, 13]], [600012, [3, 6, 10, 11]], [602035, [1, 2, 8, 9, 10]], [802105, [2, 3, 4, 5, 9, 10, 13, 14, 15, 16, 17]], [702084, [1, 9, 15, 16, 17]], [704030, [1, 2, 10, 11, 15, 16, 22, 23]]];
if (require.main === module || process.env.NODE_TEST_CONTEXT) {
  test("three chats and he, in any order: no word is invented, none of his is lost, a commit is what the review showed and holds no other chat's words, nobody waits for nothing", async () => { for (const s of (process.env.SEEDS || "1,3").split(",").map(Number)) await play(s, false, +process.env.STEPS || 14); });
  test("the same, with the orders that once went wrong", async () => { for (const [s, n] of FOUND) await play(s, false, n, true); });
}
