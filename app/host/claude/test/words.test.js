// How much Kural says to an AI before the person has said anything: every chat pays for it. It doubled once without anybody seeing it.
const test = require("node:test"), assert = require("node:assert/strict"), P = require("../prompt"), S = require("../../roles/speak"), { OFFER } = require("../../rules/chat"), R = require("../../rules/core"), READY = require("../../roles/ready"), AGENTS = require("../policy/agents").TOOLS, PAGES = require("../../browser/tools").TOOLS;
const roles = Object.values(READY).flat().filter((r) => r?.does && r.instructions);
test("what every chat begins with stays short: a new paragraph takes the place of another", () => {
  assert.ok(roles.length >= 6); const said = [P.SYSTEM, P.agents([{ id: "opus", name: "Opus 5.5" }, { id: "haiku", name: "Haiku 5.5" }], roles), P.BROWSER, OFFER].join("\n\n"), tools = JSON.stringify([...AGENTS, ...PAGES]); assert.ok(said.length < 8600, `${said.length} letters`); assert.ok(tools.length < 8300 /* 1300 more for the conversation of agents, thirteenth round 16 */, `${tools.length} letters of tools`);
});
test("no longer sentence stands there twice", () => {
  const all = [P.SYSTEM, P.agents([], roles), P.BROWSER, OFFER, R.always([{ id: "a", t: "Use pytest", name: "a", when: "always", globs: [] }]), S.text({ name: "Critic", instructions: "Look." })].join("\n"), l = all.split(/(?<=[.:;])\s+|\n/).map((x) => x.trim()).filter((x) => x.length > 40); assert.deepEqual(l.filter((x, i) => l.indexOf(x) !== i), []);
});
test("a role and a rule that say different things: who counts for what is said", () => {
  assert.match(S.text({ name: "Shop floor", instructions: "Always answer in German." }), /On how to answer \(language, length, tone, form\) it counts more than .* a rule of the user.*In everything else their rules count/);
});
test("a summary keeps the two words the page draws apart, and its sentences are in the user's language", () => {
  const l = P.SYSTEM.split("\n"), at = l.findIndex((x) => x.includes("**In short:** ...")); assert.match(l[at], /these two words in every language/); assert.match(l[at + 1], /user's language, headings and those sentences too/);      // Claude wrote them in English in a German answer, or "Kurz gesagt:", which is no summary for the page
});
