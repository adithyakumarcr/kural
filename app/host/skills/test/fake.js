// What the stand-in for Claude Code (../../claude/test/fake-claude.js) knows of skills and connectors. Its settings are in CLAUDE_CONFIG_DIR, as with the real one.
// An address decides how its server is: "login" in it: it needs a sign-in (done once FAKE_DIR/signed holds its name), "broken": it fails. FAKE_DIR/cloud: names from claude.ai, one a line.
const fs = require("fs"), path = require("path");
const json = (f) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return {}; } }, conf = () => path.join(process.env.CLAUDE_CONFIG_DIR, ".claude.json"), DIR = process.env.FAKE_DIR, has = (n) => fs.existsSync(path.join(DIR, n));
const settings = (args) => { const i = args.indexOf("--settings"); return i < 0 ? {} : json(args[i + 1]); };
/** claude mcp ... -> true: it was that. */
function command(args, log) {
  if (args[0] !== "mcp") return false; const [, what, , scope, name, given] = args, c = json(conf()), l = (c.mcpServers ||= {});
  const end = (code, t) => { log({ mcp: args }); (code ? process.stderr : process.stdout).write(`${t}\n`); process.exit(code); };
  if (what === "add-json") { const v = given === "-" ? fs.readFileSync(0, "utf8") : given; if (l[name]) end(1, `MCP server ${name} already exists in ${scope} config`); l[name] = JSON.parse(v); fs.writeFileSync(conf(), JSON.stringify(c), { mode: 0o600 }); end(0, `Added ${name}`); }
  if (what === "remove") { if (!l[name]) end(1, `No MCP server found with name: ${name}`); delete l[name]; fs.writeFileSync(conf(), JSON.stringify(c)); end(0, "Removed"); }
  end(1, "unknown command");
}
const signed = () => (has("signed") ? fs.readFileSync(path.join(DIR, "signed"), "utf8").split("\n") : []);
function servers(args) {
  const strict = args.includes("--strict-mcp-config"), off = new Set((settings(args).deniedMcpServers || []).map((x) => x.serverName)), l = strict ? [] : [...Object.entries(json(conf()).mcpServers || {}), ...Object.entries(json(path.join(process.cwd(), ".mcp.json")).mcpServers || {}), ...(has("cloud") ? fs.readFileSync(path.join(DIR, "cloud"), "utf8").split("\n").filter(Boolean).map((n) => [n, { type: "claudeai-proxy", url: "https://claude.ai/x" }]) : [])];
  return l.filter(([n]) => !off.has(n)).map(([name, s]) => { const u = `${s.url || ""} ${s.command || ""}`, status = /broken/.test(u) ? "failed" : /login/.test(u) && !signed().includes(name) ? "needs-auth" : "connected"; return { name, status, config: { type: s.type || "stdio", url: s.url, command: s.command, args: s.args }, ...(status === "failed" ? { error: "connect ECONNREFUSED 127.0.0.1:9\n  at x" } : {}), tools: status === "connected" ? [{ name: "look" }, { name: "find" }] : [] }; });
}
/** The answer to a control request, or null: none of these. */
function control(r, args) {
  if (r.subtype === "mcp_status") return { mcpServers: servers(args) }; if (r.subtype === "mcp_authenticate") return has("nosign") ? null : { authUrl: `https://login.example.com/authorize?for=${r.serverName}`, requiresUserAction: true };
  if (r.subtype === "reload_skills") { fs.appendFileSync(path.join(DIR, "log.jsonl"), `${JSON.stringify({ reload: true, chat: args.includes("--append-system-prompt-file") })}\n`); const off = settings(args).skillOverrides || {}; return { skills: [{ name: "mine", description: "x", source: "user" }, { name: "security-review", description: "Looks for holes in the changes", argumentHint: "[path]" }, { name: "init", description: "Writes a CLAUDE.md" }, { name: "keybindings-help", description: "Keys of the terminal" }, { name: "plug:deploy", description: "x" }].filter((s) => off[s.name] !== "off") }; }
  return null;
}
/** The skill it writes from a sentence. */
const written = () => (has("skill.txt") ? fs.readFileSync(path.join(DIR, "skill.txt"), "utf8") : "name: seam-report\ndescription: Writes a short report of a weld seam. Use it when the user asks for one.\n---\n1. Find the last run of the seam in the project’s logs.\n2. Compare its current and speed with the settings.\n3. Write five lines: what was welded, what was off, what to look at.\n");
module.exports = { written, command, control, settings };
