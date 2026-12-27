// Menus, questions and messages of the bridge in Kural's own look: the host passes them to the page, which draws them above
// the workbench and answers. Without the host or the page they come the old way, in VS Code's look.
const vscode = require("vscode");

const LONG = 10 * 60000;      // a question waits for him
let ai = null, own = 0;      // own: questions that stand in VS Code's look now
const init = (a) => { ai = a; };
const asked = async (args, token) => (ai ? ai.ask("ui", args, token, LONG) : null);
/** Where the status bar item stands (or what he pressed last): {x, y, w, h} in the workbench, or nothing. */
const where = async (id) => { try { return (await vscode.commands.executeCommand("_kural.where", id)) || undefined; } catch { return undefined; } };

/** items: [{t, on?}] -> the index of the chosen one, or undefined. statusId: the status bar item it belongs to. */
async function menu(title, items, statusId) {
  const at = statusId ? await where(statusId) : undefined;
  const r = await asked({ kind: "menu", t: title, items: items.map((i) => ({ t: i.t, ...(i.on ? { on: true } : {}) })), ...(at ? { at } : {}) });
  if (r?.ok) return Number.isInteger(r.v) && items[r.v] ? r.v : undefined;
  const pick = await vscode.window.showQuickPick(items.map((i, n) => ({ label: i.t, n })), { placeHolder: title });
  return pick?.n;
}
/** A question with buttons, the first one is the main one -> the chosen words, or undefined (Esc, closed). put with self: nobody asked for it, it comes by
 *  itself: a key he was typing is no answer to it (app/ui, Asked.vue). token: takes the question away when there is nothing left to decide. */
const ask = (text, ...buttons) => put(text, buttons);
async function put(text, buttons, self, token) {
  const r = await asked({ kind: "ask", t: text, items: buttons, ...(self ? { calm: true } : {}) }, token);
  if (token?.isCancellationRequested) return undefined;
  if (r?.ok) return buttons.includes(r.v) ? r.v : undefined;
  own++; try { return await vscode.window.showWarningMessage(text, ...buttons); } finally { own--; }
}
/** One sentence he should read. warn: something went wrong (only the old way has a sign for that). */
async function say(text, warn) {
  const r = await asked({ kind: "say", t: text });
  if (!r?.ok) (warn ? vscode.window.showWarningMessage : vscode.window.showInformationMessage)(text);
}
module.exports = { init, menu, ask, put, say, where, own: () => own > 0 };
