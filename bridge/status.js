// The sparkle in the status bar: who answers Tab completion (Automatic, This computer, Claude, Off), or off for this language; crossed out in a file that may hold a
// password (the app's one function says which those are).
const vscode = require("vscode"), fs = require("fs"), path = require("path");
/** "javascript" -> "JavaScript", as VS Code writes it at the right of the bar. */
const named = (id) => vscode.extensions?.all?.flatMap((e) => e.packageJSON?.contributes?.languages || []).find((l) => l.id === id && l.aliases?.length)?.aliases[0] || id;
const { pathOf } = require("./paths"), ui = require("./ui");

// from source beside bridge/, installed beside the app (resources/app/kural/app). In this order: a second checkout called "kural" beside this one had its old file read
const secrets = [path.join(__dirname, "../app"), path.join(__dirname, "../../kural/app")].map((d) => path.join(d, "host/core/secrets.js")).find((f) => fs.existsSync(f));
const { isSecret } = require(secrets);
const KEY = "tab";

module.exports = (context, send = () => {}) => {
  const item = vscode.window.createStatusBarItem("kural.tab", vscode.StatusBarAlignment.Right, 101);
  item.name = "Kural: Tab completion"; item.command = "kuralBridge.tabCompletion";
  const state = () => ({ off: false, languages: [], ...context.globalState.get(KEY) });
  let settingsOff = false, term = true, host = { by: "auto", engine: "claude", local: "" }; const hears = [];      // what the host says (message "tab")
  const secret = (doc) => isSecret(pathOf(doc.uri) || doc.uri.fsPath);
  const why = (doc) => (settingsOff ? "off in Kural’s Settings" : state().off ? "off" : !doc ? "" : secret(doc) ? "off in this file: it may hold a password" : state().languages.includes(doc.languageId) ? `off for ${doc.languageId}` : "");
  function draw() {
    const w = why(vscode.window.activeTextEditor?.document);
    item.text = w ? "$(kural-tab-off)" : "$(sparkle)";
    item.tooltip = `Tab completion: ${w || (host.engine === "local" ? (host.local === "ready" ? "on, on this computer" : "waiting for the model on this computer") : "on, with Claude")}`; item.show();
  }
  context.subscriptions.push(item,
    vscode.window.onDidChangeActiveTextEditor(draw),
    vscode.commands.registerCommand("kuralBridge.tabCompletion", async () => {
      const s = state(), lang = vscode.window.activeTextEditor?.document.languageId;
      const off = settingsOff || s.off, here = !off && s.languages.includes(lang), others = s.languages.filter((l) => l !== lang);
      const way = (t, by) => ({ t, on: by === "off" ? !!off : !off && !here && host.by === by, by, set: { off: false, languages: by === "off" ? s.languages : others } });
      const list = [way("Automatic", "auto"), way("This computer", "local"), way("Claude", "claude"), way("Off", "off")];
      if (lang) list.push({ t: `Off for ${named(lang)}`, on: here, set: { off: false, languages: [...new Set([...s.languages, lang])] } });
      if (host.local && host.local !== "ready") list.push({ t: "Get the faster model…", by: "offer" });
      // the menu comes at the sparkle he clicked (its id in VS Code: extension and item)
      const n = await ui.menu("Tab completion", list, `${context.extension?.id || "kural.kural-bridge"}.kural.tab`);
      if (vscode.window.activeTextEditor) await vscode.commands.executeCommand("workbench.action.focusActiveEditorGroup");      // his click left the keyboard on the sparkle: he writes on in the code
      if (n === undefined) return;
      const { by, set } = list[n];
      if (set) await context.globalState.update(KEY, { ...s, ...set });
      if (by) send("tab.way", { by });
      draw(); for (const f of hears) f();
    }));
  draw();
  return {
    /** May Tab completion ask for this file? */
    may: (doc) => !settingsOff && !state().off && !state().languages.includes(doc.languageId) && !secret(doc),
    /** In the terminal, too? Until the host has said something: as it was. */
    terminal: () => !settingsOff && !state().off && term,
    secrets: require(secrets),
    /** Who answers: "local" (the model on this computer) or "claude". */
    engine: () => host.engine,
    /** Called when the host says something new about Tab completion. */
    onHost: (f) => hears.push(f),
    messages: { tab(m) { settingsOff = !m.on; term = m.term !== false; host = { by: m.by, engine: m.engine, local: m.local }; draw(); for (const f of hears) f(); } },
  };
};
module.exports.secrets = require(secrets);
