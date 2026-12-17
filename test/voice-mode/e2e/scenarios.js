// The scenarios (build spec §13.1, E1–E10). Each: {title, opts (Run options), test(run, assert) → metrics}.
const path = require("path");
const FIX = path.join(__dirname, "../../fixtures/voice-mode");

module.exports = {
  E1: {
    title: "Kural starts with voice mode on; the text chat still answers",
    opts: { settings: { "kural.voiceMode.enabled": true } },
    async test(run, assert) {
      assert.strictEqual(await run.cmd("ping"), "pong");
      assert.strictEqual((await run.cmd("settings")).enabled, true);
      await run.cmd("setup_claude");
      await run.until("claude_ready", (r) => r === true, { timeoutMs: 40000, every: 500 });
      await run.cmd("chat_send", { text: "hello from the test" });
      const last = await run.until("chat_last", (r) => r && /You said: hello from the test/.test(r.text) && !r.running, { timeoutMs: 30000 });
      const errors = await run.errorLines();
      assert.deepStrictEqual(errors, [], "no Kural errors in the logs");
      return { reply: JSON.stringify(last.text.slice(0, 40)) };
    },
  },
};
