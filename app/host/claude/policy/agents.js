// The tools with which a chat leads agents (claude/agents.js): what they are, and who may call them. permission-policy.js asks here first, as with ./other.js.
// A chat may, in every mode and without a card: starting one is nothing by itself, and everything an agent does then asks here like any other chat, never with
// more than the chat that leads it may. An agent may not: no agents of agents. (No other module here: the tool server, ai/mcp.js, reads it too.)
// How many there are and how many work at once is up to the user: no number here says "at most". Only the length of a text has an end, and a call for more than
// SLIP agents is taken for a slip of the pen.
const SLIP = 10000, TASK = 100000, NAME = 80, str = (description) => ({ type: "string", description }), obj = (properties, required = []) => ({ type: "object", properties, required, additionalProperties: false });
const TOOLS = [
  { name: "start_agents", description: "Starts agents: helpers that work at the same time, each on one part of the job, in the same folders as you. As many as the user says, without an upper limit, and without asking them before. An agent knows nothing of this chat: its task must say everything it needs. Two agents can't change the same file at the same time: divide the work by files. Returns when all are done, with a report of each (or at once, with wait: false).",
    input: obj({ agents: { type: "array", minItems: 1, description: "One entry for each agent. For many agents with the same kind of task write one entry with `each` or `count` instead of many entries", items: obj({
      name: str("One to three words that say its part, for the user: \"Backend\", \"Tests\". With `each` or `count` it may contain {each} or {n}, else a number is added"),
      task: str("The whole task, complete in itself: the goal, what is known already, which files are its own, what it must leave alone, how it can check its work, what its report must say. With `each` or `count`: {each} stands for its own piece, {n} for its number"),
      files: { type: "array", items: { type: "string" }, description: "The files or folders it will change, when you know them. They are kept for it while it works. May contain {each} and {n}" },
      model: str("Only when it should not be yours: one of the user's models by its name. A small, clear part can go to a smaller, faster model"),
      role: str("The point of view it works from: one of the user's roles by its name, or a few words of your own (\"a critic\", \"a tax lawyer\")"),
      each: { type: "array", items: { type: "string" }, description: "One agent for every piece in this list (files, topics, questions), all with this task" },
      count: { type: "integer", description: "So many agents with this same task" } }, ["name", "task"]) },
      wait: { type: "boolean", description: "false: returns at once, and you go on with a part of your own while they work. Then wait_for_agents" } }, ["agents"]) },
  { name: "wait_for_agents", description: "Waits for your agents and returns the reports you don't have yet. Call it after start_agents came back early, and after tell_agent. Never wait with a command (sleep) instead.", input: obj({ until: { type: "string", enum: ["all", "next"], description: "all (when you say nothing): until all are done. next: until one more is done, to check it and send it on while the others work" } }) },
  { name: "tell_agent", description: "Says something to one of your agents: a correction while it works, or more work when it is done (it still knows what it did). Returns at once; then wait_for_agents.", input: obj({ name: str("Its name, or \"all\" for all that work now"), message: str("What it must know") }, ["name", "message"]) },
  { name: "read_report", description: "The whole report of one of your agents, when it was cut in the list of reports.", input: obj({ name: str("Its name") }, ["name"]) },
  { name: "stop_agent", description: "Stops one of your agents. What it changed stays.", input: obj({ name: str("Its name, or \"all\"") }, ["name"]) },
  // agents who talk with each other (claude/group.js)
  { name: "start_conversation", description: "Lets agents talk with each other like in a group chat; the user watches and can write in it. Returns at once; then end your answer. You hear what was said when it is over.",
    input: obj({ topic: str("What it is about, and all they must know: the situation, the goal, the language. They know nothing of this chat"),
      who: { type: "array", minItems: 2, description: "In the order they begin", items: obj({ name: str("Short"), role: str("As in start_agents"), brief: str("What only this one knows or wants"), model: str("As in start_agents") }, ["name"]) },
      turns: { type: "integer", description: "Messages in all, only when the user said it" }, until_stopped: { type: "boolean", description: "true: without an end" }, opening: str("A first message to all, if needed") }, ["topic", "who"]) },
  { name: "lead_conversation", description: "What the user asks of the conversation in this chat. go: on, also after its end.", input: obj({ do: { type: "string", enum: ["say", "pause", "go", "stop"] }, message: str("say: the words"), to: str("say: only for this one"), turns: { type: "integer", description: "go: so many turns more" } }, ["do"]) },
], NAMES = TOOLS.map((t) => t.name);
/** What an agent has, and nobody else: a word to those who work beside it. */
const CREW = [{ name: "message_agents", description: "Writes to another agent that works beside you, or to all of them: something they need to know now (a name you changed, a route that is ready, a question about their part). They read it at their next step. Not for your report.", input: obj({ to: str("Its name, or \"all\""), message: str("Short and complete in itself") }, ["to", "message"]) }], CREW_NAMES = CREW.map((t) => t.name), SPEAKERS = 12;
const RE = new RegExp(`^(?:mcp__kural__)?(${[...NAMES, ...CREW_NAMES].join("|")})$`);
/** Which of them a tool is, or "". */
const teamTool = (tool) => RE.exec(tool || "")?.[1] || "";
const size = (a) => (Array.isArray(a?.each) ? a.each.length : a?.count ?? 1);
/** One entry for each agent: what `each` and `count` stand for. */
function spread(agents) {
  return agents.flatMap((a) => {
    const { each, count, ...one } = a; if (!each && count === undefined) return [one]; const l = each || Array.from({ length: count }, () => ""), fill = (t, x, n) => String(t).replace(/\{(each|n)\}/g, (_, k) => (k === "n" ? String(n) : x));
    return l.map((x, i) => { const n = i + 1, says = /\{(each|n)\}/; return { ...one, name: says.test(a.name) ? fill(a.name, x, n) : l.length > 1 ? `${a.name} ${n}` : a.name, task: each && !a.task.includes("{each}") ? `${fill(a.task, x, n)}\n\nYour own piece of it: ${x}` : says.test(a.task) ? fill(a.task, x, n) : l.length > 1 ? `${a.task}\n\n(You are number ${n} of ${l.length} with this same task.)` : a.task, ...(a.files ? { files: a.files.map((f) => fill(f, x, n)) } : {}) }; });
  });
}
/** agent: the chat is one itself. null: none of these tools. */
function onAgents(tool, input = {}, agent = false) {
  const t = teamTool(tool); if (!t) return null; const no = (message) => ({ deny: true, message }), text = (x, n) => typeof x === "string" && !!x.trim() && x.length <= n, list = (l, n) => Array.isArray(l) && l.every((x) => text(x, n));
  if (CREW_NAMES.includes(t)) return !agent ? no("Use tell_agent for your agents.") : !text(input?.to, 200) ? no("to must be the name of an agent, or all.") : !text(input.message, 20000) ? no("message must be a text of at most 20000 letters.") : { allow: true, team: t };
  if (agent) return no("You are an agent yourself, so you can't start or lead agents. Do your part, and say in your report what is left."); if (!input || typeof input !== "object" || Array.isArray(input)) return no("The input is no object.");
  if (t === "start_agents") {
    const l = input.agents; if (!Array.isArray(l) || !l.length) return no("agents must be a list of {name, task}.");
    for (const a of l) {
      if (!a || typeof a !== "object" || !text(a.name, 200)) return no("Every agent needs a name."); const who = `"${String(a.name).slice(0, NAME)}"`; if (!text(a.task, TASK)) return no(`${who} needs a task of at most ${TASK} letters.`); if (a.files !== undefined && !list(a.files, 1000)) return no("files must be a list of paths.");
      for (const k of ["model", "role"]) if (a[k] !== undefined && typeof a[k] !== "string") return no(`${k} must be a name.`); if (a.each !== undefined && (!list(a.each, TASK) || !a.each.length)) return no("each must be a list of texts."); if (a.count !== undefined && (!Number.isInteger(a.count) || a.count < 1)) return no("count must be a whole number from 1."); if (a.each && a.count > 1) return no("Give either each or count, not both.");
    }
    const n = l.reduce((s, a) => s + size(a), 0); if (n > SLIP) return no(`${n} agents in one call looks like a slip. If the user really wants that many, start them in several calls.`); if (input.wait !== undefined && typeof input.wait !== "boolean") return no("wait must be true or false.");
  }
  if (t === "start_conversation") {
    const l = input.who; if (!text(input.topic, TASK)) return no("topic must be a text."); if (!Array.isArray(l) || l.length < 2) return no("who must name at least two."); if (l.length > SPEAKERS) return no(`At most ${SPEAKERS} can talk with each other.`);
    for (const w of l) { if (!w || typeof w !== "object" || !text(w.name, 200)) return no("Everybody needs a name."); for (const k of ["role", "brief", "model"]) if (w[k] !== undefined && (typeof w[k] !== "string" || w[k].length > TASK)) return no(`${k} must be a text.`); }
    if (input.turns !== undefined && (!Number.isInteger(input.turns) || input.turns < 1 || input.turns > SLIP)) return no("turns must be a whole number from 1."); if (input.until_stopped !== undefined && typeof input.until_stopped !== "boolean") return no("until_stopped must be true or false."); if (input.opening !== undefined && (typeof input.opening !== "string" || input.opening.length > TASK)) return no("opening must be a text.");
  }
  if (t === "lead_conversation") { if (!["say", "pause", "go", "stop"].includes(input.do)) return no("do must be say, pause, go or stop."); if (input.do === "say" && !text(input.message, 20000)) return no("message must be a text."); if (input.to !== undefined && typeof input.to !== "string") return no("to must be a name."); if (input.turns !== undefined && (!Number.isInteger(input.turns) || input.turns < 0 || input.turns > SLIP)) return no("turns must be a whole number."); }
  if (t === "wait_for_agents" && input.until !== undefined && !["all", "next"].includes(input.until)) return no("until must be all or next.");
  if (t === "tell_agent" && !text(input.message, TASK)) return no(`message must be a text of at most ${TASK} letters.`); if (["tell_agent", "stop_agent", "read_report"].includes(t) && !text(input.name, 200)) return no("name must be the name of one of your agents.");
  return { allow: true, team: t };
}
module.exports = { TOOLS, NAMES, CREW, CREW_NAMES, NAME, teamTool, onAgents, spread };
