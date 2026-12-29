// Shortcuts for messages: "/name" stands for a text the user wrote once. Pure: no disk, no host. The rules for a name and a text are those of
// Kural 1.x, word for word: every shortcut somebody has there works here under the same name.
const LIMITS = { name: 40, text: 4000 }, NAME = /^[a-z0-9][a-z0-9-]{0,39}$/;

/** What he types as a name ("PR summary", "/pr_summary") -> "pr-summary". "" when nothing is left. */
const nameOf = (s) => String(s ?? "").trim().replace(/^\/+/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, LIMITS.name).replace(/-+$/, "");
/** Why it can't be saved, or "". others: the names of the other ones. */
function problem(name, text, others = []) {
  if (!name) return "Give it a name: letters, digits and -, like pr-summary.";
  if (!NAME.test(name)) return `Use small letters, digits and - in the name, up to ${LIMITS.name} of them.`;
  if (!String(text || "").trim()) return "Write what it stands for.";
  if (String(text).trim().length > LIMITS.text) return `Keep the text to ${LIMITS.text} letters.`;
  return others.includes(name) ? `There is already a shortcut called /${name}.` : "";
}

/** Those of 1.x (`kural.chat.shortcuts`: [{name, text}]) beside the ones that are here.
 *  mine: [{name, text, fill?}]. was: name -> text of every one that came before: it doesn't come again, also when he deleted or changed it here.
 *  -> {list, was, n: how many came, renamed: [[was, is]], left: [sentences: what did not come]}. A "{" in an old text stays a "{": no `fill`. */
function bring(theirs, mine, was = {}) {
  const list = [...mine], seen = { ...was }, names = new Set(), other = [], bad = []; let n = 0;
  for (const s of Array.isArray(theirs) ? theirs : []) {
    const name = typeof s?.name === "string" ? s.name.trim().replace(/^\//, "") : "", text = typeof s?.text === "string" ? s.text.trim().slice(0, LIMITS.text) : "";
    if (!NAME.test(name) || !text) { bad.push(!name ? "one without a name" : !NAME.test(name) ? `“${name.slice(0, 60)}”, a name 1.3 did not take either` : `/${name}, which has no text`); continue; }
    if (names.has(name)) continue; names.add(name); if (Object.hasOwn(seen, name) && seen[name] === text) continue;      // 1.x also took the first of a name
    seen[name] = text; let to = name;
    for (let i = 2; list.some((x) => x.name === to && x.text !== text); i++) to = `${name.slice(0, LIMITS.name - `-${i}`.length)}-${i}`;
    if (list.some((x) => x.name === to)) continue;      // the same text is here already
    list.push({ name: to, text }); n++; if (to !== name) other.push([`/${name}`, `/${to}`]);
  }
  const left = [];
  if (bad.length) left.push(`${bad.length > 1 ? `${bad.length} shortcuts` : "1 shortcut"} of 1.3 could not come along: ${bad.slice(0, 5).join("; ")}${bad.length > 5 ? "; and more" : ""}.`);
  return { list, was: seen, n, renamed: other, left };
}
/** The list out of a settings.json that can't be read as a whole: a bracket is missing somewhere. parse: JSON with comments. null: it isn't in there. */
function salvage(text, parse) {
  const at = /"kural\.chat\.shortcuts"\s*:\s*/.exec(String(text || "")); if (!at) return null;
  const out = [], s = text.slice(at.index + at[0].length); if (s[0] !== "[") return []; let deep = 0, from = 0, str = false;
  for (let i = 1; i < s.length; i++) {
    const c = s[i]; if (str) { if (c === "\\") i++; else if (c === '"' || c === "\n") str = false; continue; }
    if (c === '"') str = true; else if (c === "/" && s[i + 1] === "/") i = (s.indexOf("\n", i) + 1 || s.length) - 1; else if (c === "{") { if (!deep++) from = i; }
    else if (c === "}" && deep && !--deep) { try { out.push(parse(s.slice(from, i + 1))); } catch { out.push({}); } } else if (c === "]" && !deep) break;
  }
  return out;
}
module.exports = { LIMITS, NAME, nameOf, problem, bring, salvage };
