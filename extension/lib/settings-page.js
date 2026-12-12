// Kural Settings: an editor tab with everything the Account menu had (it had grown into a long pop-up list). One card
// per AI (Claude, Google Gemini, ChatGPT (Codex), your own model): who's logged in, plan, each usage limit with a bar,
// and its buttons (usage page, switch account, log out / log in / set up). Below: Kural itself (version and updates,
// Get started, Tab Completion, the log, the guide, asking for a feature). Opened by the person icon in the status bar,
// the Chat panel's ... menu and "Kural: Settings". The work itself stays in lib/account.js and lib/getstarted.js.

const vscode = require("vscode");
const usage = require("./ai/usage");
const brain = require("./ai");
const { CLIS, IDS: CLI_IDS } = require("./ai/clis");
const { WIKI, ISSUES } = require("./chat/guide");
const { fontScale } = require("./ui");
const { versionLabel } = require("./version");
const { USAGE } = require("./account");
const { MOODS, MOOD_EXAMPLES, MOOD_LIMITS, customMoods, moodId } = require("./chat/prompts");
const shortcuts = require("./chat/shortcuts");
const usageSwitch = require("./ai/usage-switch");
const connectors = require("./ai/connectors");

// Your own moods: the user setting kural.chat.moods (never a project's).
const userMoods = () => { const i = vscode.workspace.getConfiguration("kural").inspect("chat.moods"); return customMoods(i ? i.globalValue : undefined); };
const saveMoods = (list) => vscode.workspace.getConfiguration("kural").update("chat.moods",
  list.map((m) => ({ id: m.id, name: m.label, hint: m.hint, instructions: m.instructions })), vscode.ConfigurationTarget.Global);
// Your shortcuts: the user setting kural.chat.shortcuts (never a project's).
const userShortcuts = () => { const i = vscode.workspace.getConfiguration("kural").inspect("chat.shortcuts"); return shortcuts.clean(i ? i.globalValue : undefined); };
const saveShortcuts = (list) => vscode.workspace.getConfiguration("kural").update("chat.shortcuts", list.length ? list : undefined, vscode.ConfigurationTarget.Global);
// Built-in moods removed from the chat's menu (kural.chat.hiddenMoods): their ids, in the built-in order.
const hiddenMoods = () => {
  const i = vscode.workspace.getConfiguration("kural").inspect("chat.hiddenMoods"), v = i && Array.isArray(i.globalValue) ? i.globalValue : [];
  return MOODS.map((m) => m.id).filter((id) => v.includes(id));
};

class SettingsPage {
  constructor(context, account, getStarted) {
    this.context = context;
    this.account = account;
    this.gs = getStarted;
    this.panel = null;
    this.checking = false;
    this.refreshing = false;
    this.chat = null;     // (set by extension.js: Claude's setup is reloaded through the chat)
    this.learning = null; // (set by extension.js: what Tab and Auto learned here, for "What Kural learns")
    this.remote = null;   // (set by lib/remote: Kural Remote's section and its setup)
  }

  register() {
    this.account.onChange(() => this.push());
    this.gs.onChange(() => this.push());
    this.context.subscriptions.push(usage.onChange(() => this.push()),
      vscode.workspace.onDidChangeConfiguration((e) => {
        if (["kural.chat.moods", "kural.chat.hiddenMoods", "kural.chat.shortcuts", "kural.usageSwitch", "kural.chat.fullClaudeCodeSetup", "kural.tabCompletion.learnFromActivity", "kural.modelRouter.learn", "kural.localModels"].some((k) => e.affectsConfiguration(k))) this.push();
      }));
  }

  // section: Moods from the chat's model menu; usage controls from the AI Usage panel.
  async open(section) {
    this.section = section || null;
    if (this.panel) { this.panel.reveal(); if (section) this.panel.webview.postMessage({ type: "show", section }); }
    else {
      const media = vscode.Uri.joinPath(this.context.extensionUri, "media");
      const p = this.panel = vscode.window.createWebviewPanel("kural.settings", "Kural Settings", vscode.ViewColumn.Active,
        { enableScripts: true, localResourceRoots: [media], retainContextWhenHidden: false });
      p.iconPath = vscode.Uri.joinPath(media, "chat-icon.svg");
      const nonce = require("crypto").randomBytes(16).toString("base64");
      const uri = (f) => p.webview.asWebviewUri(vscode.Uri.joinPath(media, f));
      p.webview.html = `<!doctype html><html data-fs="${fontScale()}"><head><meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src ${p.webview.cspSource}; font-src ${p.webview.cspSource}; img-src ${p.webview.cspSource}; script-src 'nonce-${nonce}';">
<link rel="stylesheet" href="${uri("codicons/codicon.css")}"><link rel="stylesheet" href="${uri("settings.css")}"></head>
<body><div id="app"></div><script nonce="${nonce}" src="${uri("qr/qrcode.js")}"></script><script nonce="${nonce}" src="${uri("settings.js")}"></script></body></html>`;
      p.webview.onDidReceiveMessage((m) => this.onMessage(m).catch((e) => vscode.window.showErrorMessage(`Kural: ${e.message}`)));
      p.onDidChangeViewState(() => { if (p.visible) this.push(); });
      p.onDidDispose(() => { this.panel = null; });
    }
    // Who's logged in, asked fresh (the page shows the last answer meanwhile).
    this.loading = true; this.push();
    await this.account.update().catch(() => {});
    this.loading = false; this.push();
  }

