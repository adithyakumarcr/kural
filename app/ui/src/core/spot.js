// What the search box knows by itself, and how well something fits what he typed. No page and no host here: tested in ui/test.

/** Every row of Kural's own Settings, with the words he may look for it by. row: what stands on the page. */
const at = (page, group, rows) => rows.map(([row, words]) => ({ page, group, row, words }));
export const SETTINGS = [
  ...at("Look", "Colours and themes", [["Theme", "dark light system mode appearance night day"], ["Background", "tone black grey neutral warm cool"], ["Colour", "color accent purple blue green hue highlight"], ["App font", "font typeface letters text"], ["Code font", "font monospace editor letters"], ["Text size", "font size bigger smaller large small letters"], ["Zoom", "scale bigger smaller window magnify"]]),
  ...at("AI", "AI", [["Claude", "account sign in out login limit usage plan model claude code"], ["ChatGPT", "codex openai account sign in login add ai limit"], ["Gemini", "google agy account sign in login add ai limit"]]),
  ...at("Roles", "Roles", [["New role", "role persona character critic teacher explorer mood agent who answers instructions"], ["Your roles", "roles list change delete"], ["Came with Kural", "roles explorer critic teacher code auditor tester writer"]]),
  ...at("KuralRules", "Kural Rules", [["New rule", "kural rules rule instruction always never prompt custom claude.md agents.md every all projects"], ["Your rules", "kural rules list change order switch off delete"]]),
  ...at("Voice", "Voice", [["Voice mode", "voice speech speak talk conversation aloud download remove alt k"], ["Microphone", "voice mic input level"], ["Speed", "voice speed faster slower reading rate"], ["Voice", "voice speaker who sounds"]]),
  ...at("Skills", "Skills", [["New skill", "skills slash command instructions prompt claude add write"], ["Your skills", "skills list switch off edit delete update slash commands"], ["Find skills", "skills search online download add brainstorming superpowers anthropic collection"], ["Add from an address", "skills github repo repository ssh https git url install"]]),
  ...at("Connectors", "Connectors", [["Add a connector", "connectors mcp server jira notion github figma linear database add connect tools"], ["Your connectors", "connectors mcp sign in switch off remove"]]),
  ...at("Shortcuts", "Shortcuts", [["New shortcut", "slash / own text snippet prompt template message save"], ["Your shortcuts", "slash list change delete own text"]]),
  ...at("Plugins", "Plugins", [["Your plugins", "plugin installed update remove switch off"], ["Browse", "plugin plugins install marketplace claude code codex skills agents"], ["Marketplaces", "plugin marketplace add repo source"]]),
  ...at("Devices", "Remote PC", [["Add a remote PC", "ssh device computer computers remote robot raspberry pi server terminal desktop"]]),
  ...at("General", "General", [["Notifications", "notify alert sound ring bell when away finished done ready"], ["Tab completion", "autocomplete suggestions ghost text inline off on terminal shell command line"], ["Keyboard shortcuts", "keys hotkeys keybindings"], ["Your data", "folder where stored files backup"], ["Log", "logs error debug"], ["Version", "about update release"]]),
];

/** A row that is only there once something else is on: the row to turn on first, else "". */
export const first = (r, ready) => (r.page !== "Voice" || r.row === "Voice mode" || ready ? "" : "Voice mode");

