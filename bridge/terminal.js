// Suggestions in the terminal (moved from 1.x lib/tab/terminal.js). VS Code's own list has the commands, options and files; from here come what he
// used before, one line from the model that answers Tab completion, and the command for his plain words ("push this to main"). Tab writes one into
// the line, nothing ever runs without his Enter. The list waits for everybody who adds to it, so Kural never makes it wait: it says at once what
// it knows, asks the host after a pause, and opens the list again when the line is there.
const vscode = require("vscode"), fs = require("fs"), path = require("path"), { remote } = require("./computers"), makeUsed = require("./used");

// ---------- plain words or a command? Without a model. A wrong guess would take the place of his line, so only clear sentences count
const FILLER = /^(this|that|these|the|to|my|a|an|all|with|and|from|into|for|of|me|please|which|what|how|it|its|them|new|current|every|everything|branch|message)$/i;
const PERSONAL = /^(this|that|these|the|my|a|an|please|me|it|its|them|which|what|how|into)$/i;      // after a program's name two of these are needed
const ACTIONS = /^(delete|remove|rename|move|copy|duplicate|create|show|list|undo|revert|switch|uninstall|restart|count|compress|extract|download|upload|change|update|add|clean|stage|unstage|discard|empty|erase|zip|unzip)$/i;
const BUILTIN = new Set("cd export echo source alias set unset exit history type which eval exec pwd pushd popd ls dir copy move del ren rmdir mkdir cls for if while until case function select time test read".split(" "));
const known = new Map();
function isProgram(word) {
  const w = word.toLowerCase(); if (BUILTIN.has(w)) return true; if (known.has(w)) return known.get(w);
  const ends = process.platform === "win32" ? [".exe", ".cmd", ".bat", ".ps1"] : [""], is = (process.env.PATH || "").split(path.delimiter).some((d) => d && ends.some((e) => { try { return fs.statSync(path.join(d, w + e)).isFile(); } catch { return false; } }));
  known.set(w, is); return is;
}
function plainWords(line, program = isProgram) {
  const t = String(line).trim(), w = t.split(/\s+/); if (w.length < 2) return false;
  // the signs of a shell: a command. An apostrophe inside a word is English ("what's")
  if (/[|><$`=;&\\]|(^|\s)--?[A-Za-z]|"|(^|\s)'|'(\s|$)/.test(t) || /[/\\]|^[.~]/.test(w[0])) return false;
  if (ACTIONS.test(w[0]) && !program(w[0])) return true;
  if (w.length < 3) return false;
  return program(w[0]) ? w.filter((x) => PERSONAL.test(x)).length > 1 : w.some((x) => FILLER.test(x));
}

const TOP = 101, FIRST = 100;      // VS Code's own kinds for a whole line ("always on top", "before equals"); its published list doesn't have them yet
/** One line of the list. What doesn't begin with what he typed would be hidden: such a one replaces nothing as far as the list knows, and what the
 *  terminal gets (inputData, as VS Code's own ones have it) takes his words away first. Not in the published API: look again when VS Code is newer. */
function item(line, typed, from) {
  const words = !line.startsWith(typed), used = from === "used";
  return {
    label: { label: line, description: used ? "used before" : "Kural" }, replacementRange: words ? [typed.length, typed.length] : [0, typed.length], ...(words ? { inputData: "\x7f".repeat([...typed].length) + line } : {}),
    kind: used ? FIRST : words || /^\s*git\s+commit\b/.test(line) ? TOP : undefined, icon: new vscode.ThemeIcon(used ? "history" : "sparkle"),
    detail: used ? "You used this before" : words ? "Kural, from your words" : "Kural’s Tab completion", documentation: `${line.length > 45 ? `${line}\n\n` : ""}Tab writes it, Enter runs it.`,
  };
}
const LETTERS = "abcdefghijklmnopqrstuvwxyz", TRIGGERS = [" ", '"', "'", "-", "/", ".", "_", ...LETTERS, ...LETTERS.toUpperCase(), ..."0123456789"];      // VS Code only asks at these; a sentence ends in a letter
const FILES = /^\s*(ls|ll|cd|cat|bat|less|more|head|tail|rm|rmdir|cp|mv|code|nano|vim?|nvim|touch|chmod|chown|open|xdg-open|source|\.|dir|type|del|copy|move|(Get|Set|Remove|Copy|Move|Rename)-\S+)\s/i;      // the files are in VS Code's list, a model invents some
const EDGE = /[\s"'\-/]$/, KEEP = 2 * 60000;

module.exports = (context, ai, status, log = () => {}) => {
  const { secretLine } = status.secrets, used = makeUsed(), cache = new Map(), last = new Map(), away = new WeakSet();
  let latest = "", job = null, quiet = true;
  // ---------- VS Code's list in the terminal goes with Kural's switch. Only what Kural itself has written there is taken away again
  const NAME = "terminal.integrated.suggest.enabled";
  let doing = Promise.resolve();
  const follow = () => (doing = doing.then(async () => {
    const c = vscode.workspace.getConfiguration(), on = status.terminal(), mine = context.globalState.get("terminalOff"), his = c.inspect(NAME)?.globalValue;
    if (!on && his === undefined) { await context.globalState.update("terminalOff", true); await c.update(NAME, false, vscode.ConfigurationTarget.Global); }
    else if (on && mine) { await context.globalState.update("terminalOff", undefined); if (his === false) await c.update(NAME, undefined, vscode.ConfigurationTarget.Global); }
  }).catch((e) => log(`terminal: ${e.message}`)));
  status.onHost(() => { cache.clear(); follow(); });

  const cwdOf = (t) => t.shellIntegration?.cwd?.fsPath || vscode.workspace.workspaceFolders?.[0]?.uri.fsPath || "", shellOf = (t) => t.state?.shell || (process.platform === "win32" ? "pwsh" : "bash");
  const key = (t, typed) => `${cwdOf(t)}\0${typed}`;
  /** What the model said for this line, or for its beginning while he types on what it said. undefined: not asked yet. */
  function told(t, typed) {
    const e = cache.get(key(t, typed)); if (e && Date.now() - e.at < KEEP) return e.line;
    const dir = `${cwdOf(t)}\0`; for (const [k, v] of cache) if (v.line && k.startsWith(dir) && Date.now() - v.at < KEEP && typed.startsWith(k.slice(dir.length)) && v.line.startsWith(typed) && v.line.length > typed.length) return v.line;
  }
  async function again() {
    // Kural's own way into the list leaves Enter to the shell and his choice in the list alone (patches/kural/0145); VS Code's is the one of Ctrl+Space
    if (quiet) try { return await vscode.commands.executeCommand("_kural.terminal.suggest"); } catch { quiet = false; }
    await vscode.commands.executeCommand("workbench.action.terminal.triggerSuggest");
  }
  function ask(t, typed, words) {
    job?.stop.cancel(); const mine = (job = { typed, t, stop: new vscode.CancellationTokenSource() }), local = status.engine() === "local", edge = EDGE.test(typed);
    if (!local && !edge && !words) return;      // Claude costs something: only between two words
    setTimeout(async () => {
      if (job !== mine || latest !== typed) return; const began = Date.now(), k = key(t, typed);
      const r = await ai.ask("ai.line", { line: typed, cwd: cwdOf(t), shell: shellOf(t), last: last.get(t) || [], ...(words ? { words: true } : {}) }, mine.stop.token, 20000);
      if (job === mine) job = null; if (!r || (!r.ok && !r.never)) return;
      const line = String(r.v?.text || ""); cache.delete(k); cache.set(k, { line, at: Date.now() }); if (cache.size > 200) cache.delete(cache.keys().next().value);
      if (!line) return; log(`terminal: a line after ${Date.now() - began} ms`);
      if (latest === typed && vscode.window.activeTerminal === t) again();
    }, local ? (words && !edge ? 250 : edge ? 60 : 150) : edge ? 250 : 450);
  }

  if (vscode.window.registerTerminalCompletionProvider) try {
    context.subscriptions.push(vscode.window.registerTerminalCompletionProvider({
      provideTerminalCompletions(t, ctx) {
        const line = String(ctx.commandLine || ""), typed = line.slice(0, ctx.cursorIndex); latest = typed;
        if (!t || !status.terminal() || remote.has(t) || away.has(t) || line.slice(ctx.cursorIndex).trim() || typed.trim().length < 2 || typed.length > 400 || /[\r\n]/.test(typed) || secretLine(typed)) return [];
        const words = plainWords(typed), before = words ? [] : used.like(typed, shellOf(t)), model = vscode.workspace.isTrusted && (words || !FILES.test(typed)) ? told(t, typed) : "";
        if (model === undefined && !(job?.typed === typed && job.t === t)) ask(t, typed, words);
        return [...before.map((l) => item(l, typed, "used")), ...(model && !before.includes(model) ? [item(model, typed, "model")] : [])];
      },
    }, ...TRIGGERS));
  } catch (e) { log(`terminal: no suggestions from Kural: ${e.message}`); }

  // ---------- his commands (shell integration tells them)
  const FAR = /^\s*(sudo\s+)?(ssh|mosh|telnet|docker\s+(exec|run|attach)|podman\s+(exec|run)|kubectl\s+exec|adb\s+shell|wsl)\b/;
  context.subscriptions.push(
    ...(vscode.window.onDidStartTerminalShellExecution ? [vscode.window.onDidStartTerminalShellExecution((e) => { latest = ""; if (FAR.test(e.execution.commandLine?.value || "")) away.add(e.terminal); })] : []),      // the shell in there is another computer's
    ...(vscode.window.onDidEndTerminalShellExecution ? [vscode.window.onDidEndTerminalShellExecution((e) => {
      const line = String(e.execution.commandLine?.value || "").trim(), far = FAR.test(line); if (away.has(e.terminal) && !far) return; away.delete(e.terminal);
      cache.clear(); if (!line || remote.has(e.terminal) || secretLine(line)) return;      // what it did may change what fits next
      used.ran(line); last.set(e.terminal, [...(last.get(e.terminal) || []), line].filter((l) => l.length < 300).slice(-8));
    })] : []),
    ...(vscode.window.onDidCloseTerminal ? [vscode.window.onDidCloseTerminal((t) => last.delete(t))] : []),
  );
};
Object.assign(module.exports, { plainWords, item });