  state() {
    const a = this.account.auth;
    const limits = (id) => {
      const u = usage.current(id);
      return {
        at: u ? u.at : null,
        windows: u ? (u.windows || []).map((w) => ({ name: usage.limitName(w), used: Math.round(w.usedPercent), resetsAt: w.resetsAt || null, reset: !!w.reset })) : [],
        tokens: u && u.tokens && (u.tokens.input || u.tokens.output) ? { input: u.tokens.input, output: u.tokens.output } : null,
      };
    };
    // Not set up, or logged out: no usage on the card (the numbers were the old account's; "updated just now" under
    // "Not set up" read as if it were still in use). The AI Usage panel keeps the history.
    const noUsage = (card) => card.state === "off" || card.state === "out" ? Object.assign(card, { windows: [], tokens: null, at: null }) : card;
    const cards = [];
    // Claude
    const claude = { id: "claude", name: "Claude", what: "Claude's models with your Claude plan, through Claude Code.", ...limits("claude") };
    if (!this.gs.passed) claude.state = "off";
    else if (a && a.loggedIn) {
      Object.assign(claude, { state: "on", who: a.name || a.email || a.method || "Logged in", email: a.name ? a.email : "", plan: [a.plan && `Claude ${a.plan}`, a.org].filter(Boolean).join(" · "),
        note: a.provider !== "firstParty" || a.apiKey ? `Logged in with ${a.method}` : "", page: a.provider === "firstParty" ? (a.apiKey ? USAGE.apiKey : USAGE.claude) : "" });
    } else if (a && a.loggedIn === false) claude.state = "out";
    else claude.state = "set";   // (this Claude Code can't say who's logged in)
    cards.push(noUsage(claude));
    // Google Gemini, ChatGPT (Codex)
    for (const id of CLI_IDS) {
      const C = CLIS[id], c = this.account.cliAuth[id];
      const card = { id, name: C.label, what: C.what, ...limits(id) };
      if (!this.gs.cliReady(id)) card.state = "off";
      else if (c && c.loggedIn) Object.assign(card, { state: "on", who: c.name || c.email || c.method || "Logged in", email: c.name ? c.email : "", plan: [c.plan, c.email ? c.method : ""].filter(Boolean).join(" · "), page: C.usageUrl });
      else if (c && c.loggedIn === false) card.state = "out";
      else card.state = "set";
      cards.push(noUsage(card));
    }
    // Your own model
    const local = this.gs.localModel;
    cards.push({ id: "local", name: "Your own model", what: "A model on this computer, with Ollama. Works offline, no account.",
      state: local ? "on" : "off", who: local ? local.slice("ollama:".length) : "", plan: local ? "on this computer" : "", windows: [], tokens: null });
    const engine = (() => { try { return brain.engineOf(brain.currentModel()); } catch { return null; } })();
    return { type: "state", cards, loading: !!this.loading, refreshing: this.refreshing, checking: this.checking, chatAI: engine === "ollama" ? "local" : engine,
      version: versionLabel(this.context.extensionPath, this.context.extension.packageJSON.version),
      autoUpdates: vscode.workspace.getConfiguration("kural").get("updates.autoCheck") !== false,
      usageSwitch: usageSwitch.options(vscode.workspace.getConfiguration("kural")),
      connectors: Object.fromEntries(["claude", ...CLI_IDS, "local"].map((id) => [id, { supported: !!connectors.SUPPORTED[id] }])),
      fullSetup: vscode.workspace.getConfiguration("kural").get("chat.fullClaudeCodeSetup") !== false,
      learn: this.learning ? this.learning() : null,
      localContext: vscode.workspace.getConfiguration("kural").get("localModels.contextLength") || 32768,
      moods: { builtIn: MOODS.map(({ id, label, hint }) => ({ id, label, hint })), hidden: hiddenMoods(), mine: userMoods(), examples: MOOD_EXAMPLES, limits: MOOD_LIMITS },
      shortcuts: { mine: userShortcuts(), limits: shortcuts.LIMITS },
      remote: this.remote ? this.remote.state() : null,
      section: this.section || null };
  }

