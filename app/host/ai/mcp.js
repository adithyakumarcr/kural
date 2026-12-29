// The tools of Kural itself for Claude (an MCP server, one per chat, made like devices/mcp.js): ask another AI, lead agents, and use the browser. It only passes the call on
// to Kural (bridge.js), which does it when exactly this call was just let through. No login ever comes here.
// Env: KURAL_AI_SOCKET (where Kural listens), KURAL_AI_TOKEN (which chat this is), KURAL_AI_LEAD (it may lead agents; Kural checks that itself, too), KURAL_AI_WEB (there is a browser), KURAL_AI_CREW (it is an agent: it may write to the others).
const net = require("net"), claudes = ({ input, ...t }) => ({ ...t, inputSchema: input }), AGENTS = require("../claude/policy/agents").TOOLS.map(claudes), CREW = require("../claude/policy/agents").CREW.map(claudes), PAGES = require("../browser/tools").TOOLS.map(claudes);
const TOOL = {
  name: "ask_other_ai",
  description: "Ask another AI of the user, ChatGPT or Gemini, to do one task: to make or change a picture (photo, illustration, logo, icon as PNG), or what the user wants from it by name. " +
    "Not for your own work: text, code, SVG, HTML, diagrams. Kural asks the user on a card each time. The other AI sees only `task` and copies of `files`, nothing of this chat or the project. Pictures come back as files (the user sees them in the chat already); copy them to where they belong.",
  inputSchema: { type: "object", properties: {
    ai: { type: "string", enum: ["ChatGPT", "Gemini"], description: "The one the user named, else ChatGPT" },
    kind: { type: "string", enum: ["picture", "answer"], description: "picture: it makes or changes a picture. answer: it answers in words" },
    task: { type: "string", description: "All it needs to know, complete in itself: what to do, and for a picture what it shows, style, colours, size and form. No passwords, no names of the user's machines." },
    why: { type: "string", description: "For the user, on the card: one short sentence why, in their language" },
    files: { type: "array", items: { type: "string" }, description: "Absolute paths of the files it needs, e.g. the picture to change. Most tasks need none" },
  }, required: ["ai", "kind", "task", "why"] },
};
const TOOLS = [TOOL, ...(process.env.KURAL_AI_LEAD ? AGENTS : []), ...(process.env.KURAL_AI_CREW ? CREW : []), ...(process.env.KURAL_AI_WEB ? PAGES : [])];
function ask(tool, args) {
  return new Promise((resolve) => {
    let buf = "", done = false; const end = (r) => { if (!done) { done = true; resolve(r); try { c.destroy(); } catch { /* closed */ } } }, c = net.connect(process.env.KURAL_AI_SOCKET || ""); c.setEncoding("utf8");
    c.on("connect", () => c.write(`${JSON.stringify({ token: process.env.KURAL_AI_TOKEN || "", tool, args })}\n`)); c.on("data", (d) => { buf += d; const i = buf.indexOf("\n"); if (i >= 0) { try { end(JSON.parse(buf.slice(0, i))); } catch { end({ text: "Kural sent a reply it couldn't read.", isError: true }); } } });
    c.on("error", (e) => end({ text: `Kural isn't reachable (${e.code || e.message}).`, isError: true })); c.on("close", () => end({ text: "Kural closed the connection.", isError: true }));
  });
}
const send = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
async function handle({ id, method, params }) {
  if (id === undefined) return; const result = (r) => send({ jsonrpc: "2.0", id, result: r });
  if (method === "initialize") return result({ protocolVersion: params?.protocolVersion || "2024-11-05", capabilities: { tools: {} }, serverInfo: { name: "kural", version: "2" } }); if (method === "tools/list") return result({ tools: TOOLS }); if (method === "ping") return result({});
  if (method === "tools/call") { if (!TOOLS.some((t) => t.name === params?.name)) return result({ content: [{ type: "text", text: "There is no such tool." }], isError: true }); const r = await ask(params.name, params.arguments || {}); return result({ content: [{ type: "text", text: String(r.text || "") }, ...(r.pics || []).map((p) => ({ type: "image", data: p.data, mimeType: p.type }))], isError: !!r.isError }); }
  send({ jsonrpc: "2.0", id, error: { code: -32601, message: `Unknown method ${method}` } });
}
let b = ""; process.stdin.setEncoding("utf8");
process.stdin.on("data", (d) => { b += d; for (let i; (i = b.indexOf("\n")) >= 0;) { const l = b.slice(0, i).trim(); b = b.slice(i + 1); let m = null; try { m = JSON.parse(l); } catch { continue; } handle(m).catch((e) => m.id !== undefined && send({ jsonrpc: "2.0", id: m.id, error: { code: -32603, message: e.message } })); } });
process.stdin.on("end", () => process.exit(0));
