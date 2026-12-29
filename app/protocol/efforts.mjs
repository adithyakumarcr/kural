// How hard a model works, and Ultracode. For the page and the host. A model in state.claude or state.ais.codex: {id, name, s, efforts: [ids it has], usual: the one its maker
// recommends, def?: its AI takes it when nobody chooses}. Without efforts it has no such setting.
export const ORDER = ["none", "minimal", "low", "medium", "high", "xhigh", "max", "ultra"];
const NAMES = { none: "None", xhigh: "Extra" };
export const effortName = (id) => (id ? NAMES[id] || id[0].toUpperCase() + id.slice(1) : "");
/** What this model really works with when he wants `want`: that, or the next lower one it has. "" = he never chose: its usual one. */
export function effortOf(m, want = "") {
  const l = m?.efforts || []; if (!l.length) return ""; if (l.includes(want)) return want;
  const i = ORDER.indexOf(want); if (i < 0) return l.includes(m.usual) ? m.usual : l.includes("medium") ? "medium" : l[0];
  return l.filter((x) => ORDER.indexOf(x) <= i).at(-1) || l[0];
}
/** The highest one for every day: Max is for the rare task. */
export const topOf = (m) => effortOf(m, "xhigh");
