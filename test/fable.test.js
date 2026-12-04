// Claude's Fable in the model menu (Adithya, 28 Oct 2026: "allow also Fable to the list, but the model router never uses
// Fable"). With the chat's REAL model list (lib/chat/index.js MODELS, routerModels) and the REAL router policy:
//   * Fable is in the list, first (the most capable; Claude Code's own alias "fable", checked in Claude Code 2.1.308), the
//     default-model setting offers it, a chat runs it with Claude Code, parallel agents may use it when you pick it;
//   * Auto never picks it: not eligible, not chosen in any profile or for any task size (also when the chat is on Fable
//     already, or nothing else is left), and switching near a limit never moves a chat to it.
const assert = require("assert"), path = require("path"), Module = require("module");

const load = Module._load;
const config = { get: (_, d) => d };
const vscode = { workspace: { isTrusted: true, workspaceFolders: [], textDocuments: [], getConfiguration: () => config }, Uri: { file: (p) => ({ fsPath: p }) } };
const proxy = new Proxy(vscode, { get: (o, k) => o[k] || new Proxy(function () {}, { get: () => () => {} }) });
Module._load = function (r, ...args) { return r === "vscode" ? proxy : load.call(this, r, ...args); };
const { ChatView, MODELS } = require("../extension/lib/chat");
const brain = require("../extension/lib/ai");
const { eligible, select, PROFILES, COMPLEXITIES } = require("../extension/lib/router/policy");
const usageSwitch = require("../extension/lib/ai/usage-switch");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.message); } };

// The models Auto chooses from, as the chat gives them to the router (Claude set up, and ChatGPT (Codex) with two models)
function routerModels() {
  const chat = Object.create(ChatView.prototype);
  Object.assign(chat, { routerLocalList: [], localDefault: () => null, localReady: new Map(),
    cliInfo: () => [{ id: "codex", label: "ChatGPT (Codex)", short: "Codex", ready: true, models: [
      { id: "gpt-6-sol", label: "GPT-6 Sol", description: "Frontier model for complex tasks" },
      { id: "gpt-6-luna", label: "GPT-6 Luna", description: "Fast and affordable model for easier tasks" }] }] });
  return chat.routerModels().map((m) => (m.providerId === "claude" ? { ...m, ready: true } : m));
}

check("Fable is in the model list, first (the most capable), and only ever your own pick", () => {
  assert.deepStrictEqual(MODELS.map((m) => m.id), ["fable", "opus", "sonnet", "haiku"]);
  const fable = MODELS[0];
  assert.strictEqual(fable.label, "Fable");
  assert.strictEqual(fable.manualOnly, true);
  assert.ok(MODELS.slice(1).every((m) => !m.manualOnly), "Opus, Sonnet and Haiku stay Auto's to pick");
  assert.notStrictEqual(MODELS[1].hint, fable.hint, "Opus isn't called 'most capable' next to Fable");
});

check("the default-model setting offers Fable; Claude Code runs it (Kural passes Claude Code's own alias)", () => {
  const pkg = require(path.join(__dirname, "..", "extension", "package.json"));
  assert.ok(pkg.contributes.configuration.properties["kural.chat.model"].enum.includes("fable"));
  assert.strictEqual(brain.providerOf("fable").id, "claude");
  assert.strictEqual(brain.engineOf("fable"), "claude");
});

check("the router gets Fable from the chat, marked, and never finds it eligible", () => {
  const models = routerModels();
  const fable = models.find((m) => m.id === "fable");
  assert.ok(fable && fable.manualOnly && fable.ready, "Fable is there, set up, and marked");
  const ids = eligible(models, {}).map((m) => m.id);
  assert.ok(!ids.includes("fable"), ids.join(", "));
  assert.ok(ids.includes("opus") && ids.includes("sonnet") && ids.includes("haiku"), "the other Claude models still are");
  assert.ok(!eligible(models, { provider: "claude" }).some((m) => m.id === "fable"), "also when Auto stays on Claude");
});

check("Auto never picks Fable: any profile, any task size, any kind of task", () => {
  const models = routerModels();
  for (const profile of Object.keys(PROFILES)) for (const complexity of COMPLEXITIES) for (const intent of ["edit", "review", "explain", "search", "other"]) {
    for (const current of ["sonnet", "fable"]) {
      const d = select(models, { prompt: "x", current, profile, historyChars: 500000 }, {}, { complexity, intent });
      assert.ok(d.model && d.model !== "fable", `${profile}/${complexity}/${intent} on ${current}: ${d.model}`);
    }
  }
  // the hardest task with only Claude: its most capable model that Auto may use is Opus
  const claudeOnly = models.filter((m) => m.providerId === "claude");
  assert.strictEqual(select(claudeOnly, { prompt: "x", current: "sonnet", profile: "intelligence" }, {}, { complexity: "complex", intent: "edit" }).model, "opus");
  // nothing but Fable left: Auto has no model (it doesn't fall back to Fable)
  assert.ok(select(models.filter((m) => m.id === "fable"), { prompt: "x" }, {}).error);
});

check("near a limit, a chat is never switched to Fable (also when it's the only Claude model under its limit)", () => {
  const settings = { enabled: true, threshold: 70, limits: {} };
  const models = routerModels().map((m) => ({ ...m, limitUsed: m.providerId === "codex" ? 90 : 10 }));
  const moved = usageSwitch.choose(models, { prompt: "a hard refactor", current: "codex:gpt-6-sol", profile: "intelligence" }, settings);
  assert.ok(moved && moved.model && moved.model !== "fable", JSON.stringify(moved));
  const onlyFable = models.map((m) => (m.providerId === "claude" && m.id !== "fable" ? { ...m, limitUsed: 95 } : m));
  assert.strictEqual(usageSwitch.choose(onlyFable, { prompt: "x", current: "codex:gpt-6-sol" }, settings), null, "it stays rather than move to Fable");
});

check("you can still pick Fable for parallel agents (the chat's AI's models)", () => {
  const chat = Object.create(ChatView.prototype);
  assert.ok(chat.workerModels({ model: "sonnet", engine: "claude" }).some((m) => m.id === "fable"));
});

console.log(failed ? `\n${failed} failed` : "\nall ok");
process.exit(failed ? 1 : 0);
