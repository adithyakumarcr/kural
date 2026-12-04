// The Explorer's views back in the Explorer. The Projects bar (removed Dec 2026) had moved them, once, into its own side bar
// container with VS Code's `vscode.moveViews`, and VS Code remembers that per user. Its container is gone now, so they are
// moved back to the Explorer's own container, once, for people who had them moved; then the old keys are cleared.
// No vscode inside: `commands` is vscode.commands (or a stand-in), `state` is a globalState-like store.
const EXPLORER = "workbench.view.explorer";
const VIEWS = ["workbench.explorer.fileView", "workbench.explorer.openEditorsView", "outline", "timeline", "npm"];
const OLD_KEYS = ["kural.projects.explorerMerged.v1", "kural.projects.explorerMoved.v2", "kural.projects.quietViews.v1"];

async function bringExplorerHome({ commands, state, log = () => {} }) {
  const moved = Array.isArray(state.get(OLD_KEYS[1])) ? state.get(OLD_KEYS[1]) : state.get(OLD_KEYS[0]) ? VIEWS.slice(0, 4) : [];
  if (!moved.length && !OLD_KEYS.some((k) => state.get(k) !== undefined)) return { moved: [] };
  let have = [];
  try { have = await commands.getCommands(); } catch (e) { log(`explorer: ${e.message}`); }
  if (!have.includes("vscode.moveViews")) { log("explorer: this VS Code has no vscode.moveViews; the Explorer's views stay where they are"); return { moved: [], missing: true }; }
  const back = [];
  for (const id of VIEWS.filter((v) => moved.includes(v))) {
    try { await commands.executeCommand("vscode.moveViews", { viewIds: [id], destinationId: EXPLORER }); back.push(id); }
    catch (e) { log(`explorer: ${id}: ${e.message}`); }
  }
  for (const k of OLD_KEYS) try { await state.update(k, undefined); } catch (e) { log(`explorer: ${e.message}`); }
  return { moved: back };
}

module.exports = { bringExplorerHome, EXPLORER, VIEWS, OLD_KEYS };
