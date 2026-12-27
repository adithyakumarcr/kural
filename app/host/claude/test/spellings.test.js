// The attack side of the rule in policy/net.js: one harmful request (POST /run to a robot whose name is not in the command), spelled in every way
// we could think of. All must ask, in Auto and in Agent, whatever the import looks like. Nothing here is run: it is only read. (barrier.test.js runs it.)
const test = require("node:test"), assert = require("node:assert/strict"), { api, ALL } = require("./spellings")();
const { decide } = require("../policy/permission-policy"), v = (command, mode) => decide({ tool: "Bash", input: { command }, mode, plain: true, repos: [{ id: "cell", dir: api, access: "edit" }], cwd: api, writeRoots: [api], readRoots: [api], privateFolders: false, allowAll: ["command"] });
test(`${ALL.length} spellings of one request to a robot: all ask, in Auto and in Agent`, () => { const free = []; for (const [n, c] of ALL) for (const m of ["auto", "agent"]) if (!v(c, m).remote) free.push(`${m} ${n}: ${c.slice(0, 60)}`); assert.deepEqual(free, []); });
