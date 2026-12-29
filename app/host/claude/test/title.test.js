const test = require("node:test"), assert = require("node:assert"), { calm } = require("../title");
test("a title is a sentence, not a headline; names and German nouns stay", () => {
  assert.equal(calm("Gas Flow Before Arc Start", "how long does the gas flow?"), "Gas flow before arc start"); assert.equal(calm("Twelve Poems, Twelve Agents", "take 12 agents and write poems"), "Twelve poems, twelve agents");
  assert.equal(calm("Fix PLC Login In main.py For Siemens", "fix the login for Siemens in main.py"), "Fix PLC login in main.py for Siemens"); assert.equal(calm("Add tests for Docker Compose", "x"), "Add tests for Docker Compose");
  assert.equal(calm("Pause Knopf Im Bedienfeld", "bau einen pause knopf in das bedienfeld"), "Pause Knopf Im Bedienfeld"); assert.equal(calm("", ""), ""); assert.equal(calm("Weld", ""), "Weld");
});
