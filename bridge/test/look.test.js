// The look in a workbench: always Kural's theme.
const test = require("node:test"), assert = require("node:assert/strict"), Module = require("module");
const user = {}, workspace = {};
const vscode = { ConfigurationTarget: { Global: 1, Workspace: 2 }, ColorThemeKind: { Light: 1, Dark: 2 }, window: { activeColorTheme: { kind: 2 } },
  workspace: { getConfiguration: () => ({ inspect: (k) => ({ globalValue: user[k], workspaceValue: workspace[k] }), update: async (k, v, t) => { const at = t === 1 ? user : workspace; if (v === undefined) delete at[k]; else at[k] = v; } }) } };
const load = Module._load; Module._load = function (n, ...a) { return n === "vscode" ? vscode : load.call(this, n, ...a); };
const state = () => { const m = new Map(); return { get: (k, d) => (m.has(k) ? m.get(k) : d), update: async (k, v) => void m.set(k, v) }; };

test("Kural's theme, also after another was picked", async () => {
  let changed = () => {}; vscode.workspace.onDidChangeConfiguration = (f) => ((changed = f), { dispose() {} });
  const look = require("../look")({ globalState: state(), workspaceState: state() }).messages.look, base = { mode: "dark", colors: { dark: { "editor.background": "#111111" }, light: {} } };
  user["workbench.colorTheme"] = "Abyss"; user["workbench.preferredDarkColorTheme"] = "Abyss";      // a theme chosen before is reset
  await look(base);
  assert.equal(user["workbench.colorTheme"], "Kural Dark"); assert.equal(user["workbench.preferredDarkColorTheme"], undefined); assert.ok(user["workbench.colorCustomizations"]["[Kural Dark]"]);
  // one he picks in VS Code is set back
  user["workbench.colorTheme"] = "Red"; changed({ affectsConfiguration: (k) => k === "workbench.colorTheme" }); await new Promise((r) => setTimeout(r, 10)); assert.equal(user["workbench.colorTheme"], "Kural Dark");
  assert.deepEqual(workspace, {});      // the project's own file is not touched from here
});
