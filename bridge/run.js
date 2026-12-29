// Run beside a command in an answer: it goes into the terminal at the bottom. The one he sees, when nothing runs in it; else another one that is
// free; only when there is none a new one. Never one on another computer, nor one that belongs to a program: what is written there would go to that.
const vscode = require("vscode"), { folderOf } = require("./paths"), { remote } = require("./computers");
const WAIT = 4000;      // so long a new shell may take to say that it is there

module.exports = (context, { wait = WAIT } = {}) => {
  const W = vscode.window, runs = new Map();      // terminal -> how many commands run in it (shell integration tells it)
  const on = (name, f) => { if (W[name]) context.subscriptions.push(W[name](f)); };
  on("onDidStartTerminalShellExecution", (e) => runs.set(e.terminal, (runs.get(e.terminal) || 0) + 1)); on("onDidEndTerminalShellExecution", (e) => runs.set(e.terminal, Math.max(0, (runs.get(e.terminal) || 0) - 1))); on("onDidCloseTerminal", (t) => runs.delete(t));
  // VS Code asks for suggestions while the lines go in, and shows them when they have run already: over what they said. So its list closes again
  let ran = null; const shut = () => vscode.commands?.executeCommand("workbench.action.terminal.hideSuggestWidget").then(undefined, () => {});
  on("onDidEndTerminalShellExecution", (e) => { if (ran?.t !== e.terminal || Date.now() - ran.at > 5000 || W.activeTerminal !== e.terminal) return; shut(); clearTimeout(ran.timer); ran.timer = setTimeout(shut, 300); });
  const free = (t) => !!t && t.exitStatus === undefined && !remote.has(t) && !runs.get(t) && !t.creationOptions?.pty && !(t.creationOptions?.shellArgs?.length && !t.shellIntegration);
  /** Its shell tells where it is, a moment after it started. One that never does gets the words as if he typed them. */
  const slow = new WeakSet();      // (one that said nothing is not waited for again. One that VS Code brings back after a start is not there at once either)
  const ready = (t) => new Promise((ok) => { if (t.shellIntegration || !W.onDidChangeTerminalShellIntegration) return ok(); const end = () => { clearTimeout(timer); s.dispose(); ok(); }, timer = setTimeout(end, wait), s = W.onDidChangeTerminalShellIntegration((e) => e.terminal === t && end()); });
  return { messages: { async terminal({ repo, cmd, run }) {
    // (an escape or another sign for the terminal is nothing he can see in the chat; more than one line only when his click runs it)
    const text = String(cmd); if (/[\x00-\x08\x0b-\x1f\x7f\u2028\u2029]/.test(text) || (!run && text.includes("\n"))) return;
    let t = [W.activeTerminal, ...[...(W.terminals || [])].reverse()].find(free); if (!t) { const f = folderOf(repo); if (!f) return; t = W.createTerminal({ name: f.name, cwd: f.uri }); }
    t.show(); if (!text) return; if (!t.shellIntegration && !slow.has(t)) { const n = runs.get(t) || 0; runs.set(t, n + 1); await ready(t); runs.set(t, Math.max(0, (runs.get(t) || 1) - 1)); if (!t.shellIntegration) slow.add(t); if (t.exitStatus !== undefined) return; }
    clearTimeout(ran?.timer); ran = run ? { t, at: Date.now() } : null; if (run && t.shellIntegration?.executeCommand) t.shellIntegration.executeCommand(text); else t.sendText(text, run === true);
  } } };
};
