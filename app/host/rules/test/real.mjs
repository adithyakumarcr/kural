// Are rules followed? Six short requests to the real Claude Code with Haiku, in a throwaway folder. Not part of the tests: it needs a login
// and uses a little of the plan. node app/host/rules/test/real.mjs   (KURAL_REAL: where the folder goes. Below /tmp/claude-* Claude reads no CLAUDE.md)
import { createRequire } from "node:module"; import fs from "node:fs"; import os from "node:os"; import path from "node:path"; import { execFileSync } from "node:child_process"; import assert from "node:assert/strict";
const require = createRequire(import.meta.url), { createHost } = require("../../host"), wait = (ms) => new Promise((r) => setTimeout(r, ms));
const base = fs.realpathSync(fs.mkdtempSync(path.join(process.env.KURAL_REAL || os.tmpdir(), "kural-rules-"))), [a, b] = ["cell-api", "cell-panel"].map((n) => path.join(base, n)); for (const d of [a, b]) { fs.mkdirSync(d); execFileSync("git", ["init", "-q", d]); }
fs.writeFileSync(path.join(a, "gas.py"), "gas = 0\n"); fs.writeFileSync(path.join(b, "CLAUDE.md"), "The code word of the panel is Otter.\n");
const open = () => createHost({ data: path.join(base, "data"), log: (l) => console.log("  log:", l), options: { claude: {} } }), call = (n, x) => h.handlers[n](x);
let h = await open(), id, project; const c = () => h.ctx.chats.get(id), last = (k) => c().items.findLast((i) => i.k === k);
const until = async (f, what) => { const t0 = Date.now(); while (!f()) { if (Date.now() - t0 > 90000) throw new Error(`waited too long for ${what}`); await wait(30); } };
const say = async (text) => { await call("chat.send", { id, text }); await until(() => c().status === "idle", "the end"); const t = last("ans")?.t || ""; console.log(`> ${text}\n< ${t.replace(/\s+/g, " ").slice(0, 260)}   [${(last("me").rules || []).join(" / ")}]`); return t; };
try {
  await until(() => h.ctx.S.claude.state !== "look", "the check"); project = (await call("project.add", { folders: [a, b], name: "rules" })).id; await call("project.trust", { id: project, yes: true });
  const rule = call("rules.add", { project, t: "End every answer with the word KIWI." }).id; ({ id } = await call("chat.new", { project })); await call("chat.set", { id, set: { model: "haiku" } });
  let t = await say("Without tools, one short sentence: what is the code word of the panel?"); assert.match(t, /Otter/i, "CLAUDE.md of the second folder"); assert.match(t, /KIWI/, "from the start");
  call("rules.set", { project, id: rule, set: { t: "End every answer with the word MANGO." } }); t = await say("One short sentence: what is 2 + 2?"); assert.match(t, /MANGO/, "changed in the middle"); assert.ok(!/KIWI/.test(t));
  // Kural is closed and opened: the conversation goes on. A rule came with a pull meanwhile: it waits for his yes
  await h.close(); fs.mkdirSync(path.join(a, ".kural/rules"), { recursive: true }); fs.writeFileSync(path.join(a, ".kural/rules/hello.md"), "Begin every answer with the word AHOY.\n"); h = await open(); await until(() => h.ctx.S.claude.state !== "look", "the check");
  t = await say("One short sentence: what is 3 + 3?"); assert.match(t, /MANGO/, "after a restart"); assert.ok(!/AHOY/.test(t), "not before he has seen it");
  const r = call("rules.list", { project }).list.find((x) => x.state); call("rules.seen", { project, list: [{ id: r.id, sum: r.sum }], use: true }); t = await say("One short sentence: what is 4 + 4?"); assert.match(t, /AHOY[^]*MANGO/, "both, once he said yes");
  call("rules.remove", { project, id: rule }); t = await say("One short sentence: what is 5 + 5?"); assert.ok(!/MANGO/.test(t), "removed"); assert.match(t, /AHOY/);
  await say("I had to tell you before, and again now: in this project always write numbers as words, never as digits. What is 6 + 6?"); console.log("  the question:", JSON.stringify(last("rule") || "none"));
  console.log("all good");
} catch (e) { console.log("FAILED", e.message); process.exitCode = 1; } finally { await h.close(); fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 }); }
process.exit();
