// The models of his Claude Code: what its answer to `initialize` says about them, and the older ones that still work with their exact name ("More models").
//
// Looked up on 29 December 2026: platform.claude.com/docs/en/about-claude/model-deprecations (none of these is retired), code.claude.com/docs/en/model-config (their efforts and the
// usual one). A model for a few organisations only (Mythos) isn't here. Nothing in this file is a guess: a name that isn't on those pages stays out.
const ALL = ["low", "medium", "high", "xhigh", "max"], FOUR = ["low", "medium", "high", "max"];
const KNOWN = [
  ["claude-fable-5-2", "Fable 5.2", ALL, "medium"], ["claude-fable-5-1", "Fable 5.1", ALL, "high"], ["claude-fable-5", "Fable 5", ALL, "high"],
  ["claude-opus-5-6", "Opus 5.6", ALL, "medium"], ["claude-opus-5-5", "Opus 5.5", ALL, "medium"], ["claude-opus-5", "Opus 5", ALL, "high"], ["claude-opus-4-8", "Opus 4.8", ALL, "high"], ["claude-opus-4-7", "Opus 4.7", ALL, "xhigh"], ["claude-opus-4-6", "Opus 4.6", FOUR, "high"], ["claude-opus-4-5", "Opus 4.5", [], "", "2027-01-22"],
  ["claude-sonnet-5-6", "Sonnet 5.6", ALL, "medium"], ["claude-sonnet-5-5", "Sonnet 5.5", ALL, "medium"], ["claude-sonnet-5", "Sonnet 5", ALL, "high"], ["claude-sonnet-4-6", "Sonnet 4.6", FOUR, "high"],
  ["claude-haiku-5-5", "Haiku 5.5", ALL, "medium"], ["claude-haiku-4-5", "Haiku 4.5", [], ""],
].map(([id, name, efforts, usual, ends]) => ({ id, name, efforts, usual, ends }));
/** "claude-opus-5-6", "Opus 5.6 · Best for ..." -> "opus 5.6" */
const which = (...l) => { for (const t of l) { const m = /\b(opus|sonnet|haiku|fable)[ -](\d{1,2})(?!\d)(?:[.-](\d{1,2})(?!\d))?/i.exec(t || ""); if (m) return `${m[1].toLowerCase()} ${m[2]}${m[3] ? `.${m[3]}` : ""}`; } return ""; };
const num = (w) => { const [a, b = 0] = w.split(" ")[1].split(".").map(Number); return a * 100 + b; }, levels = (m) => (m.supportsEffort === false ? [] : (m.supportedEffortLevels || []).filter((x) => /^[a-z]{1,12}$/.test(x)));

/** The menu. The first one is the one that answers a chat without a model: Claude's own default, if it says which that is (def). null: it said nothing. */
function modelsOf(r) {
  const OURS = /\b(opus|sonnet|haiku|fable)\b/i, d = (r?.models || []).find((m) => m.value === "default") || {}, usual = [d.resolvedModel, d.description, d.displayName].map((t) => OURS.exec(t || "")?.[1].toLowerCase()).find(Boolean);
  const l = (r?.models || []).filter((m) => /^(opus|sonnet|haiku|fable)$/.test(m.value)).map((m) => { const is = which(m.resolvedModel, m.displayName, m.description), k = KNOWN.find((x) => x.name.toLowerCase() === is); return { id: m.value, name: m.displayName || m.value, s: m.description || "", is, efforts: levels(m), usual: k?.usual || "medium", ...(m.value === usual ? { def: true } : {}) }; });
  return l.length ? l.sort((a, b) => (b.id === usual) - (a.id === usual)) : null;
}
/** The older ones: only of families his menu has, older than the one there, not retired by now, and with the efforts his program knows. */
function moreOf(models, now = Date.now()) {
  const cur = new Map((models || []).filter((m) => m.is).map((m) => [m.is.split(" ")[0], m.is])), can = new Set((models || []).flatMap((m) => m.efforts || []));
  return KNOWN.filter((k) => { const w = k.name.toLowerCase(), c = cur.get(w.split(" ")[0]); return c && num(w) < num(c) && !(k.ends && now >= Date.parse(k.ends)); })
    .map(({ id, name, efforts, usual, ends }) => ({ id, name, s: ends ? `Until ${new Date(`${ends}T12:00`).toLocaleDateString("en-GB", { day: "numeric", month: "long" })}` : "", efforts: efforts.filter((x) => can.has(x)), usual }));
}
module.exports = { modelsOf, moreOf, KNOWN };
