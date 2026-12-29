// Names made without asking an AI (describe.js asks one, and these stand until it answers): the branch of a chat and the message of a commit, from what he wrote and the files.
const STOP = /^(a|an|the|to|of|for|in|on|at|and|or|so|is|are|be|it|its|this|that|these|my|our|your|me|us|we|i|you|please|can|could|should|let|make|do|does|have|has|get|add|change|put|with|from|as|every|all|new|now|then|there|when|kural|also|just|want|need|fix|repair|solve|too|what|which|how)$/;
const FIX = /\b(fix|fixes|fixed|repair|solve|bug|broken|wrong|fails?|crash(es)?|error)\b/i;
/** Of a path only its last part: the folders of his computer, and his name in them, don't go to a server. */
const tails = (t) => t.replace(/(?<![\w.])(?:~|[a-z]:)?[\\/][^\s"'`]*/gi, (x) => x.split(/[\\/]/).filter(Boolean).pop() || x);
/** "Make the handles bigger, please" -> "feature/handles-bigger" */
function branchName(said, title = "") {
  const words = (t) => tails(t).split(/[.!?\n]/).find((x) => x.trim())?.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9 -]/g, " ").split(/\s+/).filter((w) => w.length > 1 && !STOP.test(w) && /[a-z]/.test(w)).slice(0, 4).join("-").replace(/-+/g, "-").slice(0, 32).replace(/^-|-$/g, "") || "";
  const name = words(said || ""), named = /^New chat/.test(title) ? "" : words(title); return (FIX.test(said || title) ? "fix/" : "feature/") + (name.includes("-") ? name : named || name || "changes");
}
const base = (p) => p.split("/").pop(), low = (t) => (/^[A-Z]([a-z]| [a-z])/.test(t) ? t[0].toLowerCase() + t.slice(1) : t);
const KINDS = ["feat", "fix", "docs", "test", "chore", "refactor", "style", "perf", "build", "ci"];
/** kind and text -> the first line of a commit, in the way the last ones of the repository are written. */
function styled(kind, t, log = []) {
  const typed = !log.length || log.filter((l) => /^(feat|fix|docs|test|chore|refactor|style|perf|build|ci)(\([^)]*\))?!?: /.test(l)).length * 2 >= log.length, cut = (x) => (x.length > 72 ? x.slice(0, 71).replace(/\s+\S*$/, "") : x);
  if (typed) return cut(`${kind}: ${low(t)}`); const small = log.filter((l) => /^[a-z]/.test(l)).length * 2 > log.length; return cut(small ? low(t) : t[0].toUpperCase() + t.slice(1));
}
/** The first line without an AI: the title of the chat or his words. */
function message({ title = "", said = "", files = [], log = [] }) {
  const t = tails(title && !/^New chat/.test(title) ? title : said).split("\n").find((x) => x.trim())?.trim().replace(/[.!\s]+$/, "").replace(/\s+/g, " ") || `change ${base(files[0] || "files")}${files.length > 1 ? ` and ${files.length - 1} more` : ""}`;
  const all = (re) => files.length > 0 && files.every((f) => re.test(f));
  const kind = all(/\.(md|rst|txt)$/i) ? "docs" : all(/(^|\/)(tests?|__tests__|spec)\/|[._-](test|spec)\.|(^|\/)test_/i) ? "test" : FIX.test(`${title} ${said}`) ? "fix" : "feat"; return styled(kind, t, log);
}
module.exports = { branchName, message, styled, KINDS };
