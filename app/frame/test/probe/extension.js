// Only for the tests (KURAL_TEST_EXT in dev.sh), never packed. A private socket per workbench: the test sends JavaScript, `vscode` is there.
const vscode = require("vscode"), http = require("http"), path = require("path"), fs = require("fs"), AsyncFunction = (async () => {}).constructor;
exports.activate = () => {
  const dir = process.env.KURAL_TEST_PROBE, file = vscode.workspace.workspaceFile; if (!dir || !file) return; fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const sock = path.join(dir, /\/workspaces\/([^/]+?)(\.code-workspace)?(\/|$)/.exec(file.fsPath)[1] + ".sock"); try { fs.unlinkSync(sock); } catch {}      // the project's id
  const T = { stops: [] }; vscode.debug.registerDebugAdapterTrackerFactory("*", { createDebugAdapterTracker: () => ({ onDidSendMessage: (m) => m.type === "event" && m.event === "stopped" && T.stops.push(m.body) }) });
  http.createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)); req.on("end", async () => { let r; try { r = { v: await new AsyncFunction("vscode", "T", "require", b)(vscode, T, require) }; } catch (e) { r = { e: String(e.stack || e) }; } res.end(JSON.stringify(r) ?? "{}"); }); }).listen(sock, () => fs.chmodSync(sock, 0o600));
};
