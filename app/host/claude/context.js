// What `claude` says about how full its conversation is (control request "get_context_usage", checked with 2.1.358), as the
// chat keeps it: it is on disk with the chat, so it is right after a restart too.
const NAMES = { messages: "Messages", memory_files: "Memory files", mcp_tools: "MCP tools", mcp_instructions: "MCP tools", system_tools: "System tools", system_prompt: "System prompt", skills: "Skills", custom_agents: "Agents", agents: "Agents" };
const ORDER = ["Messages", "Memory files", "MCP tools", "System tools", "System prompt", "Skills", "Agents", "Other", "Free space", "Kept for compacting"];

/** The answer of get_context_usage -> {used, window, compactAt, parts: [{t, n}]}, or null when it is something else. */
function read(r) {
  if (!r || !Array.isArray(r.categories) || !(r.totalTokens >= 0) || !(r.maxTokens > 0)) return null;
  const sum = {};
  for (const c of r.categories) {
    const t = c.kind === "free" ? "Free space" : c.kind === "buffer" ? "Kept for compacting" : c.kind === "used" ? NAMES[c.id] || "Other" : "";   // (deferred tools aren't in the conversation)
    if (t && c.tokens > 0) sum[t] = (sum[t] || 0) + c.tokens;
  }
  return { used: r.totalTokens, window: r.maxTokens, compactAt: r.isAutoCompactEnabled && r.autoCompactThreshold > 0 ? r.autoCompactThreshold : 0, parts: ORDER.filter((t) => sum[t]).map((t) => ({ t, n: sum[t] })) };
}
/** A program that has just taken a conversation up again doesn't know its window yet: until its first answer it says the one of the model (1M), not the one that
 *  counts here (400K). Until then the window the chat had stays, with the new numbers in it. */
function steady(now, was) {
  if (!now || !(was?.window > 0) || was.window === now.window) return now; const of = (l, t) => (l || []).find((x) => x.t === t)?.n || 0, kept = of(was.parts, "Kept for compacting"), free = was.window - now.used - kept, own = { "Free space": free, "Kept for compacting": kept };
  if (free < 0) return now; return { ...now, window: was.window, compactAt: was.compactAt || 0, parts: [...now.parts.filter((x) => !(x.t in own)), ...Object.entries(own).filter(([, n]) => n > 0).map(([t, n]) => ({ t, n }))] };
}
module.exports = { read, steady };
