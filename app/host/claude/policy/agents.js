// The tools with which a chat leads agents (claude/agents.js): what they are, and who may call them. permission-policy.js asks here first, as with ./other.js.
// A chat may, in every mode and without a card: starting one is nothing by itself, and everything an agent does then asks here like any other chat, never with
// more than the chat that leads it may. An agent may not: no agents of agents. (No other module here: the tool server, ai/mcp.js, reads it too.)
const CALL = 8, TASK = 20000, NAME = 80, str = (description) => ({ type: "string", description }), obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const TOOLS = [
  { name: "start_agents", description: `Starts agents: helpers that work at the same time as each other, each on one part of the job, in the same folders as you. Returns when all are done, with a report of each. Use it when the user asks for agents ("do this with three agents"), and by yourself only when the job clearly falls into independent parts that are each worth some minutes; a small job is faster alone. Three are a good number, ${CALL} the most in one call; four work at a time, the others wait for a place. They start at once: don't ask the user before. An agent knows nothing of this chat: its task must say everything it needs. Two agents can't change the same file: divide the work by files.`,
    input: obj({ agents: { type: "array", minItems: 1, maxItems: CALL, items: obj({ name: str("One to three words that say its part, for the user: \"Backend\", \"Tests\""), task: str("The whole task, complete in itself: the goal, what is known already, which files are its own, what it must leave alone, how it can check its work, what its report must say"), files: { type: "array", items: { type: "string" }, description: "The files it will change, when you know them" }, model: str("Only when it should not be yours: one of the user's models by its name. A small, clear part can go to a smaller, faster model") }, ["name", "task"]) } }, ["agents"]) },
  { name: "wait_for_agents", description: "Waits until all your agents are done and returns the reports you don't have yet. Call it after start_agents came back early because the user wrote something, and after tell_agent. Never wait with a command (sleep) instead.", input: obj({}) },
  { name: "tell_agent", description: "Says something to one of your agents: a correction while it works, or more work when it is done (it still knows what it did). Returns at once; then wait_for_agents.", input: obj({ name: str("Its name"), message: str("What it must know") }, ["name", "message"]) },
  { name: "stop_agent", description: "Stops one of your agents. What it changed stays.", input: obj({ name: str("Its name") }, ["name"]) },
], NAMES = TOOLS.map((t) => t.name), RE = new RegExp(`^(?:mcp__kural__)?(${NAMES.join("|")})$`);
/** Which of them a tool is, or "". */
const teamTool = (tool) => RE.exec(tool || "")?.[1] || "";
/** agent: the chat is one itself. null: none of these tools. */
function onAgents(tool, input = {}, agent = false) {
  const t = teamTool(tool); if (!t) return null; const no = (message) => ({ deny: true, message }), text = (x, n) => typeof x === "string" && !!x.trim() && x.length <= n;
  if (agent) return no("You are an agent yourself, so you can't start or lead agents. Do your part, and say in your report what is left."); if (!input || typeof input !== "object" || Array.isArray(input)) return no("The input is no object.");
  if (t === "start_agents") {
    const l = input.agents; if (!Array.isArray(l) || !l.length) return no("agents must be a list of {name, task}."); if (l.length > CALL) return no(`At most ${CALL} agents in one call.`);
    for (const a of l) { if (!a || typeof a !== "object" || !text(a.name, 200)) return no("Every agent needs a name."); if (!text(a.task, TASK)) return no(`"${String(a.name).slice(0, NAME)}" needs a task of at most ${TASK} letters.`); if (a.files !== undefined && (!Array.isArray(a.files) || a.files.length > 50 || a.files.some((f) => !text(f, 1000)))) return no("files must be a list of paths."); if (a.model !== undefined && typeof a.model !== "string") return no("model must be the name of a model."); }
  }
  if (t === "tell_agent" && !text(input.message, TASK)) return no(`message must be a text of at most ${TASK} letters.`); if ((t === "tell_agent" || t === "stop_agent") && !text(input.name, 200)) return no("name must be the name of one of your agents.");
  return { allow: true, team: t };
}
module.exports = { TOOLS, NAMES, NAME, teamTool, onAgents };
