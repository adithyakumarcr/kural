// The bridge: a small extension in each project's workbench that links it with the Kural host. It does what the host asks
// (open, diff, save, problems, marks, look, terminal, Git, what he says) and tells it where he is. It can never answer a permission or
// send a chat message.
const vscode = require("vscode");
const { connect, projectOf } = require("./link");

function activate(context) {
  const project = projectOf(vscode.workspace.workspaceFile?.fsPath);
  if (!project) return;      // not a window of a Kural project
  const out = vscode.window.createOutputChannel("Kural", { log: true });
  let link = null;
  const send = (name, args) => !!link?.send(name, args);
  const editor = require("./editor")(context, send, () => marks.repaint()), look = require("./look")(context);
  require("./ask")(context, send);
  // Ctrl+K and Tab completion
  const log = (t) => out.info(t), ai = require("./ai")(send), ui = require("./ui"); ui.init(ai);
  const marks = require("./marks")(context, ai, editor.stale);
  const inline = require("./edit/inline")(context, { ai, send, log, hide: () => selection.hide() });
  const status = require("./status")(context, send);
  require("./tab")(context, ai, inline, status, send, log);
  require("./terminal")(context, ai, status, log);
  require("./explorer")(context, send).catch((e) => out.error(String(e)));
  const selection = require("./selection")(context, { busy: inline.open });
  require("./changed")(context, send).catch((e) => out.error(String(e)));
  require("./debug")(context);
  require("./beside")(context);
  require("./commit")(context, ai);
  require("./find")(context, ai, send);
  const computers = require("./computers")(context, send);
  const access = require("./access")(context, send);
  const messages = { ...editor.messages, ...marks.messages, ...look.messages, ...ai.messages, ...status.messages, ...computers.messages, ...require("./run")(context).messages, ...access.messages, ...require("./voice")(send).messages, ...require("./moved")(send, log).messages };
  // the Command Palette's way to what the page does
  for (const name of ["welcome", "look", "close"]) context.subscriptions.push(vscode.commands.registerCommand(`kuralBridge.do.${name}`, () => send("do", { name })));
  link = connect({
    globalStorage: context.globalStorageUri.fsPath, project, log: (t) => out.error(t),
    onOpen: () => { out.info("connected"); editor.hello(); },
    onClose: () => { ai.lost(); out.info("the host is gone; trying again"); },
    onMessage: (name, args) => messages[name]?.(args),
  });
  context.subscriptions.push(out, link);
}
module.exports = { activate, deactivate() {} };
