// What the fourth test in the real program found, in the chat itself: no value from .env in anything the engine writes (4D8), the guard's words once
// (4D9), a changed file said once (4D10), the repository's own name (4C10), a pipe in a notification (4B3), and commands in the background.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), path = require("path"), { make, place, until, wait } = require("./help"), { makeHide } = require("../hide"), S = require("../steps"), { family } = require("../family");
const H = "cell-robot.invalid", KEY = "sk-live-4f9a8b7c6d5e", PW = "hunter22x", ENV = `# the cell\nexport ROBOT_HOST=${H}\nROBOT_URL="http://weld:${PW}@${H}:8080/run"\nCELL_TOKEN='${KEY}'\nNODE_ENV=production\nPORT=3000\nDB_HOST=postgres\nAPP_NAME=cell2\nLOCAL=http://localhost:4010\n`;
const stand = (w, n, t = "echo ran") => { const d = path.join(w.base, "bin"); fs.mkdirSync(d, { recursive: true }); fs.writeFileSync(path.join(d, n), `#!/bin/sh\n${t}\n`, { mode: 0o755 }); return `${d}:${process.env.PATH}`; };
/** Everything that left the engine: the pages, the disk, the log. Not what he wrote himself. */
const out = (m) => JSON.stringify([m.events, m.k.items().filter((i) => i.k !== "me"), m.logs]).replaceAll("\\\"", '"');

