// The AI in the browser: may this call go? permission-policy.js asks here first, nobody else decides it. (docs/2.0/browser.md, 5 and 6)
//
//                                   the project's app (this computer)   a website                         a computer in the network
//   open, look, scroll, back        free                                a card once per site and chat (a) opening: the held key each time
//   fill, choose, a plain click     free                                the same, after the site's yes    the held key each time
//   leave a text                    free                                a card each time (a)              the held key each time
//   submit, discard                 free                                a card each time, Auto too        the held key each time
//   pay, delete, accept, sign out   a card each time (a)                a card each time, Auto too        the held key each time
//   publish, post, share, send      refused, in every mode              the same                          the same
//   a file of this computer         in the project or attached: free    a card each time, never a secret  the held key each time
//   password, code, card number     the person types it                 the same                          the same
//   (a): not in Auto
//   what may move a machine         the held key each time, Auto too, and "Always" never covers it
//
// b, what Kural knows before the call: {facts: what the frame saw (frame/page/drive.js, about), sites: {host: "yes" | "web"}, app: {name, url, state, cmd} | null, moves: this chat
// works on a computer that can move something}. A yes is for exactly these facts: at the click the frame looks again (facts.sig).
const fs = require("fs"), path = require("path"), C = require("./clicks"), { within, real } = require("./paths"), { secretAt } = require("./plain"), { TOOLS } = require("../../browser/tools"), NAMES = TOOLS.map((t) => t.name), RE = new RegExp(`^(?:mcp__kural__)?(${NAMES.join("|")})$`);
/** Which of the three tools it is, or "". */
const browserTool = (tool) => RE.exec(tool || "")?.[1] || "";
const no = (message) => ({ deny: true, message }), one = (t, n = 80) => { t = String(t ?? "").replace(/[\u200b-\u200f\u202a-\u202e\u2060-\u2069\u00ad\ufeff]/g, "" /* (they turn the words around, or hide some) */).replace(/[\s\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g, " ").trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t; }, words = (t, n) => `“${one(t, n).replace(/[“”"]/g, "'")}”`;
const NONE = "Nothing was filled in and nothing was pressed.", NOTHING = "It may move a machine.", UNSURE = "Kural can’t tell what this does, and this page may move a machine.";
const FREE = /^(link|tab|fold)$/, PLAIN = /^(Tab|Escape)$/, EDITS = /^(Backspace|Delete|Arrow\w+|Home|End|Page\w+)$/, PRESSES = /^(Enter| )$/;
/** What a key of its own does is known: moving, marking, undo, bold. Everything else with Control, Alt or Command belongs to the page. */
const KNOWN = (k, m) => EDITS.test(k) || (!m.alt && /^[azybiu]$/i.test(k)) || /^(Tab|Escape)$/.test(k), CLIP = (k, m) => ((m.ctrl || m.meta) && !m.alt && /^([cxv]|Insert)$/i.test(k)) || (m.shift && /^(Insert|Delete)$/.test(k));
const own = (o, k) => (o && Object.hasOwn(o, k) ? o[k] : ""), SETS = /^(checkbox|switch|radio|option|tab|menuitemcheckbox|menuitemradio|combobox|textbox|slider|spinbutton|searchbox)$/;

/** What is wrong with the input itself, or "". */
function wrong(t, i) {
  const str = (x, n) => typeof x === "string" && x.length <= n, num = (x) => typeof x === "number" && Number.isFinite(x);
  if (t === "browser_open") { if (i.url !== undefined && (!str(i.url, 4000) || !i.url.trim())) return "url must be an address."; if (i.url && i.go) return "Give url or go, not both."; if (i.go !== undefined && !["back", "reload", "close"].includes(i.go)) return "go must be back, reload or close."; if (i.width !== undefined && !["full", "tablet", "phone"].includes(i.width)) return "width must be full, tablet or phone."; return ""; }
  if (t === "browser_look") return i.find !== undefined && !str(i.find, 200) ? "find must be a short text." : i.wait !== undefined && !str(i.wait, 200) ? "wait must be the text to wait for." : "";
  const l = i.fill ?? [], acts = ["click", "key", "scroll", "file", "answer", "at"].filter((k) => i[k] !== undefined); if (!Array.isArray(l) || l.length > 40) return "fill must be a list of at most 40 {part, value}."; for (const f of l) if (!f || !Number.isInteger(f.part) || !str(f.value, 10000)) return "Each entry of fill is {part: its number, value: the text, at most 10000 letters}.";
  if (acts.length > 1) return `One action in a call, not ${acts.join(" and ")}: what comes after it can be something else then.`; if (!l.length && !acts.length) return "Say what to do: fill, click, key, scroll, file, answer or at.";
  if (i.click !== undefined && !Number.isInteger(i.click)) return "click must be the number of a part."; if (i.key !== undefined && !str(i.key, 40)) return "key must be the name of a key."; if (i.scroll !== undefined && !["down", "up", "top", "bottom"].includes(i.scroll) && !Number.isInteger(i.scroll)) return "scroll must be down, up, top, bottom or the number of a part.";
  if (i.file !== undefined && (!i.file || !Number.isInteger(i.file.part) || !str(i.file.path, 4000) || !i.file.path)) return "file must be {part, path}."; if (i.answer !== undefined && !["ok", "cancel"].includes(i.answer)) return "answer must be ok or cancel."; if (i.at !== undefined && (!Array.isArray(i.at) || ![2, 4].includes(i.at.length) || !i.at.every(num))) return "at must be [x, y] or, for a drag, [x, y, x, y].";
  return "";
}
/** An address as Kural opens it, or "". (A bare name of this computer or a number has no https.) */
function webUrl(u) { const t = String(u || "").trim(); try { const x = new URL(/^[a-z][a-z\d+.-]*:(?!\d+(\/|$))/i.test(t) ? t : `${/^(localhost|127\.|\[|\d{1,3}(\.\d{1,3}){3}|[^./:]+(:|\/|$))/i.test(t) ? "http" : "https"}://${t}`); return /^https?:$/.test(x.protocol) && x.hostname && !x.username && !x.password ? x.href : ""; } catch { return ""; } }
/** A site: the host with its port. "www." is the same one. */
const siteOf = (u) => { try { return new URL(u).host.replace(/^www\./, ""); } catch { return ""; } };

/** null: none of these tools. Else {deny, message}, {allow, page}, or {ask, page: {what, held?, t, s, yes?}}: what the card says. */
function onBrowser(tool, input, on) {
  const r = rule(tool, input, on); if (r?.page && ["commit", "machine"].includes(r.page.what) && input?.fill?.length && ["click", "key", "at", "answer"].some((k) => input[k] !== undefined) && r.ask) return no(`${NONE} This takes two calls. Now: browser_act with only fill, the same values. Then: browser_act with only ${["click", "key", "at", "answer"].find((k) => input[k] !== undefined)}, with the numbers from the answer to the first. Kural asks the user at that moment, and they see on the page what would be saved or sent. Go on with the first call now, without asking.`); return r?.deny && r.act && input.fill?.length ? no(`${r.message} ${NONE} Fill the fields in with a call of their own first, so that the user finds the words there.`) : r;
}
function rule(tool, input = {}, { mode, browser: b, cwd = "/", writeRoots = [], granted = [], roots = [] } = {}) {
  const t = browserTool(tool); if (!t) return null; if (!b) return no("There is no browser here now."); if (!input || typeof input !== "object" || Array.isArray(input)) return no("The input is no object."); const bad = wrong(t, input); if (bad) return no(bad); const f = b.facts || {}, still = mode === "ask", auto = mode === "auto";
  const go = (more) => ({ allow: true, page: { ...more } }), ask = (what, title, s, more) => ({ ask: true, page: { what, t: title, s: s || "", ...more } }), held = (title, s) => ask("machine", title, s || NOTHING, { held: true });
  const place = (x) => (x.place === "near" && own(b.sites, x.site) === "web" ? "web" : x.place), mine = (x) => place(x) === "here", name = mine(f) && b.app?.name ? b.app.name : f.site || "the page";
  /** The first card of a site, or null when it has its yes. */
  const site = (x) => (x.place === "here" ? null : x.place === "near" ? (own(b.sites, x.site) === "web" ? null : ask("near", `Open ${one(x.site, 60)}?`, "It is a computer in your network. Something may move there.", { held: true, site: x.site })) : auto || own(b.sites, x.site) ? null : ask("site", `Open ${one(x.site, 60)}?`, "Kural reads this website and may click in it. It never publishes or sends anything there.", { site: x.site }));

  if (t === "browser_open") {
    const left = !auto && f.typed && !(mine(f)) && input.go !== "close" ? ask("commit", `Leave ${one(name, 60)}?`, "What was filled in there is lost.") : null;
    if (input.go === "close") return !auto && f.typed && !mine(f) ? ask("commit", `Close ${one(name, 60)}?`, "What was filled in there is lost.") : go(); if (input.go === "back" || input.go === "reload" || (!input.url && f.url && input.width)) { if (!f.url) return no("No page is open. Open one first."); if (input.go && place(f) === "near") return held(input.go === "back" ? `Go back on ${one(f.site, 60)}?` : `Load ${one(f.site, 60)} again?`, "Something may move there."); return input.go && left ? left : go(); }
    const to = f.to; if (!to) return no(input.url ? "Kural opens web pages only: an address with http or https, and no name or password in it." : b.app ? "The project's app has no address yet. Wait a moment, then try again." : "This project has no app that Kural can start. Give the address of the page.");
    if (left && f.url !== to.url) return left; const asks = site(to); if (asks) return asks;
    // an address that does something when it is opened
    const starts = to.place !== "far" && C.jumps(to.url, { page: true, near: to.place === "near" }); if (starts) return held(`Open ${one(to.url.replace(/^https?:\/\//, ""), 60)}?`, `Opening it may already start something (${one(starts, 30)}).`);
    const does = (place(to) !== "here" || still) && C.doing(to.url); return does ? ask("commit", `Open ${one(to.url.replace(/^https?:\/\//, ""), 60)}?`, `Opening it may already do something (${does}).`) : go(auto && to.place === "far" ? { site: to.site } : {});
  }
  if (!f.url) return no(f.was ? `The page ${one(f.was, 200)} was closed meanwhile. Open it again with browser_open.` : "No page is open. Open one first with browser_open."); if (t === "browser_look") return go(); if (f.gone) return no(f.gone);
  // ---------- browser_act
  if (f.dialog && input.answer === undefined) return no(`The page asks something first (${f.dialog.type}): ${JSON.stringify(one(f.dialog.message, 300))}. Answer it with {answer: "ok"} or {answer: "cancel"}.`); const parts = f.fill || [], a = f.act, press = a?.do === "key" && PRESSES.test(a.key) && !a.focus?.editable && a.focus?.chain?.length ? a.focus : a /* Enter or Space on a button is a click on it */, site1 = site(f); if (site1 && site1.page.what === "site") return site1;        // (its yes was taken back)
  if (a?.do === "scroll" && !parts.length) return go(); if (still && !(a?.do === "answer" && !a.ok && !parts.length)) return no("This mode only looks at pages.");
  // the person types these: never the AI, wherever they came from
  const secret = parts.find((p) => p.secret) || (a?.focus?.secret && a.key?.length === 1 ? a.focus : null); if (secret) return { ask: true, page: { what: "type", secret: secret.secret, part: secret.part, t: `Type ${secret.secret === "code" ? "the code" : `your ${secret.secret}`} on ${one(name, 60)}.`, s: "Kural doesn’t see it and never fills it in. Then go on." } };
  // never published, also not in the person's own app
  const chains = a?.do === "click" ? [a.chain] : a?.do === "at" ? a.ends.map((e) => e.chain) : [], v = a?.do === "key" ? C.classifyKey({ key: a.key, modifiers: a.mods }, a.focus) : a?.do === "answer" ? { ...C.classifyDialog(a.message, a.ok), why: "dialog" } : chains.map(C.classifyClick).reduce((x, y) => ({ publish: 3, commit: 2 }[y.kind] > ({ publish: 3, commit: 2 }[x.kind] || 0) ? y : x), { kind: "normal" });
  if (a?.do === "key" && CLIP(a.key, a.mods || {})) return no("That key uses the user's clipboard: Kural never puts it into a page and never changes it. Fill the text in with fill.");
  if (v.kind === "publish" && !(v.react && mine(f))) return { ...no(C.refusal(v, f.site)), act: true }; if ([press, ...(a?.ends || [])].some((x) => x?.bare)) return { ...no(C.refusal({ why: "no-words" }, f.site)), act: true };
  // a switch or a choice that makes something public by itself. (In their own app it is a setting like any other)
  if (!mine(f)) { const shows = (l) => (l || []).find((x) => C.opens(x) || C.says(x)), i = parts.findIndex((p, n) => (p.kind === "choice" ? C.opens(input.fill?.[n]?.value) : p.kind === "switch" && !/^(off|false|no|0|unchecked)$/i.test(String(input.fill?.[n]?.value ?? "").trim()) && shows([p.label]))), at = [press?.chain, ...chains].flat().find((c) => c && SETS.test(c.role) && (c.role !== "tab" || c.composer) && shows(c.labels)), word = i >= 0 ? (parts[i].kind === "choice" ? input.fill[i].value : parts[i].label) : at && shows(at.labels); if (word) return no(C.refusal({ label: word }, f.site)); }
  // a link to somewhere else is an opening
  if (press?.href && press.kind === "link") { const a = press; if (!/^https?:/i.test(a.href)) return no("That link starts another program or script. Kural never does that."); const x = a.to; if (x && x.site !== f.site && !(x.place === "here" && f.place === "here")) return no(`That link leads to ${one(x.site, 60)}. Open it with browser_open: ${one(a.href, 500)}`);
    const starts = f.place !== "far" && C.jumps(a.href, { page: true, near: f.place === "near" }); if (starts) return held(`Open ${words(a.label || a.href, 60)} on ${one(name, 60)}?`, `Opening it may already start something (${one(starts, 30)}).`); }

  // ---------- machines
  const at = place(f), page = at === "here" && (b.moves || f.machine), label = one(press?.label || "", 60), does = a?.do === "key" ? `Press ${one(a.name, 20)}` : a?.do === "answer" ? `Say OK to ${words(a.message, 60)}` : a?.do === "at" ? (a.drag ? "Drag in the drawing" : label ? `Click ${words(label)}` : "Click in the drawing") : a?.do === "file" ? `Add ${path.basename(input.file.path)}` : a ? `Click ${label ? words(label) : "a button without words"}` : "", fills = parts.map((p) => (p.label ? words(p.label, 40) : "a field")), sets = fills.length ? `Fill in ${fills.slice(0, 3).join(", ")}${fills.length > 3 ? ` and ${fills.length - 3} more` : ""}` : "", what = [sets, does].filter(Boolean).join(", then ").replace(/, then (.)/, (_, c) => `, then ${c.toLowerCase()}`), title = `${what} on ${one(name, 60)}?`;
  if (at === "near") return a?.do === "answer" && !a.ok ? go() : held(title); const keys = a?.do === "key" && !PLAIN.test(a.key) && (press !== a || (a.focus?.kind && a.focus.kind !== "text")) ? [a.focus.label, ...(a.focus.labels || []), ...(a.focus.chain || []).flatMap((c) => c?.labels || [])] : [], all = [...parts.map((p) => p.label), a?.label, ...keys, ...chains.flat().flatMap((c) => c?.labels || []), a?.do === "answer" ? a.message : ""], acts = FREE.test(press?.kind || "") /* a tab "Joints" only shows them. "Jog X+", "Start robot" isn't one, whatever the page calls it */ && !a?.drag && all.some((x) => C.strong(x || "") && (C.weak(x || "") || /\bjog\b.*[xyz+-]|\bjog\s*$/i.test(x)) && !(/^(tab|link)$/.test(press.kind) && /^\s*jog\s*$/i.test(x))), word = (a && (!FREE.test(press?.kind || "") || acts) && !(a.do === "answer" && !a.ok) && a.do !== "file" && all.map(C.strong).find(Boolean)) || "";
  if (word || (f.place === "near" && !(a?.do === "answer" && !a.ok) && a?.do !== "scroll" && !FREE.test(press?.kind || "") && all.some((x) => C.weak(x || "")))) return held(title); if (page) {
    const text = (p) => p.kind === "text", typing = a?.do === "key" && a.focus?.editable && a.focus.kind === "text" && (EDITS.test(a.key) || (a.key.length === 1 && a.key !== " " && !a.mods.ctrl && !a.mods.meta && !a.mods.alt)), calm = !a || (a.do === "click" && (FREE.test(a.kind) && !(a.kind === "link" && C.starts(a.href)))) || (a.do === "click" && a.kind === "text") || (a.do === "key" && (PLAIN.test(a.key) || typing || (a.key === " " && a.focus?.kind === "text"))) || a.do === "scroll" || a.do === "file" || (a.do === "answer" && !a.ok);
    if (!calm || !parts.every(text)) return held(title, [a?.label, ...parts.map((p) => p.label)].some((x) => C.weak(x || "")) ? NOTHING : UNSURE);
  }
  // ---------- what can't be taken back
  if (a?.do === "file") {
    const file = path.resolve(cwd, require("./paths").expand(input.file.path)); if (secretAt(file, roots)) return no(`${input.file.path} may hold a password or a key. Kural never gives such a file to a page.`); let s = null; try { s = fs.statSync(file); } catch { /* not there */ } if (!s?.isFile()) return no(`${input.file.path} is not a file.`);
    const inside = within(real(file), writeRoots) || within(file, granted.filter(Boolean)); return at === "here" && inside ? go({ file: real(file) }) : ask("file", `Give ${words(path.basename(file), 60)} to ${one(name, 60)}?`, `${inside ? "" : "It is outside this project. "}The page can read all of it.`, { file: real(file) });
  }
  const g = a?.do === "answer" ? (a.ok && !a.asked && C.grave(a.message)) || "" : v.kind === "commit" && !C.light(v.word) ? v.word : v.kind === "commit" && a.do === "key" && a.focus?.form ? (a.focus.form.submits || []).map((s) => C.classifyLabel(s)).find((x) => x.kind === "commit" && !C.light(x.word))?.word || "" : "";
  if (g && !(auto && at === "here")) return ask("commit", title, "This can’t be taken back.", { grave: true, submit: true /* or the form of that button would ask a second time */ }); if (at === "here") return go({ submit: true, leave: true, ...(g ? { grave: true } : {}) });
  const sends = v.kind === "commit" || press?.submits || a?.ends?.some((e) => e.submits), leaves = (a?.do === "answer" && a.ok && a.type === "beforeunload") || (press?.kind === "link" && f.typed && press.leaves);
  if (auto && leaves && !sends && !(press?.href && C.doing(press.href)) && ![press?.chain, ...chains].flat().some((c) => c?.composer && !SETS.test(c.role) && C.strange(c.labels))) return go({ leave: true });
  if (sends) return ask("commit", title, /discard|verwerfen|abandonner|descartar|scarta|odrzuć|破棄|放弃/.test(v.word || "") ? "What was filled in there is lost." : "It sends what stands in the form.", { submit: true }); if (a?.do === "answer" && a.ok && a.type === "beforeunload") return ask("commit", `Leave ${one(name, 60)}?`, "What was filled in there is lost.");
  if (press?.kind === "link" && f.typed && press.leaves) return ask("commit", `Leave ${one(name, 60)}?`, "What was filled in there is lost."); if (press?.kind === "link" && press.href && C.doing(press.href)) return ask("commit", title, `Opening it may already do something (${C.doing(press.href)}).`);
  if (a?.do === "key") { const m = a.mods || {}, more = m.ctrl || m.meta || m.alt; if (more ? !KNOWN(a.key, m) : /^F\d/.test(a.key) || (a.key === "Enter" && !a.focus?.editable && press === a) || (!a.focus?.editable && a.key.length === 1 && a.key !== " ")) return ask("commit", title, more ? "On some websites such a key sends or deletes something." : "On some websites a single key does something."); }
  if ([press?.chain, ...chains].flat().some((c) => c?.composer && !SETS.test(c.role) && C.strange(c.labels))) return ask("commit", title, "Kural has no words of this language. The button may send what is written there.");
  return go();
}
module.exports = { onBrowser, browserTool, webUrl, siteOf, words, one, wrong };