  // Add or change one of your moods ({ id?, name, hint, instructions }); returns an error to show, or "".
  async saveMood(m) {
    const name = String((m && m.name) || "").replace(/\s+/g, " ").trim(), instructions = String((m && m.instructions) || "").trim();
    if (!name) return "Give the preference a name.";
    if (!instructions) return "Write what the AI should do with this preference.";
    if (name.length > MOOD_LIMITS.name) return `Keep the name to ${MOOD_LIMITS.name} characters.`;
    if (instructions.length > MOOD_LIMITS.instructions) return `Keep the instructions to ${MOOD_LIMITS.instructions} characters: a few sentences work best.`;
    const list = userMoods(), others = list.filter((x) => x.id !== m.id);
    if ([...MOODS, ...others].some((x) => x.label.toLowerCase() === name.toLowerCase())) return `There's already a preference called ${name}.`;
    const mood = { id: m.id && list.some((x) => x.id === m.id) ? m.id : null, label: name, hint: String(m.hint || "").replace(/\s+/g, " ").trim().slice(0, MOOD_LIMITS.hint), instructions };
    if (!mood.id) {   // a new one: an id from its name ("custom-pair-programmer"), kept when you rename it later
      const base = moodId(name);
      let id = base;
      for (let n = 2; list.some((x) => x.id === id); n++) id = `${base}-${n}`;
      mood.id = id;
    }
    const next = list.some((x) => x.id === mood.id) ? list.map((x) => x.id === mood.id ? mood : x) : [...list, mood];
    await saveMoods(next);
    return "";
  }

  // A new or changed shortcut (old: its name before, when you edit one). "" when saved, else what to fix.
  async saveShortcut(m) {
    const name = shortcuts.nameOf(m.name), text = String(m.text || "").trim(), list = userShortcuts();
    const old = typeof m.old === "string" && list.some((x) => x.name === m.old) ? m.old : null;
    const error = shortcuts.problem(name, text, list.filter((x) => x.name !== old));
    if (error) return error;
    await saveShortcuts(old ? list.map((x) => x.name === old ? { name, text } : x) : [...list, { name, text }]);
    return "";
  }

  // Remove a built-in mood from the chat's menu, or bring it back. The last mood left can't be removed.
  async hideMood(id, hidden) {
    if (!MOODS.some((x) => x.id === id)) return;
    const now = new Set(hiddenMoods());
    if (hidden) now.add(id); else now.delete(id);
    if (now.size === MOODS.length && !userMoods().length) return;
    await vscode.workspace.getConfiguration("kural").update("chat.hiddenMoods", MOODS.map((x) => x.id).filter((x) => now.has(x)), vscode.ConfigurationTarget.Global);
  }

  push() { if (this.panel) this.panel.webview.postMessage(this.state()); }

