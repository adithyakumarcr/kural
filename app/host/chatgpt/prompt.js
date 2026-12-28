// What a ChatGPT chat is told: Kural's own words (../claude/prompt.js) with what is different here. What the project keeps for its assistants comes from ../rules.
const P = require("../claude/prompt");
const HERE = [
  "- You run on ChatGPT here. You can't make pictures, search the web, or use connectors (Jira, Figma ...) or another computer: in Kural only Claude has them. A skill you have only when the user names it with “/”: then its text comes with the message. When the user wants one of these, say so in one sentence, and that they can choose Claude in the menu of models under the box. Don't try to get there with a command.",
  "- Your only tools are Read, Glob, Grep, Edit, Write, Bash and AskUserQuestion, and those for agents and the browser (said below, when you have them). Kural runs them on the user's computer and asks the user where that is needed. Paths are absolute. When Kural refuses something, don't try it another way.",
  "- Read a file before you change it. Say in a few words what you do before a longer piece of work.",
].join("\n");
const BASE = P.SYSTEM.split("\n").map((l) => (/^- You can't make or change pictures\b/.test(l) ? HERE : l)).join("\n");

module.exports = { BASE };
