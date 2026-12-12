// Kural Remote in the editor: the service (lib/remote/service.js) wired to the chat, Kural Settings' Remote section,
// the status bar item, the commands and the audit log's viewer. Everything Remote keeps is in ~/.kural/remote
// (store.js), none of it in VS Code settings. Spec: docs/superpowers/specs/2026-12-12-kural-remote-design.md.

const vscode = require("vscode");
const path = require("path");
const fs = require("fs");
const { Store } = require("./store");
const { RemoteService } = require("./service");
const { autoWarning } = require("../chat/permission-policy");
const ws = require("../workspace");

const BOTFATHER = "https://t.me/BotFather";
const LOG_URI = vscode.Uri.parse("kural-remote-log:Kural%20Remote%20-%20what%20was%20sent.log");
const WORDS = {   // problems, for the page and the status bar
  corrupt: "Remote's settings file isn't readable. Remove Remote and set it up again.",
  token: "Telegram refused the bot's token. Make a new token in BotFather and set Remote up again.",
  conflict: "Someone else is using this bot's token. Make a new token in BotFather (/revoke) and set Remote up again.",
  tampered: "Remote's settings were changed outside Kural. Remote is off.",
  elsewhere: "Another Kural window serves the bot.",
  pairingClosed: "Pairing closed after five wrong codes. Show a new code to try again.",
};
const PAUSED = { lock: "locked from your phone", codes: "five wrong unlock codes", paused: "paused", unpaired: "no phone paired",
  token: "the token was refused", conflict: "someone else uses the token", tampered: "settings changed outside Kural" };

const real = (p) => { try { return fs.realpathSync(p); } catch { return p ? path.resolve(p) : p; } };