  async onMessage(m) {
    const a = this.account, open = (url) => /^https:\/\//.test(url || "") && vscode.env.openExternal(vscode.Uri.parse(url));
    // Kural Remote's section (lib/remote/index.js answers; a reply goes to this page only).
    if (typeof m.type === "string" && m.type.startsWith("remote") && this.remote) {
      await this.remote.onPage(m, (x) => this.panel && this.panel.webview.postMessage(x));
      this.push();
      return;
    }
    switch (m.type) {
      case "ready": this.push(); break;
      case "setUp": this.gs.open(m.id === "claude" ? "claude" : m.id); break;
      case "logIn": if (m.id === "claude") this.gs.signIn(); else this.gs.signInCli(m.id); break;
      case "logOut": if (m.id === "claude") await a.logOut(); else await a.logOutCli(m.id); break;
      case "switch": if (m.id === "claude") await a.switchAccount(); else await a.switchCli(m.id); break;
      case "usagePage": { const c = this.state().cards.find((x) => x.id === m.id); if (c) open(c.page); break; }
      case "refresh":
        if (this.refreshing) break;
        this.refreshing = true; this.push();
        try { await a.refreshUsage(true); await a.update(); } finally { this.refreshing = false; this.push(); }
        break;
      case "updates":
        this.checking = true; this.push();
        try { await vscode.commands.executeCommand("kural.checkForUpdates"); } finally { this.checking = false; this.push(); }
        break;
      case "autoUpdates": await vscode.workspace.getConfiguration("kural").update("updates.autoCheck", !!m.value, vscode.ConfigurationTarget.Global); this.push(); break;
      case "getStarted": this.gs.open(); break;
      case "whatsNew": vscode.commands.executeCommand("kural.whatsNew"); break;
      case "profiles": vscode.commands.executeCommand("kural.profiles.switch"); break;
      case "tab": vscode.commands.executeCommand("kural.tabPanel.focus"); break;
      case "router": vscode.commands.executeCommand("kural.modelRouter"); break;
      case "findModels": vscode.commands.executeCommand("kural.findModels"); break;
      // (Connectors are in the side bar now: lib/connectors.)
      case "showConnectors": vscode.commands.executeCommand("kural.connectors.show", m.id); break;
      case "fullSetup":
        await vscode.workspace.getConfiguration("kural").update("chat.fullClaudeCodeSetup", !!m.on, vscode.ConfigurationTarget.Global);
        if (this.chat) this.chat.setupChanged(m.on ? "switched to your full setup" : "switched to the minimal setup");
        this.push();
        break;
      case "reloadSetup": if (this.chat) this.chat.setupChanged("reload asked for"); break;
      case "usagePanel": vscode.commands.executeCommand("kural.showUsage"); break;
      case "learn": {
        const key = m.which === "tab" ? "tabCompletion.learnFromActivity" : m.which === "router" ? "modelRouter.learn" : null;
        if (key) await vscode.workspace.getConfiguration("kural").update(key, !!m.on, vscode.ConfigurationTarget.Global);
        this.push();
        break;
      }
      case "forget":
        await vscode.commands.executeCommand(m.which === "tab" ? "kural.tab.forget" : "kural.router.forget", { quiet: true });
        this.push();
        break;
      case "localContext":
        if (Number.isFinite(m.value) && m.value >= 16384) await vscode.workspace.getConfiguration("kural").update("localModels.contextLength", Math.round(m.value), vscode.ConfigurationTarget.Global);
        this.push();
        break;
      case "usageSwitch": {
        const c = vscode.workspace.getConfiguration("kural");
        if (typeof m.enabled === "boolean") await c.update("usageSwitch.enabled", m.enabled, vscode.ConfigurationTarget.Global);
        if (typeof m.threshold === "number" && Number.isInteger(m.threshold) && m.threshold >= 1 && m.threshold <= 99)
          await c.update("usageSwitch.threshold", m.threshold, vscode.ConfigurationTarget.Global);
        // One AI's switch point: { ai, which: "session" | "weekly", value }.
        if (usageSwitch.AIS.includes(m.ai) && ["session", "weekly"].includes(m.which) && Number.isInteger(m.value) && m.value >= 1 && m.value <= 99) {
          const i = c.inspect("usageSwitch.limits"), now = i && i.globalValue && typeof i.globalValue === "object" ? i.globalValue : {};
          await c.update("usageSwitch.limits", { ...now, [m.ai]: { ...(now[m.ai] || {}), [m.which]: m.value } }, vscode.ConfigurationTarget.Global);
        }
        this.push();
        break;
      }
      case "log": vscode.commands.executeCommand("kural.showLog"); break;
      case "allSettings": vscode.commands.executeCommand("workbench.action.openSettings", "@ext:kural.kural"); break;
      case "guide": open(WIKI); break;
      case "feature": open(ISSUES); break;
      case "exportSettings": vscode.commands.executeCommand("kural.settings.export"); break;
      case "crashes": vscode.commands.executeCommand("kural.showCrashReports"); break;
      case "removeData": vscode.commands.executeCommand("kural.removeData"); break;
      case "importSettings": vscode.commands.executeCommand("kural.settings.import"); break;
      case "saveMood": {
        const error = await this.saveMood(m.mood || {});
        if (this.panel) this.panel.webview.postMessage({ type: "moodSaved", reqId: m.reqId, error });
        this.push();
        break;
      }
      case "deleteMood": await saveMoods(userMoods().filter((x) => x.id !== m.id)); this.push(); break;
      case "saveShortcut": {
        const error = await this.saveShortcut(m);
        if (this.panel) this.panel.webview.postMessage({ type: "shortcutSaved", reqId: m.reqId, error });
        this.push();
        break;
      }
      case "deleteShortcut": await saveShortcuts(userShortcuts().filter((x) => x.name !== m.name)); this.push(); break;
      case "hideMood": await this.hideMood(m.id, !!m.hidden); this.push(); break;
      case "shown": this.section = null; break;   // (the page scrolled to the section it was asked to show)
    }
  }
}

module.exports = { SettingsPage };
