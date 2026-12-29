// What Kural says about a page: the steps in the chat, the cards, and what the AI gets. Words of the page are quoted and short on a card, and never leave their tags for the AI.
const { one, words: quote } = require("../claude/policy/browser"), { failed } = require("../../protocol/pages.mjs"), and = (l) => (l.length < 2 ? l.join("") : `${l.slice(0, -1).join(", ")} and ${l.at(-1)}`), { calm } = require("../claude/policy/clicks"), low = (t) => t.charAt(0).toLowerCase() + t.slice(1);
const WIDE = { full: "full", tablet: "a tablet’s", phone: "a phone’s" };

/** One step, for the person: "Fills in 4 fields, then clicks “Save”". What was typed is never in it. f: what the page said about it. */
function step(t, i, f = {}, name = "the page") {
  if (t === "browser_open") return i.go === "close" ? "Closes the page" : i.go === "back" ? "Goes back" : i.go === "reload" ? "Loads it again" : i.width && !i.url && f.url ? `Looks at it in ${WIDE[i.width]} width` : `Opens ${name}`;
  if (t === "browser_look") return i.wait ? `Waits for ${quote(i.wait, 40)}` : i.find ? `Looks for ${quote(i.find, 40)}` : i.picture ? "Looks at a picture of it" : "Reads the page";
  const p = f.fill || [], a = f.act, l = p.map((x) => (x.label ? quote(x.label, 40) : "a field")), fills = !p.length ? "" : p.length > 3 ? `Fills in ${p.length} fields` : `Fills in ${and(l)}`;
  const label = a?.label ? quote(a.label, 60) : "", does = !a ? "" : a.do === "click" ? `Clicks ${label || "a part without words"}` : a.do === "key" ? `Presses ${one(a.name || i.key, 20)}` : a.do === "scroll" ? "Scrolls" : a.do === "file" ? `Adds ${one(String(i.file?.path || "a file").split(/[\\/]/).pop(), 60)}` : a.do === "answer" ? (a.ok ? "Says OK to its question" : "Says no to its question") : a.do === "at" ? (a.drag ? "Drags in the drawing" : "Clicks in the drawing") : "";
  return [fills, does].filter(Boolean).join(", then ").replace(/, then (.)/, (_, c) => `, then ${c.toLowerCase()}`) || "Works in the page";
}

const NOT = ["Not now", "no"];
/** The card of a question of the rule (policy/browser.js). */
function card(p) {
  const held = p.held ? { what: "robot" } : { what: "permission" }, base = { ...held, page: p.what, t: p.t, s: p.s, ...(p.site ? { site: p.site } : {}) }, first = /^(Click|Press|Drag|Leave|Close|Give|Add|Go back|Load|Fill in|Say OK)\b(?!.*, then )/.exec(p.t)?.[1];
  if (p.what === "site") return { ...base, buttons: [["Open", "yes"], NOT] }; if (p.what === "near") return { ...base, verb: "open it", buttons: [["Open", "yes"], ["It is only a website", "web"], NOT] };
  if (p.what === "type") return { ...base, buttons: [["Go on", "yes"], NOT] }; return { ...base, ...(p.held ? { verb: first === "Click" ? "click" : first === "Press" ? "press it" : "do it" } : {}), buttons: [[first || "Do it", "yes"], NOT] };
}
const size = (n) => (n > 1e6 ? ` (${(n / 1e6).toFixed(n > 1e7 ? 0 : 1)} MB)` : n > 0 ? ` (${Math.ceil(n / 1000)} KB)` : "");
/** The card for something the page wants by itself while the AI has it (frame/page/gate.js). */
function held(m, name) {
  const host = one(m.host, 60), url = m.url ? `${m.method || "GET"} ${one(m.url, 300)}` : "", n = one(name, 60);
  if (m.what === "download") return { what: "permission", page: "download", t: `Download ${quote(m.name, 60)}${size(m.size)} from ${host || n}?`, s: "It goes into your Downloads folder. Kural never opens it.", buttons: [["Download", "yes"], NOT] };
  if (m.what === "form") return { what: "permission", page: "form", t: `Let ${n} send its form${host && host !== n ? ` to ${host}` : ""}?`, s: "It sends what stands in the form.", buttons: [["Send", "yes"], NOT] };
  if (m.what === "near") return { what: "robot", page: "machine", t: `Let ${n} connect to ${host}?`, s: "It is a computer in your network. Something may move there. The page waits for you.", code: url, verb: "connect", buttons: [["Connect", "yes"], NOT] };
  return { what: "robot", page: "machine", t: `Let ${n} send this to ${host}?`, s: `It may move a machine${m.word ? ` (${one(m.word, 30)})` : ""}. The page waits for you.`, code: url, verb: "send", buttons: [["Send", "yes"], NOT] };
}

/** The answer of a call for the AI. hide: takes out what is secret. */
function told(r, { hide = (t) => t, more = [] } = {}) {
  if (r.closed) return "The page is closed."; const site = one(r.site || "", 80), theirs = (r.notes || []).filter((t) => /^The page (said|asks)\b/.test(t)), ours = [...more, ...(r.notes || []).filter((t) => !theirs.includes(t))];
  const inside = [`${one(r.title, 200) || "(no title)"} · ${r.url}${r.size?.[0] ? ` · ${r.size.join(" x ")}` : ""}`, ...(r.failed ? [`Not loaded: ${r.failed}`] : []), ...theirs, r.text, ...(r.errors?.length ? [`Errors since the last look:\n${r.errors.map((e) => `- ${e}`).join("\n")}`] : [])].filter(Boolean).join("\n\n");
  return `${ours.length ? `${ours.map((t) => one(calm(t), 700)).join("\n")}\n` : ""}<kural_added name=${JSON.stringify(`page ${site}`.trim())}>\n${calm(hide(inside))}\n</kural_added>`;
}
module.exports = { step, card, held, failed, told, and, low, calm };
