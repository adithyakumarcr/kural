#!/usr/bin/env node
// A stand-in for the `claude` of an Enhance prompt run: it really starts the project server of --mcp-config and looks with it.
// What the request says decides: "clear" · "ask" (asks once) · "fail" · "slow" (waits) · else it looks and writes a prompt.
// FAKE_DIR/enhance.jsonl: how it was started, what it was sent, what the tools gave. FAKE_ENHANCE_MS: the pause between steps.
const fs = require("fs"), path = require("path"), { spawn } = require("child_process");
const args = process.argv.slice(2), arg = (n) => { const i = args.indexOf(n); return i < 0 ? "" : args[i + 1]; }, DIR = process.env.FAKE_DIR, PAUSE = +process.env.FAKE_ENHANCE_MS || 0;
if (args[0] === "--version") { console.log("2.1.326 (Claude Code)"); process.exit(0); }
const out = (o) => process.stdout.write(JSON.stringify(o) + "\n"), log = (o) => { if (DIR) { fs.mkdirSync(DIR, { recursive: true }); fs.appendFileSync(path.join(DIR, "enhance.jsonl"), JSON.stringify(o) + "\n"); } }, wait = () => new Promise((r) => setTimeout(r, PAUSE));
log({ start: args, cwd: process.cwd(), system: fs.readFileSync(arg("--system-prompt-file"), "utf8"), mcp: fs.readFileSync(arg("--mcp-config"), "utf8"), env: { ENABLE_TOOL_SEARCH: process.env.ENABLE_TOOL_SEARCH } });
let server = null, n = 0; const open = new Map();
function rpc(method, params) {
  if (!server) {
    const s = JSON.parse(fs.readFileSync(arg("--mcp-config"), "utf8")).mcpServers.kural_repo; let buf = "";
    server = spawn(s.command, s.args, { env: { ...process.env, ...s.env }, stdio: ["pipe", "pipe", "inherit"] });
    server.stdout.on("data", (d) => { buf += d; let i; while ((i = buf.indexOf("\n")) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); open.get(m.id)?.(m.result); } });
  }
  return new Promise((ok) => { const id = ++n; open.set(id, ok); server.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n"); });
}
async function look(name, input) {
  out({ type: "assistant", message: { model: "claude-x", content: [{ type: "tool_use", id: `t${++n}`, name: `mcp__kural_repo__${name}`, input }] } }); await wait();
  const r = await rpc("tools/call", { name, arguments: input }); log({ tool: name, got: r.content[0].text }); return r.content[0].text;
}
const done = (result, more = {}) => out({ type: "result", subtype: "success", result, ...more });
let asked = "";
async function turn(text) {
  log({ got: text });
  const request = /<request>\n([\s\S]*?)\n<\/request>/.exec(text)?.[1];
  if (request === undefined) return done(`<prompt>${asked}, as you said: ${(/- .*\? (.*)/.exec(text) || [])[1]}</prompt>`);
  asked = request; await wait();
  if (DIR && fs.existsSync(path.join(DIR, "offline"))) return done("API Error: Unable to connect to API (ENOTFOUND)", { is_error: true });
  if (/\bfail\b/.test(request)) return done("boom", { subtype: "error_during_execution", is_error: true });
  if (/\bslow\b/.test(request)) { await look("list_files", {}); return; }
  if (/\bclear\b/.test(request)) return done("<clear/>");
  if (/\bask\b/.test(request)) return done('<ask><q text="Where should it apply?"><o>Only the panel</o><o>Everywhere</o></q></ask>');
  await look("list_files", {}); const hit = await look("grep", { pattern: "def |function " });
  const file = /^([\w./-]+\.(?:py|js)):(\d+)/m.exec(hit); if (file) await look("read_file", { path: file[1] });
  done(`<prompt>${request[0].toUpperCase()}${request.slice(1)}.\n\nWhere: \`${file ? file[1] : "."}\` L${file ? file[2] : 1}, the first function there.\nDone when: it works and the tests pass.</prompt>`);
}
let buf = "";
process.stdin.on("data", (d) => {
  buf += d; let i;
  while ((i = buf.indexOf("\n")) >= 0) {
    const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1);
    if (m.type === "control_request") out({ type: "control_response", response: { subtype: "success", request_id: m.request_id, response: {} } });
    else if (m.type === "user") turn(m.message.content.filter((b) => b.type === "text").map((b) => b.text).join("\n"));
  }
});
process.stdin.on("end", () => { server?.kill(); process.exit(0); });
