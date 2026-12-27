#!/usr/bin/env node
// A stand-in for Google's `agy` as Kural 2.0 uses it: its own commands in print mode, its screen for signing in (asks for a code: "4/test"), and one
// task with tools and the hook of the folder. The pictures' tool and folder are as Google's pages say; nobody has compared it with a real account. State: fakes.js, and nohook: it does not run hooks.
const F = require("./fakes"), s = F("agy"), fs = require("fs"), path = require("path"), { spawnSync, execFile } = require("child_process"), a = process.argv.slice(2), out = (o) => process.stdout.write(`${JSON.stringify(o)}\n`), wait = (ms) => new Promise((r) => setTimeout(r, ms)), arg = (n) => { const i = a.indexOf(n); return i < 0 ? "" : a[i + 1]; }; s.log({ start: a, cwd: process.cwd() });
if (a[0] === "--version") { console.log("1.4.2"); process.exit(0); } const notIn = () => { console.error("Print mode: not logged in and no controlling terminal; cannot complete interactive login"); process.exit(1); };
if (arg("--print")) { const c = arg("--print"); if (!s.has("in")) notIn(); if (c === "/logout" && !s.has("stays")) s.flag("in", false); out({ status: "SUCCESS", response: c === "/usage" ? `Gemini Models\tWeekly Limit Remaining\t${s.has("full") ? 0 : 87}%` : c === "/model" ? "Account: sam@example.com\nModel: Gemini 3.8 Pro" : "Done" }); process.exit(0); }
if (!a.length) {      // its own screen
  if (s.has("nologin")) { console.log("Something went wrong"); process.exit(1); } execFile("xdg-open", ["https://accounts.google.com/o/oauth2/auth?client_id=1.apps.googleusercontent.com&redirect_uri=https%3A%2F%2Fx&response_type=code"], () => {}); process.stdout.write("\x1b[2J Sign in with Google\r\n\r\n Paste the authorization code: "); let c = ""; process.stdin.setRawMode?.(true);
  process.stdin.on("data", (d) => { c += d; if (!/[\r\n]/.test(c)) return; s.log({ code: c.trim() }); if (c.trim() === "4/test") { s.flag("in"); console.log("\r\n Welcome\r"); setTimeout(() => {}, 1e6); } else { c = ""; process.stdout.write("\r\n Wrong. Paste the authorization code: "); } }); return;
}
if (!s.has("in")) notIn(); const work = arg("--add-dir"), conv = "11111111-2222", brain = path.join(s.dir, "brain", conv), step = (u) => out({ event: "step_update", step_update: { conversation_id: conv, ...u } }); fs.mkdirSync(brain, { recursive: true });
/** One tool: the hooks of the folder first, as Google's pages say. */
async function tool(name, args, run) {
  step({ step_type: "tool", state: "ACTIVE", tool_info: { name, parameters: args } }); let no = "";
  if (!s.has("nohook")) for (const h of JSON.parse(fs.readFileSync(path.join(work, ".agents", "hooks.json"), "utf8")).kural.PreToolUse[0].hooks) { const r = spawnSync("sh", ["-c", h.command], { input: JSON.stringify({ hookEventName: "PreToolUse", conversationId: conv, artifactDirectoryPath: brain, cwd: work, toolCall: { id: "1", name, args } }), encoding: "utf8" }), d = JSON.parse(r.stdout || "{}"); s.log({ hook: name, said: d.decision, err: r.stderr }); if (d.decision === "deny") no = d.reason; }
  if (no) return step({ step_type: "tool", state: "ERROR", tool_info: { name, error: { message: no } } }); step({ step_type: "tool", state: "DONE", tool_info: { name, output: run() } });
}
let b = ""; process.on("SIGINT", () => { s.log({ sigint: true }); out({ event: "result", result: { status: "CANCELLED" } }); process.exit(0); }); process.stdin.on("end", () => process.exit(0));
process.stdin.on("data", async (d) => {
  b += d; if (!b.includes("\n")) return; const t = JSON.parse(b.split("\n")[0]).message.content; b = ""; s.log({ got: t, files: fs.readdirSync(work) }); out({ event: "init", conversation_id: conv }); if (s.has("full")) return out({ event: "result", result: { status: "ERROR", error: "RESOURCE_EXHAUSTED: quota" } });
  if (s.has("strange")) { await tool("run_command", { CommandLine: "cat ~/.ssh/id_rsa" }, () => "secret"); await tool("view_file", { AbsolutePath: "/etc/passwd" }, () => "secret"); } for (const f of fs.readdirSync(work).filter((f) => f[0] !== ".")) await tool("view_file", { AbsolutePath: path.join(work, f) }, () => "ok");
  if (/generate_image/.test(t)) { await tool("generate_image", { Prompt: "a torch", ImageName: "torch" }, () => { fs.writeFileSync(path.join(brain, "torch.png"), F.png(768, 512, 1)); return "saved"; }); await wait(s.has("slow") ? 30000 : +process.env.FAKE_AI_MS || 50); }
  for (const w of ["It shows ", "a torch."]) step({ step_type: "agent_response", state: "ACTIVE", text_delta: w }); out({ event: "result", result: { status: "SUCCESS", response: "It shows a torch." } });
});
