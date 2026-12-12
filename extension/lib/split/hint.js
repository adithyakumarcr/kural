// Multi-agent mode: is a message worth a plan? (no vscode; the chat and test/split-bench.live.js use it)
// Read from the user's own words and what they attached, never the built prompt (it carries rules, notes and context).
// A quick question or a small change is small: the chat's own Claude answers it, in its own session, with no plan (a plan
// that comes back as one task costs a whole extra run). A short go-ahead ("yes, do it") is never small: the work it means
// is in the conversation, not in its words. The word classifier is right about size 74 % of the time (lib/router): a
// wrong "small" only means no split, never a worse answer.
const { classify } = require("../router/policy");

// (The same go-aheads the Model Router reads as a continuation.)
const CONTINUE = /^\s*(yes|okay|ok|go ahead|continue|build it|do it|implement (it|that|the plan))\b/i;

// File names written in the message ("src/math.js", "README.md"): distinct ones. (Not "e.g." or a library's name.)
const FILE = /(?:^|[\s`'"(])((?:[\w.-]+\/)*[\w-]{2,}\.[a-z][a-z0-9]{1,5})(?=$|[\s`'",;:)!?]|\.(?:\s|$))/gi;
const NOT_FILES = /^(node|vue|next|nuxt|react|express|three|chart|d3|deno|bun|solid|ember|angular)\.js$/;
const namedFiles = (t) => new Set([...t.matchAll(FILE)].map((m) => m[1].toLowerCase()).filter((f) => !NOT_FILES.test(f))).size;

// text: your words; context: { files, chars, errors, elements } (the chat's routingContext). → { small, why }
function splitHint(text, context = {}) {
  const t = String(text || "");
  if (CONTINUE.test(t) && t.length < 200) return { small: false, why: "go-ahead" };
  const task = classify(t, context);
  // The files it names say more about how the work splits than the classifier's size: two or more → worth a plan
  // (a request that lists four files' changes read as "simple" to it); exactly one, and not complex → one agent's work.
  const files = namedFiles(t);
  if (files >= 2) return { small: false, why: `names ${files} files` };
  if (files === 1 && task.complexity !== "complex") return { small: true, why: "names one file" };
  const small = task.complexity === "simple" || (task.complexity === "standard" && (task.intent === "search" || task.intent === "explain"));
  return { small, why: `${task.complexity} ${task.intent}` };
}

module.exports = { splitHint, CONTINUE };
