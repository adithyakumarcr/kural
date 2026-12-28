// Skills: what is found, what a chat gets of it, and the page's half. With the stand-in for Claude Code and folders of the test only.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { make, until, place } = require("../../claude/test/help"), F = require("../files");
const put = (f, t) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); return f; }, skill = (d, name, head, body = "Do it.\n") => put(path.join(d, "skills", name, "SKILL.md"), `---\nname: ${name}\n${head}\n---\n${body}`);
function world(t) {
  const w = place(t); fs.mkdirSync(w.home, { recursive: true });
  skill(w.home, "weld-check", "description: Checks a weld\nargument-hint: \"[seam]\"", "Look at the seam $ARGUMENTS.\n"); skill(w.home, "loud", "description: >\n  Shows the\n  changes", "Now:\n!`git status --short`\n"); skill(w.home, "hidden", "description: x\nuser-invocable: false"); skill(w.home, "manual", "description: By hand\ndisable-model-invocation: true", "Manual $ARGUMENTS steps\n");
  put(path.join(w.home, "commands", "ops", "deploy.md"), "# Deploys the cell\nmore\n"); skill(path.join(w.a, ".claude"), "team", "description: 'The team''s way'"); skill(path.join(w.a, ".claude"), "weld-check", "description: another");
  const plug = path.join(w.base, "plug"); skill(plug, "review", "description: From a plugin"); put(path.join(w.home, "plugins", "installed_plugins.json"), JSON.stringify({ plugins: { "tools@shop": [{ scope: "user", installPath: plug }], "off@shop": [{ scope: "user", installPath: plug }] } })); put(path.join(w.home, "settings.json"), JSON.stringify({ enabledPlugins: { "tools@shop": true, "off@shop": false } }));
  return w;
}
const starts = (x) => x.starts().filter((l) => l.start.includes("--append-system-prompt-file"));

test("the head of a skill is read as Claude Code reads it, and an edit changes only what the page shows", () => {
  assert.deepEqual(F.parse("---\r\ndescription: \"a: \\\"b\\\"\" \r\nallowed-tools:\r\n  - Read\r\n  - Grep\r\nx: |\r\n  one\r\n  two\r\n---\r\nBody\r\n").head, { description: 'a: "b"', "allowed-tools": "Read, Grep", x: "one\ntwo" });
  assert.equal(F.parse("no head\n---\n").body, "no head\n---\n"); assert.equal(F.parse("---\n---\nx").body, "x");
  const old = "---\nname: a\ndescription: >\n  long\n  words\nallowed-tools: Read\n---\nold\n", now = F.compose({ say: 'New: "x"', text: "new", old }); assert.equal(now, '---\nname: a\ndescription: "New: \\"x\\""\nallowed-tools: Read\n---\n\nnew\n'); assert.equal(F.parse(now).head.description, 'New: "x"');
  for (const n of ["../x", "A", "a b", "", "con", "-x", "a/b"]) assert.ok(!F.nameOk(n), n); assert.equal(F.slug("Prüfe die Naht!"), "prufe-die-naht");
});

test("his own, the project's and the plugins'; nothing of a folder he doesn't trust", async (t) => {
  const w = world(t), x = await make(t, { w }), l = await x.call("skills.list", { project: x.project }), by = (n, from) => l.list.find((s) => s.name === n && (!from || s.from === from));
  assert.deepEqual(l.list.map((s) => `${s.from} ${s.name}`), ["own hidden", "own loud", "own manual", "own weld-check", "own ops:deploy", "project team", "project weld-check", "plugin tools:review"]);
  assert.equal(by("loud").say, "Shows the changes"); assert.deepEqual(by("loud").cmds, ["git status --short"]); assert.equal(by("team").say, "The team's way"); assert.equal(by("ops:deploy").say, "Deploys the cell"); assert.ok(by("weld-check", "project").twin); assert.equal(by("hidden").hand, false); assert.equal(by("weld-check").hint, "[seam]"); assert.ok(!("body" in by("loud")));
  await until(async () => (await x.call("skills.list", {})).built.length, "what comes with it"); assert.deepEqual((await x.call("skills.list", {})).built.map((b) => b.name), ["security-review", "init"], "without those of the terminal and of plugins");
  await x.call("project.trust", { id: x.project, yes: false }); const n = await x.call("skills.list", { project: x.project }); assert.ok(n.strange && !n.list.some((s) => s.from === "project"));
});