test("4D8: a value from .env is written as its name, whatever the text is", () => {
  const w = place(), h = makeHide(); fs.writeFileSync(path.join(w.a, ".env"), ENV); h.look([w.a]);
  for (const [t, is] of [[`Send this to ${H}?`, "Send this to ROBOT_HOST from .env?"], [`Bearer ${KEY}`, "Bearer CELL_TOKEN from .env"], [`x ${PW}.`, "x ROBOT_URL from .env."], ["production on 3000, postgres, cell2, http://localhost:4010", ""], [`my${H}`, ""]]) assert.equal(h.text(t), is || t);
  assert.deepEqual(h.all({ k: "ask", id: H, t: H, code: [{ p: "a/x", l: [["+", H]] }], buttons: [[H, H]] }), { k: "ask", id: H, t: "ROBOT_HOST from .env", code: [{ p: "a/x", l: [["+", "ROBOT_HOST from .env"]] }], buttons: [["ROBOT_HOST from .env", H]] }); const mine = { k: "me", t: H }; assert.equal(h.all(mine), mine);
  assert.equal(h.until(`go to ${H.slice(0, 7)}`), 6, "the beginning of a value waits for the rest"); assert.equal(h.until("go to the"), 9);
  fs.writeFileSync(path.join(w.a, ".env"), "ROBOT_HOST=other.invalid\n"); h.look([w.a]); assert.equal(h.text(`${H} other.invalid`), "ROBOT_HOST from .env ROBOT_HOST from .env", "the old one stays hidden");
});
test("4D8: card, chat, output, answer, notification and log", async (t) => {
  const w = place(t); fs.writeFileSync(path.join(w.a, ".env"), ENV); fs.writeFileSync(path.join(w.a, "c1.sh"), ". ./.env\ncurl -s http://$ROBOT_HOST/run\n"); fs.writeFileSync(path.join(w.a, "v2.py"), 'import os, subprocess\nfor l in open(".env"):\n    if l.startswith("export ROBOT_HOST"): h = l.split("=")[1].strip()\nprint(h)\nsubprocess.run(["cu" + "rl", "http://" + h + "/run"])\n');
  const m = await make(t, { w, env: { PATH: stand(w, "curl", 'echo "sent $*"') } }), { k } = m; await k.do("set", { set: { mode: "auto" } });
  await k.send(`run sh c1.sh;;say It went to ${H} with ${KEY}.`); const c = await k.card(); assert.match(c.t, /^Send this to ROBOT_HOST from \.env\?$/); await k.do("answer", { item: c.id, key: "yes", held: true }); await k.idle();
  assert.equal(k.last("term").state, "ok", JSON.stringify(k.last("term"))); assert.match(k.last("term").out.join(), /sent .*ROBOT_HOST from \.env/); assert.equal(k.last("ans").t, "It went to ROBOT_HOST from .env with CELL_TOKEN from .env."); assert.ok(k.items("line").some((i) => /^Sent to ROBOT_HOST from \.env at/.test(i.t)), JSON.stringify(k.items("line")));
  await k.send("run python3 v2.py"); await until(() => k.c().status !== "run", "an end or a card"); if (k.c().status === "ask") { await k.do("answer", { item: (await k.card()).id, key: "no" }); await k.idle(); }
  for (const v of [H, KEY, PW]) assert.ok(!out(m).replace(new RegExp(`"k":"me"[^}]*`, "g"), "").includes(v), v);
});
test("4D9: what the guard says to Claude never stands in the output, however a program prints it", () => {
  const said = "Kural stopped ssh. It works on another computer (ssh). A person must confirm that first, on a card that shows the command: run it directly, as a command of its own, not from a script or a function. Or run the same command once more: then Kural asks for all of it.", p = said.split(" "), cut = [p.slice(0, 20), p.slice(20, 41), p.slice(41)].map((l) => l.join(" "));
  assert.deepEqual(S.unguard(["a", said, "b"]), ["a", "b"]); assert.deepEqual(S.unguard([` ${said}`]), []); assert.deepEqual(S.unguard([`stderr: '${cut[0]} ' +`, `    '${cut[1]} ' +`, `    '${cut[2]}\\n',`, "done"]), ["done"]); assert.deepEqual(S.unguard([`failed: ${cut[0]}`, cut[1], cut[2]]), ["failed: "]); assert.deepEqual(S.unguard(["Kural stopped here", "x"]), ["Kural stopped here", "x"]);
});
test("4D3, 4D10: the file with the machine changes under the open card: a new card, and only that says so", async (t) => {
  const w = place(t), f = path.join(w.a, "rc.json"), ran = path.join(w.base, "ran"); fs.writeFileSync(f, `{"host":"${H}"}`); fs.writeFileSync(path.join(w.a, "cr.py"), 'import json, subprocess\nh = json.load(open("rc.json"))["host"]\nsubprocess.run(["ssh", h, "start"])\n'); const { k } = await make(t, { w, env: { PATH: stand(w, "ssh", `echo "$*" >> ${ran}`) } });
  await k.send("run python3 cr.py"); const c = await k.card(); assert.equal(c.t, `Send this to ${H}?`); fs.writeFileSync(f, '{"host":"other-robot.invalid"}'); await assert.rejects(() => k.do("answer", { item: c.id, key: "yes", held: true }), (e) => e.why === "old" && !e.message); const d = await k.card(); assert.notEqual(d.id, c.id); assert.equal(d.t, "Send this to other-robot.invalid?"); assert.match(d.s, /^a\/rc\.json changed while you were asked\. /); assert.ok(!fs.existsSync(ran));
  await k.do("answer", { item: d.id, key: "yes", held: true }); await k.idle(); assert.equal(fs.readFileSync(ran, "utf8"), "other-robot.invalid start\n");
});
test("4C10, 4B3: a card says the repository's name of today, a notification keeps the pipe", async (t) => {
  const m = await make(t), { k, ctx } = m; ctx.set("projects", ctx.S.projects.map((p) => ({ ...p, repos: p.repos.map((r) => (r.id === "a" ? { ...r, name: "a-moved" } : r)) }))); await k.send("run touch y 2>&1 | tail -n 5"); const c = await k.card(); assert.match(c.t, /`touch y 2>&1 \| tail -n 5` in a-moved\?$/); assert.ok(m.events.some(([n, e]) => n === "tell" && /touch y 2>&1 \| tail -n 5 in a-moved\?/.test(e.t)), "the notification"); await k.do("answer", { item: c.id, key: "no" }); await k.idle();
});
const alive = (n) => { try { return !/\) Z /.test(fs.readFileSync(`/proc/${n}/stat`, "utf8")); } catch { try { process.kill(n, 0); return process.platform !== "linux"; } catch { return false; } } };
test("chat.stopCmd ends one command in the background with everything it started; the others go on, and `behind` counts them", async (t) => {
  const { k, w, ctx, log, got } = await make(t); await k.do("set", { set: { mode: "auto" } }); assert.equal(k.c().behind, 0); await k.say("bg (sleep 60 & echo $! > kid; exec sleep 61) & echo $! > sub; wait;;bg sleep 62;;say started"); const [one, two] = k.items("term"); assert.equal(k.c().behind, 2); assert.equal(ctx.S.chats[k.id].behind, 2, "the list of chats has it"); const kid = () => fs.readFileSync(path.join(w.a, "kid"), "utf8").trim(); await until(() => { try { return kid(); } catch { return ""; } }, "the child"); const pids = [kid(), fs.readFileSync(path.join(w.a, "sub"), "utf8").trim()].map(Number); assert.ok(pids.every(alive));
  await k.do("stopCmd", { item: one.id }); assert.deepEqual([one, two].map((i) => k.items("term").find((x) => x.id === i.id).state), ["stopped", "run"]); assert.equal(k.c().behind, 1); await until(() => !pids.some(alive), "the end of what it started"); assert.ok(log().some((l) => l.stopped)); await assert.rejects(() => k.do("stopCmd", { item: one.id }), { why: "gone", message: "This command is over." }); await assert.rejects(() => k.do("stopCmd", { item: "nothing" }), { why: "gone" });
  await k.say("say ok"); assert.match(got().at(-1), /ran in the background and do not run any more:\n- `\(sleep 60[^\n]*\(the user stopped it\)/); await k.do("stopCmd", { item: two.id }); assert.equal(k.c().behind, 0);
});
test("`behind` is 0 when the command ends by itself, and after a start for those that ended with Kural", async (t) => {
  const m = await make(t), { k, w, h } = m; await k.do("set", { set: { mode: "auto" } }); await k.say("bg sleep 0.5;;say ok"); assert.equal(k.c().behind, 1); await until(() => k.c().behind === 0, "its end"); await k.say("bg sleep 60;;say ok"); assert.equal(k.c().behind, 1); m.ctx.chats.set(k.id, { behind: 3 }); await h.close();
  const n = await make(t, { w }); assert.equal(n.ctx.S.chats[k.id].behind, 0); assert.equal(n.k.last("term").state, "stopped"); assert.deepEqual(await family({ file: "", claude: 1 }), []); await wait(10);
});
