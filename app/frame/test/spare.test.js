const test = require("node:test"), assert = require("node:assert/strict"), spare = require("../spare"), MIN = 60000;
test("hidden projects: three stay for two hours, then only the one he left last", () => {
  const go = (left, shown) => { let n = left.length + (shown ? 1 : 0); const out = []; for (const m of left.filter((m) => m > 30).sort((a, b) => b - a)) { if (!spare({ seen: 1e9 - m * MIN }, n, shown, 30 * MIN, 1e9)) break; out.push(m); n--; } return out; };
  assert.deepEqual(go([5, 10, 20, 25], true), []); assert.deepEqual(go([40, 50, 60, 70], true), [70, 60]); assert.deepEqual(go([40, 50], true), []); assert.deepEqual(go([125, 130, 500], true), [500, 130]); assert.deepEqual(go([40, 130, 500], true), [500, 130]); assert.deepEqual(go([125], true), []); assert.deepEqual(go([125, 130], false), [130]); assert.deepEqual(go([125], false), []);
});
test("a hidden project that answers late may still go; one that says nothing stays, and nothing listens for it for ever", async () => {
  const { EventEmitter } = require("events"), wc = (say) => { const ipc = new EventEmitter(); return { ipc, send: () => say(ipc) }; }, late = (v, ms) => wc((ipc) => setTimeout(() => ipc.emit("vscode:kuralBusy", {}, v), ms));
  for (const [w, is] of [[late(false, 60), false], [late(true, 5), true], [wc(() => {}), true]]) { assert.equal(await spare.busy(w, 300), is); assert.equal(w.ipc.listenerCount("vscode:kuralBusy"), 0); }
});
