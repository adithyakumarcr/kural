// Voice mode, Kural's side: a spoken conversation with the chat's Claude. The chat wires it (lib/chat/index.js): page
// messages {type: "voiceMode", m} come to onPage(); what it posts goes to the chat's pages. The parts:
//   machine.js (the pure state machine) · conductor.js (does what the machine says) · helper-client.js (the Python voice
//   helper: listening and the voice) · talker.js (Haiku) · chunker.js · barge.js · history.js · bridge.js (Claude Code
//   jobs in this chat) · env.js (the helper's Python and models, downloaded once after you agree)
// Nothing runs and nothing is downloaded until you start voice mode; the text chat never depends on any of it.
const vscode = require("vscode");
const { fromPage } = require("./protocol");
const e2e = require("./e2e-control");

class VoiceMode {
  constructor({ context, chat, log }) {
    Object.assign(this, { context, chat, log });
    this.control = e2e.start(this.testCommands(), log);
  }

  settings() {
    const c = vscode.workspace.getConfiguration("kural.voiceMode");
    return { enabled: c.get("enabled", true) };
  }

  record(ev) { if (this.control) this.control.record(ev); }

  // A message from a chat page ({type: "voiceMode", m}).
  onPage(tab, pane, raw) {
    const r = fromPage(raw);
    if (r.why) { this.log(`voice mode: dropped a page message: ${r.why}`); return; }
    this.record({ kind: "page", type: r.msg.type });
  }

  tabClosed() {}

  // Test-only commands (KURAL_VOICE_E2E): see e2e-control.js.
  testCommands() {
    const chat = () => this.chat;
    return {
      ping: () => "pong",
      claude_ready: () => require("../ai/claude").isSetUp(),
      // (a fresh profile: Get started's Claude way, which finds the fake Claude, checks it and runs its test by itself)
      setup_claude: async () => { await vscode.commands.executeCommand("kural.getStarted", "claude"); return true; },
      settings: () => this.settings(),
      kural_log: ({ n = 400 } = {}) => require("../log")._lines.slice(-n),
      chat_send: async ({ text }) => {
        const c = chat(), tab = c.active() || c.newTab(true);
        await c.send(tab, [{ t: "text", v: String(text) }], []);
        return { tabId: tab.id };
      },
      chat_last: () => {
        const tab = chat().active();
        const m = tab && [...tab.messages].reverse().find((x) => x.role === "assistant");
        return m ? { text: (m.blocks || []).filter((b) => b.k === "text").map((b) => b.text || b.t || "").join("") || m.text || "", running: !!(tab.status === "running") } : null;
      },
    };
  }

  dispose() { if (this.control) this.control.close(); }
}

module.exports = { VoiceMode };