const word = (s) => s.toLowerCase().replace(/[.\s]+$/, "");
const SMALL = new Set("a an the of it its my me is are to in on for with when how do i can make set change turn put use".split(" "));
/** How well `q` fits a title, or else the other words of a row. 0: not at all. 100 = exactly it. */
export function score(q, title, words = "") {
  const s = word(q.trim()), t = word(title); if (!s) return 0;
  if (t === s) return 100;
  if (t.startsWith(s)) return 85 + Math.min(10, (10 * s.length) / t.length);
  if (t.includes(" " + s)) return 75;
  const all = `${t} ${words.toLowerCase()}`, typed = s.split(/\s+/), said = typed.filter((w) => !SMALL.has(w)), parts = said.length ? said : typed /* "speed of the voice", "make it light" */, has = (w) => all.split(/[\s./_-]+/).some((x) => x.startsWith(w));
  if (s.length > 2 && t.includes(s)) return 65;
  if (parts.every(has)) return parts.every((w) => t.includes(w)) ? 62 : 55;
  return 0;
}
/** A file: its name counts, then its path. `q` found it in the host's own fuzzy search, so it is never 0. */
export function fileScore(q, path) {
  const s = q.trim().toLowerCase(), letters = s.replace(/\s+/g, ""), low = path.toLowerCase(), name = low.split(/[\\/]/).pop();
  if (!s) return 0;
  if (name === s || low === s) return 120;
  if (name.replace(/\.[^.]+$/, "") === s) return 105;
  if (name.startsWith(s)) return 90 + Math.min(8, (8 * s.length) / name.length);
  if (name.includes(s)) return 72;
  if (low.includes(s)) return 58;
  const words = s.split(/\s+/);      // "api readme", "readme api": a folder and a name
  if (words.length > 1 && words.every((w) => low.includes(w)) && words.some((w) => name.includes(w))) return 57;
  // the letters in order, inside the name, say more than letters scattered over the path
  let i = 0; for (const c of name) if (c === letters[i]) i++;
  return i === letters.length ? 50 : 25;
}
/** Does this row fit well enough to stand before "Ask Kural"? A file does by a short form of its name too (srv, setjs), as in VS Code. */
export const fits = (r) => !!r.code || !!r.far || r.points >= (r.kind === "File" ? 50 : 54);
/** "preflow.py:12", "preflow.py L12", as Kural writes it -> {q: "preflow.py", line: 12}. "L12-L14" and "12-14" have an end: to */
export const lineOf = (s) => { const m = String(s).trim().match(/^(.+?)(?::|\s+L)(\d+)(?:-L?(\d+)|:\d+)?$/); return m ? { q: m[1], line: +m[2], ...(+m[3] > +m[2] ? { to: +m[3] } : {}) } : { q: String(s).trim(), line: 0 }; };
/** Lines as they are written everywhere: "L12", "L12-L14". */
export const places = (from, to) => `L${from}${to > from ? `-L${to}` : ""}`;
/** What voice says as words, "preflow.py, line 12 to 14", as it is written: "preflow.py L12-L14". */
export const inPlaces = (t) => String(t || "").replace(/(?:, )?\blines? (\d+)(?:(?: to |-)(\d+))?\b/gi, (m, a, b, at) => (at && m[0] === "," ? " " : "") + places(+a, +b || 0));
/** Is this a question, more than something to find? */
export function isQuestion(s) {
  const q = String(s).trim(), n = q.split(/\s+/).length;
  return /\?$/.test(q) || (n >= 3 && /^(how|why|where|what|when|which|who|can|could|does|do|is|are|should|explain)\b/i.test(q)) || n >= 6;
}
/** The text of a row cut at the typed words: [[text, marked]] */
export function marks(text, q) {
  const low = text.toLowerCase(), words = [...new Set(q.trim().toLowerCase().split(/\s+/).filter(Boolean))], on = new Array(text.length).fill(false);
  const whole = words.join(" "), find = whole && low.includes(whole) ? [whole] : words;
  for (const w of find) for (let i = low.indexOf(w); i >= 0; i = low.indexOf(w, i + w.length)) on.fill(true, i, i + w.length);
  const out = []; for (let i = 0; i < text.length; i++) { if (!out.length || out.at(-1)[1] !== on[i]) out.push(["", on[i]]); out.at(-1)[0] += text[i]; }
  return out;
}
/** The questions of the search box and their answers, as the beginning of a message in a chat. */
export const asTold = (talk, about) => talk.map(({ q, a }, i) => `${i ? "Then I asked" : `I asked about ${about}`}: ${q}\nThe quick answer was:\n\n${String(a).replace(/^/gm, "> ")}\n\n`).join("");
/** The settings an answer sends him to ("Settings > Voice > Speed"), for buttons under it. */
export function settingsIn(answer) {
  const out = [];
  for (const m of String(answer).matchAll(/Settings\s*>\s*[^>`\n]+>\s*([^`\n.,;:)]+)/g)) { const t = m[1].trim().toLowerCase(), r = SETTINGS.find((s) => t === s.row.toLowerCase() || t.startsWith(s.row.toLowerCase() + " ")); if (r && !out.includes(r)) out.push(r); }
  return out.slice(0, 4);
}