function registerRemote(context, { chat, page, log = () => {} }) {
  const store = new Store();
  let fresh = false;   // /new on the phone: the next request starts a new chat
  const host = {
    ready: () => chat.isReady(),
    project: () => ({ name: ws.root() ? path.basename(ws.root()) : "", branch: branchOf(ws.root()) }),
    status: () => chat.remoteStatus(),
    send: async (text, files = []) => { const r = await chat.remoteSend(text, { fresh, files }); if (r.ok) fresh = false; return r; },
    fresh: () => { fresh = true; },
    answer: (pid, value) => chat.remoteAnswer(pid, value),
    stop: () => chat.remoteStop(),
    models: () => chat.remoteModels(),
    setModel: (id) => chat.remoteSetModel(id),
    chats: () => chat.remoteChats(),
    useChat: (id) => { const r = chat.remoteUse(id); if (r.ok) fresh = false; return r; },
    lastChanges: () => chat.remoteLastChanges(),
    undo: (index) => chat.remoteUndo(index),
  };
  const service = new RemoteService({ store, host, log });
  chat.remote = { event: (kind, info) => service.event(kind, info) };

  // ---------- which window serves ----------
  // The window whose folder Remote was turned on for (or, during setup, the one setting it up), and only trusted.
  const mine = () => {
    const root = ws.root();
    if (vscode.workspace.isTrusted === false || !root) return false;
    return !service.config.folder || real(service.config.folder) === real(root);
  };
  const startHere = () => { if (mine()) service.start({ folder: ws.root() }).catch((e) => log(`Kural Remote: ${e.message}`)); };
  startHere();
  context.subscriptions.push(
    vscode.workspace.onDidGrantWorkspaceTrust(startHere),
    vscode.workspace.onDidChangeWorkspaceFolders(() => { if (mine()) startHere(); else service.stopLoop(true); }),
    { dispose: () => { service.dispose(); } });

  // ---------- warnings and the pairing question ----------
  service.onWarn((text) => vscode.window.showWarningMessage(`Kural Remote: ${text}`, "Open Remote's settings").then((p) => { if (p) openPage(); }));
  let askedFor = null;
  service.onChange((v) => {
    draw(v);
    if (page) page.push();
    // Someone sent the pairing code: the computer decides (also when the page is closed).
    if (v.pendingPair && askedFor !== v.pendingPair.id) {
      askedFor = v.pendingPair.id;
      const who = `${v.pendingPair.name}${v.pendingPair.username ? ` (@${v.pendingPair.username})` : ""}, Telegram ID ${v.pendingPair.id}`;
      vscode.window.showWarningMessage(`${who} sent the pairing code for ${(v.bot && v.bot.name) || "your bot"}. Is this you, on your own phone?`,
        { modal: true, detail: "Only say yes if you just sent the code yourself. Whoever you pair can start requests on this computer once they also have your unlock code." },
        "Yes, pair").then((pick) => service.answerPairing(pick === "Yes, pair")).then(() => { askedFor = null; });
    }
  });

  // ---------- the status bar ----------
  const item = vscode.window.createStatusBarItem("kural.remote", vscode.StatusBarAlignment.Right, 97);
  item.name = "Kural Remote";
  item.command = "kural.remote.menu";
  context.subscriptions.push(item);
  function draw(v = service.view()) {
    if (!v.setUp || !v.paired || !v.consent) { item.hide(); return; }
    const trouble = !v.on || v.problem;
    item.text = `$(device-mobile) Remote${v.on ? "" : " (off)"}`;
    item.backgroundColor = trouble ? new vscode.ThemeColor("statusBarItem.warningBackground") : undefined;
    const md = new vscode.MarkdownString(undefined, true);
    md.appendMarkdown(`**Kural Remote** ${v.on ? "is on" : `is off: ${PAUSED[v.paused] || "paused"}`}\n\n`);
    md.appendText(`Bot: ${v.bot ? v.bot.name : ""}${v.bot && v.bot.username ? ` (@${v.bot.username})` : ""}\n`);
    md.appendText(`Paired with: ${v.paired.name}\n`);
    md.appendText(v.unlockedUntil ? `Unlocked until ${new Date(v.unlockedUntil).toLocaleString()}\n` : "Locked: your phone needs the unlock code\n");
    if (v.problem && WORDS[v.problem]) md.appendText(`\n${WORDS[v.problem]}\n`);
    md.appendMarkdown("\n\nClick for Pause, Lock now and what was sent.");
    item.tooltip = md;
    item.show();
  }
  draw();

  // ---------- the audit log, read only ----------
  const changed = new vscode.EventEmitter();
  context.subscriptions.push(changed, vscode.workspace.registerTextDocumentContentProvider("kural-remote-log", {
    onDidChange: changed.event,
    provideTextDocumentContent: () => {
      const lines = store.auditText().trim().split("\n").filter(Boolean).map((l) => {
        try {
          const e = JSON.parse(l);
          const what = e.text ? `: ${e.text.replace(/\n/g, " | ")}` : "";
          const extra = [e.why && `why: ${e.why}`, e.replaced && `the filter replaced it (${e.replaced})`, e.error && `failed (${e.error})`].filter(Boolean).join(", ");
          return `${e.at}  ${e.dir === "out" ? "to phone  " : "from phone"}  ${e.kind}${what}${extra ? `  [${extra}]` : ""}`;
        } catch { return l; }
      });
      return `Kural Remote: what came in and what was sent (newest last). Kept in ~/.kural/remote/audit.log.\n\n${lines.join("\n") || "Nothing yet."}\n`;
    },
  }));
  async function showLog() { changed.fire(LOG_URI); const doc = await vscode.workspace.openTextDocument(LOG_URI); await vscode.window.showTextDocument(doc, { preview: true }); }

  // ---------- commands ----------
  const openPage = () => vscode.commands.executeCommand("kural.account", "remote");
  context.subscriptions.push(
    vscode.commands.registerCommand("kural.remote.setup", openPage),
    vscode.commands.registerCommand("kural.remote.pause", () => service.pause("paused")),
    vscode.commands.registerCommand("kural.remote.resume", async () => {
      if (!mine()) { vscode.window.showWarningMessage("Kural Remote serves another project. Open that folder to turn it on."); return; }
      const r = await service.resume();
      if (r.error) vscode.window.showWarningMessage(`Kural Remote: ${r.error}`);
    }),
    vscode.commands.registerCommand("kural.remote.lock", () => { service.lockNow(); vscode.window.setStatusBarMessage("Kural Remote: locked; your phone needs the unlock code again", 4000); }),
    vscode.commands.registerCommand("kural.remote.showLog", showLog),
    vscode.commands.registerCommand("kural.remote.menu", async () => {
      const v = service.view();
      const items = [
        v.on ? { label: "$(debug-pause) Pause", run: () => service.pause("paused") } : { label: "$(play) Turn on", run: () => vscode.commands.executeCommand("kural.remote.resume") },
        { label: "$(lock) Lock now", description: "your phone needs the unlock code again", run: () => vscode.commands.executeCommand("kural.remote.lock") },
        { label: "$(output) Show what was sent", run: showLog },
        { label: "$(settings-gear) Remote's settings", run: openPage },
      ];
      const pick = await vscode.window.showQuickPick(items, { title: "Kural Remote" });
      if (pick) pick.run();
    }));

  // ---------- Kural Settings' Remote section ----------
  const ui = {
    state() {
      const v = service.view();
      const root = ws.root();
      return { ...v, here: root ? path.basename(root) : null, trusted: vscode.workspace.isTrusted !== false, servesHere: mine(),
        problemText: v.problem ? WORDS[v.problem] || null : null, pausedText: v.paused ? PAUSED[v.paused] || v.paused : null,
        autoWarning: autoWarning("claude", true) };
    },
    async onPage(m, reply) {
      const answer = (what, r) => reply({ type: "remoteReply", what, ...(r || {}) });
      switch (m.type) {
        case "remoteBotFather": vscode.env.openExternal(vscode.Uri.parse(BOTFATHER)); return;
        case "remoteToken": {
          if (!mine()) return answer("token", { error: "Open the project folder you want to use from your phone (and trust it) first." });
          service.folder = ws.root();
          return answer("token", await service.setToken(String(m.token || ""), String(m.name || "")));
        }
        case "remotePairing": await service.start({ folder: ws.root() }); return answer("pairing", { data: await service.openPairing() });
        case "remotePair": await service.answerPairing(!!m.yes); return;
        case "remoteEnroll": return answer("enroll", { data: service.enroll() });
        case "remoteConfirmEnroll": return answer("confirmEnroll", service.confirmEnroll(String(m.code || "")) ? { ok: true } : { error: "That code didn't match. Check the time on your phone and try the newest code." });
        case "remoteConsent": service.folder = ws.root(); return answer("consent", await service.consent());
        case "remotePause": service.pause("paused"); return;
        case "remoteResume": return vscode.commands.executeCommand("kural.remote.resume");
        case "remoteLock": service.lockNow(); return;
        case "remoteLog": return showLog();
        case "remoteAwake": service.setAwake(!!m.on); return;
        case "remoteUnpair": {
          const ok = await vscode.window.showWarningMessage("Unpair your phone from Kural Remote?", { modal: true, detail: "Remote turns off. To use it again, pair a phone again." }, "Unpair");
          if (ok) await service.unpair();
          return;
        }
        case "remoteRemove": {
          const ok = await vscode.window.showWarningMessage("Remove Kural Remote from this computer?", { modal: true,
            detail: "Kural deletes the bot's token, the pairing, the unlock secret and the log (~/.kural/remote). The bot itself stays at Telegram: delete it in BotFather (/deletebot) too." }, "Remove");
          if (ok) await service.remove();
          return;
        }
        default: return;
      }
    },
  };
  if (page) page.remote = ui;
  return { service, ui, awake: () => service.isOn() && !!service.config.awake };
}

// The branch of the project's repository, from VS Code's Git extension (nothing when it isn't there).
function branchOf(root) {
  try {
    const ext = vscode.extensions.getExtension("vscode.git");
    const api = ext && ext.isActive && ext.exports && ext.exports.enabled !== false ? ext.exports.getAPI(1) : null;
    if (!api || !root) return "";
    const repo = api.repositories.find((r) => real(r.rootUri.fsPath) === real(root)) || api.repositories[0];
    return (repo && repo.state && repo.state.HEAD && repo.state.HEAD.name) || "";
  } catch { return ""; }
}

module.exports = { registerRemote };
