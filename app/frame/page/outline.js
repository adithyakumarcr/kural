// A page as the AI reads it: its accessibility tree (what a screen reader gets, from Chromium itself) as a short outline, each part with a number that the tools take.
// From 1.x (extension/lib/browser/snapshot.js). A number belongs to one element as long as the page lives and never to another: drive.js gives them.
//
//   - dialog "New reel" [3]
//     - textbox "Write a caption…" [7]: "Morning run"
//     - button "Share" [8] (publishes: only the user presses it)
//     - "Some text on the page."
const { classifyLabel, isSearchLabel, strong, calm } = require("../../host/claude/policy/clicks");
const set = (s) => new Set(s.split(" ")), ACTS = set("button link textbox searchbox combobox listbox option checkbox radio switch slider spinbutton menuitem menuitemcheckbox menuitemradio tab treeitem scrollbar ToggleButton PopUpButton MenuListPopup Date DateTime InputTime ColorWell DisclosureTriangle Canvas"), ALWAYS = set("dialog alertdialog heading alert main navigation video audio Iframe IframePresentational progressbar meter image img figure table tooltip");
const NAMED = set("region form article banner complementary contentinfo search list menu menubar tablist tabpanel toolbar group radiogroup tree grid status log note row cell gridcell columnheader rowheader"), LEAF = set("button link checkbox radio switch tab menuitem menuitemcheckbox menuitemradio option textbox searchbox slider spinbutton heading image img progressbar meter ToggleButton treeitem columnheader rowheader cell gridcell scrollbar Date DateTime InputTime ColorWell DisclosureTriangle"), LIKE = set("button link menuitem PopUpButton ToggleButton"), SKIP = set("InlineTextBox LineBreak ListMarker MenuListPopup");
const SHOWN = { DisclosureTriangle: "button", PopUpButton: "button", ToggleButton: "button", Iframe: "frame", IframePresentational: "frame", Canvas: "drawing", Date: "date field", DateTime: "date field", InputTime: "time field", ColorWell: "colour field" };
const clip = (s, n) => { s = String(s ?? "").replace(/\s+/g, " ").trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; }, q = JSON.stringify, val = (v) => (v && v.value !== undefined ? v.value : undefined), props = (n) => Object.fromEntries((n.properties || []).map((p) => [p.name, val(p.value)]));
/** tree: {nodes: CDP's AXNodes, frames: Map(id of the frame's element -> tree), ref: (backend id) -> number, url}. -> {lines: [{t, ref, backend}], word: the word of a machine that stands on it, or ""} */
function build(tree) {
  const lines = []; let word = "";
  const read = (tree, base) => {
    const { nodes, frames = new Map(), ref } = tree, byId = new Map(nodes.map((n) => [n.nodeId, n])), root = nodes.find((n) => !n.parentId || !byId.has(n.parentId)) || nodes[0], below = new Map();
    // is something being written close to this node? ("Post", "Comment", "Reply": see clicks.js)
    const field = (n) => !n.ignored && val(n.role) === "textbox" && !isSearchLabel(val(n.name)), count = (n, d = 0) => { if (!n || d > 400) return 0; if (below.has(n.nodeId)) return below.get(n.nodeId); let c = field(n) || val(n.role) === "video" ? 1 : 0; for (const id of n.childIds || []) c += count(byId.get(id), d + 1); below.set(n.nodeId, c); return c; }; count(root);
    let text = []; const flush = (d) => { const t = clip(text.join(""), 300); text = []; if (!t) return; if (!word && t.length <= 40) word = strong(t); lines.push({ t: `${"  ".repeat(d)}- ${q(t)}` }); };
    const walk = (n, d, up) => {
      if (!n || up.length > 300) return; const role = val(n.role) || ""; if (SKIP.has(role)) return; const kids = (n.childIds || []).map((id) => byId.get(id)).filter(Boolean); if (n.ignored || role === "RootWebArea") { for (const c of kids) walk(c, d, up); return; }
      const name = clip(val(n.name), 120); if (role === "StaticText") { if (name) text.push(text.length && !/\s$/.test(text.at(-1)) && !/^\s/.test(val(n.name)) ? ` ${val(n.name)}` : val(n.name)); return; }
      const p = props(n), frame = frames.get(n.backendDOMNodeId); if (!(ACTS.has(role) || ALWAYS.has(role) || frame || (NAMED.has(role) && name))) { for (const c of kids) walk(c, d, [...up, n]); return; } flush(d); if (!word && name && name.length <= 60) word = strong(name); const bits = [], add = (v, t) => v && bits.push(t);
      add(role === "heading" && p.level, `level ${p.level}`); add(String(p.checked) === "true", "checked"); add(p.checked === "mixed", "partly checked"); add(String(p.checked) === "false", "not checked"); add(String(p.pressed) === "true", "pressed"); add(p.selected === true && role !== "option", "selected"); add(p.expanded === true, "open"); add(p.expanded === false && role !== "combobox", "closed"); add(p.disabled, "disabled"); add(p.required, "required"); add(p.invalid && p.invalid !== "false", "invalid"); add(p.focused, "focused");
      if (/^(slider|spinbutton|progressbar|meter)$/.test(role) && val(n.value) !== undefined) bits.push(`value ${clip(p.valuetext || val(n.value), 40)}${p.valuemin !== undefined && p.valuemax !== undefined && p.valuemax > p.valuemin ? ` of ${p.valuemin} to ${p.valuemax}` : ""}`);
      if (LIKE.has(role) && name) { let near = false; for (let i = up.length - 1, k = 0; i >= 0 && k < 6; i--, k++) { const r = val(up[i].role); if (/^(navigation|main|banner|contentinfo)$/.test(r)) break; if (below.get(up[i].nodeId) > 0) { near = true; break; } if (/^(dialog|alertdialog|form|article)$/.test(r)) break; } if (classifyLabel(name, { composer: near }).kind === "publish") bits.push("publishes: only the user presses it"); }
      const r = n.backendDOMNodeId ? ref(n.backendDOMNodeId, role, name) : 0; let line = `${"  ".repeat(d)}- ${SHOWN[role] || role}${name ? ` ${q(name)}` : ""}${bits.length ? ` (${bits.join(", ")})` : ""}${r ? ` [${r}]` : ""}`; const v = val(n.value);
      let typed = role === "spinbutton" && v !== undefined ? -1 : 0; if (/^(textbox|searchbox|combobox|Date|DateTime|InputTime|ColorWell)$/.test(role) && v !== undefined && String(v) !== "" && String(v) !== name) typed = line.length, line += `: ${q(clip(v, 200))}`;
      if (role === "combobox" || role === "listbox") { const o = [], get = (c) => { if (!c || o.length > 30) return; if (val(c.role) === "option" && val(c.name)) o.push(clip(val(c.name), 40)); for (const id of c.childIds || []) get(byId.get(id)); }; kids.forEach(get); if (o.length && (role === "combobox" ? p.expanded !== true : false)) line += ` (choices: ${o.slice(0, 25).join(" | ")}${o.length > 25 ? " | …" : ""})`; }
      lines.push({ t: line, typed, ref: r, backend: n.backendDOMNodeId, tree }); if (frame) { read(frame, d + 1); return; } if ((role === "combobox" && p.expanded !== true) || LEAF.has(role)) return; for (const c of kids) walk(c, d + 1, [...up, n]); flush(d + 1);
    };
    if (root) walk(root, base, []); flush(base);
  };
  read(tree, 0); for (const l of lines) l.t = calm(l.t); return { lines, word };
}
/** At most `max` letters from line `from` on. */
function cut(lines, max = 12000, from = 0) { let out = from ? `(${from} lines above: scroll up)` : "", i = from; for (; i < lines.length; i++) { if (out.length + lines[i].t.length + 1 > max) break; out += `${out ? "\n" : ""}${lines[i].t}`; } return i < lines.length ? `${out}\n(${lines.length - i} more lines: use find, or scroll down)` : out || "(The page is empty.)"; }
/** Only the lines with these words, and those they stand in. */
function find(lines, words) { const w = String(words).toLowerCase().replace(/\s+/g, " ").trim(), l = lines.map((x) => x.t), keep = new Set(); l.forEach((t, i) => { if (!t.toLowerCase().includes(w)) return; keep.add(i); let d = t.search(/\S/); for (let j = i - 1; j >= 0 && d > 0; j--) { const x = l[j].search(/\S/); if (x < d) { keep.add(j); d = x; } } }); return keep.size ? cut([...keep].sort((a, b) => a - b).map((i) => lines[i])) : `(Nothing on the page says ${q(clip(words, 100))}.)`; }
/** What is another way than before. "": nothing. */
function changed(was, now, max = 4000) {
  const bag = (l) => { const m = new Map(); for (const x of l) { const t = x.t.trim(); m.set(t, (m.get(t) || 0) + 1); } return m; }, old = bag(was), here = bag(now), fresh = now.filter((x) => { const t = x.t.trim(), n = old.get(t) || 0; if (n) old.set(t, n - 1); return !n; }), refs = new Set(fresh.map((x) => x.ref).filter(Boolean)), gone = was.filter((x) => { const t = x.t.trim(), n = here.get(t) || 0; if (n) here.set(t, n - 1); return !n && !refs.has(x.ref); }); if (!fresh.length && !gone.length) return "";
  if (fresh.length > 8 && fresh.length > now.length * 0.6) return `The page now:\n${cut(now, max)}`; const g = gone.map((x) => x.t.trim().slice(2)), lost = g.length ? `\nGone: ${g.slice(0, 8).join("; ").slice(0, 600)}${g.length > 8 ? ` and ${g.length - 8} more` : ""}` : ""; return `Changed on the page:${fresh.length ? `\n${cut(fresh, max - lost.length)}` : ""}${lost}`;
}
module.exports = { build, cut, find, changed, calm, clip };
