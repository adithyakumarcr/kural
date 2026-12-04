// The Explorer's views go back to the Explorer once, for people whose views the removed Projects bar had moved into its own
// container (lib/explorer/home.js), with a stand-in for vscode.commands and globalState.
const assert = require("assert");
const { bringExplorerHome, EXPLORER, VIEWS, OLD_KEYS } = require("../extension/lib/explorer/home");

let failed = 0;
const check = async (name, fn) => { try { await fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.message); } };

function stand(values = {}, { moveViews = true, fail = [] } = {}) {
  const store = new Map(Object.entries(values)), calls = [];
  return {
    calls, store,
    state: { get: (k) => store.get(k), update: async (k, v) => { if (v === undefined) store.delete(k); else store.set(k, v); } },
    commands: {
      getCommands: async () => (moveViews ? ["vscode.moveViews"] : []),
      executeCommand: async (id, arg) => { if (fail.includes(arg.viewIds[0])) throw new Error("no such view"); calls.push([id, arg]); },
    },
  };
}

(async () => {
  await check("nothing moved before: nothing to do, nothing asked", async () => {
    const s = stand();
    assert.deepStrictEqual(await bringExplorerHome(s), { moved: [] });
    assert.strictEqual(s.calls.length, 0);
  });
  await check("the views the Projects bar moved go back to the Explorer, then the old keys are gone", async () => {
    const s = stand({ [OLD_KEYS[1]]: ["workbench.explorer.fileView", "npm", "outline"], [OLD_KEYS[2]]: ["outline"] });
    const r = await bringExplorerHome(s);
    assert.deepStrictEqual(r.moved, ["workbench.explorer.fileView", "outline", "npm"]);
    assert.ok(s.calls.every(([id, a]) => id === "vscode.moveViews" && a.destinationId === EXPLORER && a.viewIds.length === 1));
    assert.ok(OLD_KEYS.every((k) => s.store.get(k) === undefined));
    assert.deepStrictEqual(await bringExplorerHome(s), { moved: [] }, "only once");
  });
  await check("the oldest key (the first four views moved together) counts too", async () => {
    const s = stand({ [OLD_KEYS[0]]: true });
    assert.deepStrictEqual((await bringExplorerHome(s)).moved, VIEWS.slice(0, 4));
  });
  await check("a view that can't move is logged and the rest still go", async () => {
    const lines = [], s = stand({ [OLD_KEYS[1]]: VIEWS }, { fail: ["timeline"] });
    const r = await bringExplorerHome({ ...s, log: (t) => lines.push(t) });
    assert.ok(!r.moved.includes("timeline") && r.moved.length === VIEWS.length - 1);
    assert.ok(lines.some((l) => /timeline/.test(l)));
  });
  await check("a VS Code without vscode.moveViews: nothing changes, the keys stay for later", async () => {
    const s = stand({ [OLD_KEYS[1]]: VIEWS }, { moveViews: false });
    assert.ok((await bringExplorerHome(s)).missing);
    assert.deepStrictEqual(s.store.get(OLD_KEYS[1]), VIEWS);
  });
  console.log(failed ? `\n${failed} failed` : "\nall ok");
  process.exit(failed ? 1 : 0);
})();
