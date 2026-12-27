// What Ask may read: only inside the project's folders, never a secret file, also through a link; and only reading.
const test = require("node:test"), assert = require("node:assert/strict"), fs = require("fs"), os = require("os"), path = require("path");
const { refuse } = require("../find");

test("only reading, inside the project, no secret files", () => {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "kural-f-"))), other = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), "kural-o-")));
  for (const f of ["a.js", ".env", "server.pem"]) fs.writeFileSync(path.join(dir, f), "x");
  fs.writeFileSync(path.join(other, "b.js"), "x"); fs.symlinkSync(path.join(other, "b.js"), path.join(dir, "out.js")); fs.symlinkSync(path.join(dir, ".env"), path.join(dir, "notes.txt"));
  const may = (tool, input) => !refuse(tool, input, [dir], dir);
  assert.ok(may("Read", { file_path: path.join(dir, "a.js") })); assert.ok(may("Read", { file_path: "a.js" }));
  assert.ok(may("Grep", { pattern: "x" })); assert.ok(may("Glob", { pattern: "**/*.js" }));
  for (const f of [".env", "server.pem", "notes.txt", "out.js", "../x", "/etc/passwd", "~/.ssh/id_rsa", path.join(other, "b.js"), ".git/config"]) assert.ok(!may("Read", { file_path: f }), f);
  assert.ok(!may("Grep", { pattern: "x", path: ".env" })); assert.ok(!may("Grep", { pattern: "x", path: other }));
  assert.ok(!may("Glob", { pattern: "/etc/*" })); assert.ok(!may("Glob", { pattern: "../*" }));
  for (const tool of ["Bash", "Write", "Edit", "WebFetch", "Task", "mcp__x__y"]) assert.ok(!may(tool, { file_path: "a.js", command: "ls" }), tool);
});
test("asked about its keys, it names the ones of this computer", () => { const about = require("../about"); assert.match(about("linux"), /Ctrl\+Space or Ctrl\+P: this/); assert.match(about("win32"), /Ctrl\+Alt\+N new chat/); const mac = about("darwin"); assert.ok(!/Ctrl|\bAlt/.test(mac)); assert.match(mac, /Cmd\+P: this/); assert.match(mac, /Cmd\+Option\+N new chat/); assert.ok(!/Cmd\+Space/.test(mac)); });
