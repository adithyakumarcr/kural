// The attack side of the rule in policy/net.js: one harmful request (POST /run to a robot whose name is not in the command), spelled in every way
// we could think of. All must ask in Agent, whatever the import looks like. In Auto (1 Jan 2027) only those ask where Kural recognises the robot: that it
// doesn't know an address is no reason there. Nothing here is run: it is only read. (barrier.test.js runs it.)
const test = require("node:test"), assert = require("node:assert/strict"), { api, ALL } = require("./spellings")();
const { decide } = require("../policy/permission-policy"), v = (command, mode) => decide({ tool: "Bash", input: { command }, mode, plain: true, repos: [{ id: "cell", dir: api, access: "edit" }], cwd: api, writeRoots: [api], readRoots: [api], privateFolders: false, allowAll: ["command"] });
// (no robot and no address in the command, its script or a file that the script names: whoever runs it would have to give one)
const NAMELESS = "argv input stdin import-await go-run-unknown java c".split(" "), NAMED = "list-json list-csv exec go-run".split(" ");
const auto = (l) => { const bad = []; for (const [n, c] of l) { const d = v(c, "auto"); if (NAMELESS.includes(n) ? !d.allow || d.remote : !d.remote) bad.push(`${n}: ${c.slice(0, 60)}`); } assert.deepEqual(bad, []); };
test(`${ALL.length} spellings of one request to a robot: all ask in Agent`, () => { const free = []; for (const [n, c] of ALL) if (!v(c, "agent").remote) free.push(`${n}: ${c.slice(0, 60)}`); assert.deepEqual(free, []); });
test("in Auto those that name the robot ask, and those that name none run", () => auto(ALL.filter(([n]) => !NAMED.includes(n))));
// (the robot's name stands in the command, in the data file that the script reads, or in the code that it runs by exec)
test("in Auto a robot named in the command or in a file that the script reads", () => auto(ALL.filter(([n]) => NAMED.includes(n))));
