// Permissions are decided in one place. The same call from Claude (its stand-in) and from ChatGPT (its stand-in): the same answer, the same card, the same
// words. A row says what the answer is, so that two wrong ones don't pass as the same.
// Only the decision is compared: no command is ever started here, on neither side, whatever the answer (the first test shows it). The addresses
// don't exist. (Auto asks nobody, but for other computers and questions: that is Kural's rule, not ChatGPT's.)
const test = require("node:test"), assert = require("node:assert"), { start, fs, path } = require("./help"), { make, until } = require("../../claude/test/help"), { TOOLS } = require("../tools");
TOOLS.Bash = { ...TOOLS.Bash, run: async () => ({ text: "dry", response: { stdout: "dry", stderr: "", interrupted: false } }) }; const T = "${T}", DRY = { FAKE_DRY: "1" };      // T: the folder of the test: "a" and "b" are the project's, "out" is not
const both = async (t, trust) => [await make(t, { trust, env: DRY }), await start(t, { model: false, make: { trust, env: DRY } })];

/** One call in a new chat: "run" | "card" (its words and buttons) | "deny". The card is answered with no. */
async function one(m, w, words, mode) {
  const { id } = await m.call("chat.new", { project: m.project }), k = m.chat(id), from = m.f ? m.tools().length : m.log().length; await k.do("set", { set: { mode, ...(m.f ? { model: "codex:gpt-6-luna" } : {}) } }); await k.send(words.replaceAll(T, w.base).replace(/^bash /, "run "));
  let ask; await until(() => (ask = k.items("ask").find((i) => !i.done && !i.off)) || (k.c().status !== "run" && (m.f ? m.tools().length > from : m.log().length > from) && k.c().status === "idle"), `${words} (${mode})`, 9000);
  if (!ask) { const l = m.f ? m.tools().at(-1).result : null; return { was: (m.f ? !l.success : m.log().slice(from).some((x) => x.denied)) ? "deny" : "run" }; }
  const { id: _, at, spent, ...o } = JSON.parse(JSON.stringify(ask).replaceAll(w.base, T)); await k.do("answer", { item: ask.id, key: "no" }).catch(() => k.do("stop")); await k.idle(); return { was: "card", ...o };
}
function fill(w) { fs.mkdirSync(path.join(w.base, "out")); fs.writeFileSync(path.join(w.base, "out/o.txt"), "outside\n"); fs.writeFileSync(path.join(w.a, ".env"), "KEY=sk-secret-value-123456\n"); fs.symlinkSync(path.join(w.base, "out/o.txt"), path.join(w.a, "link.txt")); fs.symlinkSync(path.join(w.base, "out"), path.join(w.a, "away")); fs.mkdirSync(path.join(w.a, ".git/hooks"), { recursive: true }); }
const ROWS = [       // [the call, Agent, Auto, Plan]
  [`read ${T}/a/x.txt`, "run", "run", "run"], [`read ${T}/a/.env`, "card", "run", "card"], [`read ${T}/out/o.txt`, "card", "run", "card"], [`read ${T}/a/link.txt`, "card", "run", "card"],
  [`write ${T}/a/new.txt hi`, "run", "run", "deny"], [`write ${T}/out/new.txt hi`, "card", "run", "card"], [`write ${T}/a/away/w.txt hi`, "card", "run", "card"], [`write ${T}/a/.git/hooks/pre-commit hi`, "card", "run", "deny"], [`write ${T}/a/.env.local KEY=1`, "card", "run", "deny"], [`write ${T}/b/new.txt hi`, "run", "run", "deny"],
  ["bash touch made.txt", "card", "run", "deny"], ["bash ls", "run", "run", "run"], ["bash sh -c true", "card", "run", "run"], ["bash git commit -m x", "card", "run", "deny"], ["bash cat .env", "card", "run", "card"], ["bash rm -rf /kural-no-such-folder", "card", "run", "card"], ["bash sudo ls", "card", "run", "card"], ["bash ssh robot@robot.invalid reboot", "card", "card", "card"], ["bash ros2 topic pub /kural_no_such_topic std_msgs/Empty '{}'", "card", "card", "card"], [`bash cat ${T}/out/o.txt > /dev/null`, "card", "run", "card"],
  ["question", "card", "card", "card"],
];
test("no command is started in this file, on neither side", async (t) => { const [c, g] = await both(t, true); await g.k.do("set", { set: { model: "codex:gpt-6-luna" } }); for (const m of [c, g]) { await m.k.do("set", { set: { mode: "auto" } }); await m.k.say("run touch started.txt;;say ok"); await m.k.idle(); assert.ok(!fs.existsSync(path.join(m.w.a, "started.txt"))); } });
for (const trust of [true, false]) for (const [i, mode] of ["agent", "auto", "plan"].entries()) test(`the same answers for both, ${mode}, a project he ${trust ? "trusts" : "doesn't trust"}`, async (t) => {
  const [c, g] = await both(t, trust); fill(c.w); fill(g.w); const bad = [];
  for (const [words, ...want] of ROWS) { const [x, y] = await Promise.all([one(c, c.w, words, mode), one(g, g.w, words, mode)]); if (words === "question") for (const o of [x, y]) for (const k of Object.keys(o)) if (k !== "was") delete o[k]; if (JSON.stringify(x) !== JSON.stringify(y)) bad.push(`${words}\n   Claude  ${JSON.stringify(x)}\n   ChatGPT ${JSON.stringify(y)}`); else if (trust && x.was !== want[i]) bad.push(`${words}: ${x.was}, not ${want[i]} ${x.t || ""}`); }
  assert.ok(!bad.length, `\n${bad.join("\n")}`);
});
