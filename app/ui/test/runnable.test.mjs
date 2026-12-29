// Which pieces of code get a Run, and what it sends.
import test from "node:test"; import assert from "node:assert/strict"; import { runnable as r } from "../src/core/runnable.js";
test("commands, with and without a language", () => {
  assert.equal(r("git switch feat/DEV-1337-robot-joint-settings\ngit stash pop", ""), "git switch feat/DEV-1337-robot-joint-settings\ngit stash pop"); assert.equal(r("mytool --x", "bash"), "mytool --x"); assert.equal(r("npm ci && \\\n  npm test", "text"), "npm ci && \\\n  npm test"); assert.equal(r("sudo apt install git\n", ""), "sudo apt install git");
});
test("no command: a log, a text, another language, nothing", () => { for (const [c, l] of [["Updating 9b28..5f57\nerror: x", ""], ["git is a program", "python"], ["git status\nOn branch main", ""], ["", "bash"], ["# only words", "bash"], ["ls\x1b[A", "bash"], ["print(1)", ""]]) assert.equal(r(c, l), "", c); });
test("a prompt and what was said below it", () => assert.equal(r("$ git status\nOn branch main\n$ ls \\\n  -la\ntotal 3", "console"), "git status\nls \\\n  -la"));
test("notes are left out where they can't be part of a text", () => { assert.equal(r("# first\ngit fetch   # get it\n\ngit pull", "bash"), "git fetch\ngit pull"); assert.equal(r("# say it\necho \"a # b\"", "sh"), "echo \"a # b\""); assert.equal(r("cat > a <<'E'\n# title\n\nx\nE", "bash"), "cat > a <<'E'\n# title\n\nx\nE"); });