test("the picked one runs: at the start, in the middle, several, and a path is only a path", async (t) => {
  const w = world(t), x = await make(t, { w }), say = async (s) => { const n = x.got().length; await x.k.say(s); return x.got()[n]; };
  assert.match(await say("/weld-check seam 4"), /^\/weld-check seam 4/); assert.match(await say("Look at seam 4 /weld-check please"), /^\/weld-check Look at seam 4 please/);
  const two = await say("/weld-check and /manual seam"); assert.match(two, /^\/weld-check and \/manual seam/); assert.match(two, /<kural_added name="skill manual">[\s\S]*Manual/, "one that Claude can't start by itself comes as text"); assert.match(await say("/weld-check then /team"), /asks for the skill "team": use it with the Skill tool/);
  const path1 = await say("why does /usr/bin fail and team/weld-check"); assert.match(path1, /why does \/usr\/bin fail and team\/weld-check$/); assert.doesNotMatch(path1, /skill/i);
  assert.match(await say("/loud"), /^\/loud[\s\S]*run these yourself first[\s\S]*`git status --short`/); assert.match(await say("say x /hidden"), /say x \/hidden$/);
});

test("off is off: the program starts without it, one that runs is told no, an agent too; on again counts from the next message", async (t) => {
  const w = world(t), x = await make(t, { w }); await x.k.say("say one"); assert.equal(starts(x).length, 1); assert.deepEqual(starts(x)[0].settings, { disableSkillShellExecution: true });
  await x.k.say("skill weld-check"); assert.equal(x.log().filter((l) => l.denied).length, 0);
  await x.k.send("slow 900 ;; skill weld-check ;; skill team"); await until(() => x.k.c().writing || x.got().length > 2, "it works"); await x.call("skills.set", { name: "weld-check", on: false }); await x.k.idle(); assert.deepEqual(x.log().filter((l) => l.denied).map((l) => /switched the skill "weld-check" off/.test(l.denied)), [true], "also in the middle of an answer");
  await x.k.say("say two"); assert.equal(starts(x).length, 2); assert.deepEqual(starts(x)[1].settings.skillOverrides, { "weld-check": "off" }); assert.ok(starts(x)[1].start.includes("--resume"), "the conversation goes on");
  const n = x.got().length; await x.k.say("/weld-check seam"); assert.doesNotMatch(x.got()[n], /^\//); assert.match(x.got()[n], /switched off in Kural/);
  await x.k.send("agents: skill weld-check"); await x.k.idle(); assert.equal(x.log().filter((l) => /weld-check/.test(l.denied || "")).length, 2); assert.ok(starts(x).slice(2).every((l) => l.settings.skillOverrides["weld-check"] === "off"));
  await x.call("skills.set", { name: "weld-check", on: true }); await x.k.say("say three"); assert.equal(starts(x).at(-1).settings.skillOverrides, undefined);
});

test("a plugin's skill that is off is off under its short name too, but not another one that has that name", async (t) => {
  const w = world(t), x = await make(t, { w }), no = (n) => x.ctx.areas.skills.refuse("Skill", { skill: n }, x.project); await x.call("skills.set", { name: "tools:review", on: false }); assert.match(no("tools:review"), /off in Kural/); assert.match(no("review"), /off in Kural/); assert.equal(no("weld-check"), "");
  await x.call("skills.save", { project: x.project, name: "review", say: "Mine", text: "Mine." }); assert.equal(no("review"), "");
});

test("a skill Kural just wrote is known to a chat that runs, without starting it anew", async (t) => {
  const w = world(t), x = await make(t, { w }), again = () => x.log().filter((l) => l.reload).length; await x.k.say("say one"); await x.k.say("say two"); assert.equal(again(), 0); await x.call("skills.save", { project: x.project, name: "fresh", say: "New", text: "New." });
  await x.k.say("/fresh go"); assert.equal(starts(x).length, 1); assert.equal(again(), 1); assert.match(x.got().at(-1), /^\/fresh go/); await x.k.say("say three"); assert.equal(again(), 1, "once");
});

test("a command in the background is not ended by a change", async (t) => {
  const w = world(t), x = await make(t, { w }); await x.call("chat.set", { id: x.k.id, set: { mode: "auto" } }); await x.k.say("bg sleep 30"); const n = starts(x).length; await x.call("skills.set", { name: "team", on: false }); await x.k.say("say a"); await x.k.say("say b");
  assert.equal(starts(x).length, n); assert.equal(x.k.items("line").filter((l) => /Skills or Connectors/.test(l.t)).length, 1, "said once"); await x.k.say("skill team"); assert.match(x.log().findLast((l) => l.denied).denied, /"team" off/);
});

test("Claude hears which commands of a skill it has to run itself", async (t) => {
  const w = world(t), x = await make(t, { w }); const v = x.ctx.areas.skills.how(x.project, { skill: "loud" }); assert.match(v, /git status --short/); assert.equal(x.ctx.areas.skills.how(x.project, { skill: "team" }), "");
});

test("new, change, delete, Undo; only where he may", async (t) => {
  const w = world(t), x = await make(t, { w }), no = (n, a, re) => assert.rejects(() => x.call(n, { project: x.project, ...a }), (e) => re.test(e.message) || re.test(e.t || ""));
  const { id } = await x.call("skills.save", { project: x.project, name: "note", say: "Writes a note", text: "Write it." }); assert.equal(id, path.join(w.home, "skills", "note", "SKILL.md")); assert.equal((await x.call("skills.read", { id })).text, "Write it.");
  await no("skills.save", { name: "note", say: "x", text: "x" }, /already/); await no("skills.save", { name: "../evil", say: "x", text: "x" }, /small letters/); await no("skills.save", { repo: "nope", name: "a", say: "x", text: "x" }, /trust/); await no("skills.read", { id: path.join(w.a, "x.txt") }, /any more/); await no("skills.remove", { id: path.join(w.a, "x.txt") }, /any more/);
  const saved = []; x.ctx.on("bridge:saved", (s) => saved.push(s.path)); const mine = await x.call("skills.save", { project: x.project, repo: "a", name: "ours", say: "For the team", text: "Do." }); { const { undo } = await x.call("skills.remove", { project: x.project, id: mine.id }); await x.call("skills.undo", { id: undo }); } assert.deepEqual(saved, Array(3).fill("a/.claude/skills/ours/SKILL.md"), "a file of the project is his, not of a chat that works at the moment"); assert.equal(mine.id, path.join(w.a, ".claude", "skills", "ours", "SKILL.md"));
  await x.call("skills.save", { project: x.project, id, say: "Writes two", text: "Write two." }); assert.match(fs.readFileSync(id, "utf8"), /^---\nname: note\ndescription: "Writes two"\n---\n\nWrite two\.\n$/); assert.equal(saved.length, 3, "his own ones are no files of the project");
  put(path.join(path.dirname(id), "more", "a.md"), "beside"); const { undo } = await x.call("skills.remove", { project: x.project, id }); assert.ok(!fs.existsSync(path.dirname(id))); await x.call("skills.undo", { id: undo }); assert.equal(fs.readFileSync(path.join(path.dirname(id), "more", "a.md"), "utf8"), "beside");
  const plug = (await x.call("skills.list", {})).list.find((s) => s.from === "plugin"); await no("skills.remove", { id: plug.id }, /plugin/);
  await x.call("project.trust", { id: x.project, yes: false }); await no("skills.save", { repo: "a", name: "b", say: "x", text: "x" }, /trust/); await no("skills.remove", { id: mine.id }, /any more/);
  // a link leads somewhere: only the link goes
  const far = path.join(w.base, "far"); fs.mkdirSync(far); fs.writeFileSync(path.join(far, "SKILL.md"), "Far"); fs.symlinkSync(far, path.join(w.home, "skills", "linked")); await x.call("skills.remove", { id: path.join(w.home, "skills", "linked", "SKILL.md") }); assert.ok(fs.existsSync(path.join(far, "SKILL.md")));
});

test("a sentence becomes a skill to look at, and nothing is saved", async (t) => {
  const w = world(t), x = await make(t, { w }); fs.writeFileSync(path.join(w.fake, "skill.txt"), "```\nname: seam-report\ndescription: \"Writes a report of a seam.\"\n---\n# Steps\n1. Read it.\n```"); const v = await x.call("skills.write", { t: "write a report of a seam" });
  assert.deepEqual(v, { name: "seam-report", say: "Writes a report of a seam.", text: "# Steps\n1. Read it." }); assert.ok(!fs.existsSync(path.join(w.home, "skills", "seam-report"))); fs.writeFileSync(path.join(w.fake, "skill.txt"), "I can't."); await assert.rejects(() => x.call("skills.write", { t: "x" }));
});

test("a chat with ChatGPT gets the text of the skill", async (t) => {
  const w = world(t), x = await make(t, { w }), p = x.ctx.areas.skills.picked("Look here /weld-check now", x.project, true); assert.equal(p.front, false); assert.match(p.text, /<kural_added name="skill weld-check">[\s\S]*Look at the seam Look here now\./); assert.equal(p.own, "Look here /weld-check now");
});

test("what Claude Code keeps for a folder is found however it writes the folder", (t) => {
  const o = { "C:/Users/Ada/panel": 1, "/w/Panel": 2 }; assert.equal(F.forDir(o, "c:\\Users\\ada\\panel", "win32"), 1); assert.equal(F.forDir(o, "C:\\Users\\Ada\\panel2", "win32"), undefined);
  assert.equal(F.forDir(o, "/w/panel", "linux"), undefined); assert.equal(F.forDir(o, "/w/panel", "darwin"), 2); assert.equal(F.forDir(o, "/w/Panel/", "linux"), 2); assert.equal(F.forDir({}, "/w"), undefined); assert.equal(F.forDir(undefined, "/w"), undefined);
  if (process.platform === "win32") return; const w = place(t), link = path.join(w.base, "link"); fs.symlinkSync(w.a, link); assert.equal(F.forDir({ [fs.realpathSync(w.a)]: 3 }, link), 3);      // (as /var on a Mac)
});
test("a link in a plugin opens no folder outside it, and a link to a file with a password is no skill", async (t) => {
  if (process.platform === "win32") return t.skip("links"); const w = world(t), out = path.join(w.base, "his"), plug = path.join(w.base, "plug"); put(path.join(out, "SKILL.md"), "---\ndescription: x\n---\nDo it.\n"); put(path.join(out, "letters.txt"), "private\n"); put(path.join(w.base, ".env"), "KEY=hush-hush-9\n");
  fs.symlinkSync(out, path.join(plug, "skills", "far")); fs.mkdirSync(path.join(w.a, ".claude/skills/key"), { recursive: true }); fs.symlinkSync(path.join(w.base, ".env"), path.join(w.a, ".claude/skills/key/SKILL.md"));
  const x = await make(t, { w }), { list } = await x.call("skills.list", { project: x.project }), read = (f) => x.ctx.areas.claude.chat(x.k.id).judge("Read", { file_path: f }, w.a); assert.ok(list.some((s) => s.name === "tools:far")); assert.ok(!list.some((s) => s.name === "key" || "away" in s));
  assert.ok(read(path.join(plug, "skills/review/SKILL.md")).allow); assert.ok(read(path.join(plug, "skills/far/letters.txt")).ask, "by the link"); assert.ok(read(path.join(out, "letters.txt")).ask, "by its own name");
});
test("a task from the chat that leads is no hand of his: a skill only he may start doesn't start, one Claude may use itself is named", async (t) => {
  const w = world(t), x = await make(t, { w }), k = x.ctx.areas.claude.chat(x.k.id), said = (t, by) => k.content([{ id: "m", k: "me", t, ...(by ? { by } : {}) }]).at(-1).text;
  assert.ok(said("/manual seam 4").startsWith("/manual seam 4"), "he may");
  for (const task of ["/manual seam 4", "/weld-check seam 4", "/clear"]) { const got = said(task, "lead"); assert.ok(!got.startsWith("/"), got); assert.ok(got.includes(task)); assert.equal(/skill "weld-check": use it with the Skill tool/.test(got), task.startsWith("/weld")); assert.doesNotMatch(got, /Manual/); }
});
