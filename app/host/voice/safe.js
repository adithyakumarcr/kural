// What may be said aloud. No key, password or token, and no command letter by letter: a command is named by its programs, the whole of it
// stands on the screen. Used for what Kural says, and for what the talker is told about the screen (sees.js).
const KEYS = [
  /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g,
  /\b(?:sk|pk|rk)[-_](?:[A-Za-z0-9]+[-_])*[A-Za-z0-9]{12,}\b|\b(?:gh[opsur]|github_pat|glpat|xox[abprs]|npm|hf|dop_v1)[-_][A-Za-z0-9_-]{12,}|\bA(?:KIA|SIA)[A-Z0-9]{12,}\b|\bAIza[\w-]{20,}|\beyJ[\w-]{8,}\.[\w-]{8,}\.[\w-]*/g,
  // a long word of letters and digits that is no name, path or number
  /(?<![\w/.-])(?=[A-Za-z0-9+/_=-]*\d)(?=[A-Za-z0-9+/_=-]*[A-Za-z])[A-Za-z0-9+/_=-]{28,}(?![\w/.-])/g,
];
const NAMED = /((?:pass(?:word|wd|phrase)?|secret|token|api[-_ ]?key|access[-_ ]?key|private[-_ ]?key|credentials?|auth)\w*["']?\s*(?:[:=]|\bis\b)\s*)(["']?)([^\s"',;)]{4,})\2/gi, URL_ = /(\w+:\/\/[^\s/:@]+:)[^\s/@]+@/g;
/** The same text without the secrets in it. */
const safe = (t, word = "a secret") => { let s = String(t ?? "").replace(URL_, "$1…@").replace(NAMED, (all, a, q, v) => (/^(?:true|false|null|none|undefined|os\.|process\.|self\.|env\b|str\b|string\b)/i.test(v) || (/\bis\b/i.test(a) && !/\d/.test(v)) ? all : `${a}${q}${word}${q}`)); for (const re of KEYS) s = s.replace(re, word); return s; };

/** "cd x && FOO=1 npm test | tee log" -> "npm and tee". "" when it says nothing. */
function programs(command) {
  const l = []; for (const part of String(command || "").replace(/\d*[<>]+&?\d*/g, " ").split(/&&|\|\||[;|\n&]/)) {
    const w = part.trim().split(/\s+/).filter((x) => x && !/^[A-Za-z_]\w*=/.test(x) && !/^(?:sudo|doas|env|time|nohup|exec|command|xargs)$/.test(x)); if (!w.length || /^(?:cd|pushd|popd|export|set|then|do|done|fi|if|for|while|\W+)$/.test(w[0])) continue;
    const n = w[0].split(/[\\/]/).pop().replace(/[^\w.+-]/g, "").replace(/\.exe$/i, ""); if (/^[A-Za-z]/.test(n) && n.length < 24 && !l.includes(n)) l.push(n);
  }
  const few = l.slice(0, 3), more = l.length > 3; return !few.length ? "" : more ? `${few.join(", ")} and more` : few.length === 1 ? few[0] : `${few.slice(0, -1).join(", ")} and ${few.at(-1)}`;
}
module.exports = { safe, programs };
