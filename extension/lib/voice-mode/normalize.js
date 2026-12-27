// Voice mode: what the voice should actually say for a piece of the talker's text (no vscode inside). The talker is told
// to talk, not to write Markdown, but it still writes "3.5 GB", "src/app.ts", a link or a bit of code now and then, and
// Supertonic reads characters: "GB" comes out as letters, a path as a string of slashes. normalize(text, state) →
// the words to speak ("" when there's nothing to say):
//   - Markdown: emphasis, headings, quotes, list markers and table bars go; a link becomes its words; HTML tags go.
//   - Code: a fenced block is never read. The first one in a reply becomes "I've put the code on screen." (state.codeSaid
//     remembers it, per reply: the Chunker keeps the state), later ones are silent. Short inline code that is a name
//     (`parse()`, `kural.voiceMode`) is read as words; longer inline code becomes "the command on screen" / "the code on
//     screen" (it sits in the middle of a sentence, so a phrase reads better than a sentence).
//   - URLs → "the link on your screen". File paths → "the file app dot T S" (only the last name; "the file" unless the
//     sentence already says "the"/"file").
//   - Numbers: cardinals ("1,000" → one thousand), decimals ("3.14" → three point one four), versions ("v1.2.3" →
//     version one point two point three), units ("10 kN" → ten kilonewtons, "3.5 GB" → three point five gigabytes),
//     percent, money, ordinals, times, ranges, ISO dates, decades and years ("in 1999" → nineteen ninety-nine).
// Table-driven test: test/voice-mode-normalize.test.js.

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function under1000(n) {
  const out = [];
  if (n >= 100) { out.push(`${ONES[Math.floor(n / 100)]} hundred`); n %= 100; }
  if (n >= 20) out.push(TENS[Math.floor(n / 10)] + (n % 10 ? `-${ONES[n % 10]}` : ""));
  else if (n > 0 || !out.length) out.push(ONES[n]);
  return out.join(" ");
}

// A whole number in words (0 … 999 trillion; bigger ones digit by digit).
function cardinal(n) {
  n = Number(n);
  if (!Number.isFinite(n)) return "";
  if (n < 0) return `minus ${cardinal(-n)}`;
  if (!Number.isInteger(n)) return decimal(String(n));
  if (n >= 1e15) return digits(String(n));
  const out = [];
  for (const [v, name] of SCALES) if (n >= v) { out.push(`${under1000(Math.floor(n / v))} ${name}`); n %= v; }
  if (n > 0 || !out.length) out.push(under1000(n));
  return out.join(" ");
}

const digits = (s) => String(s).replace(/\D/g, "").split("").map((d) => ONES[+d]).join(" ");

// "3.14" → "three point one four"; "0.5" → "zero point five".
function decimal(s) {
  const [i, f = ""] = String(s).split(".");
  const whole = i === "" ? "zero" : (i.length > 1 && i.startsWith("0") ? digits(i) : cardinal(Number(i)));
  return f ? `${whole} point ${digits(f)}` : whole;
}

const ORDINAL_WORDS = { one: "first", two: "second", three: "third", five: "fifth", eight: "eighth", nine: "ninth", twelve: "twelfth" };
function ordinal(n) {
  const words = cardinal(n);
  return words.replace(/([a-z]+)$/, (w) => ORDINAL_WORDS[w] || (w.endsWith("y") ? `${w.slice(0, -1)}ieth` : `${w}th`));
}

// 1999 → nineteen ninety-nine, 2000 → two thousand, 2005 → two thousand five, 2026 → twenty twenty-six, 1905 → nineteen oh five.
function year(n) {
  n = Number(n);
  if (n < 1000 || n > 2999 || (n % 1000 < 10 && n >= 2000) || n % 1000 === 0) return cardinal(n);
  const hi = Math.floor(n / 100), lo = n % 100;
  if (lo === 0) return `${cardinal(hi)} hundred`;
  return `${cardinal(hi)} ${lo < 10 ? `oh ${ONES[lo]}` : cardinal(lo)}`;
}

// A number as written ("1,000", "3.5", "007", "-4") → words. Commas only count as thousands separators when grouped right.
function numberWords(raw) {
  let s = String(raw).replace(/−/g, "-");
  let sign = "";
  if (s.startsWith("-")) { sign = "minus "; s = s.slice(1); }
  if (/,/.test(s)) {
    if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(s)) s = s.replace(/,/g, "");
    else return sign + s.split(",").map((p) => numberWords(p)).join(", ");
  }
  if (/^0\d+$/.test(s)) return sign + digits(s);
  if (/^\d+\.\d+$/.test(s)) return sign + decimal(s);
  if (/^\d+$/.test(s)) return sign + (s.length > 15 ? digits(s) : cardinal(Number(s)));
  return sign + s;
}

// Units: [written forms], singular, plural. Only after a number. Case matters where it means something (MB vs mb is
// loose; "m" is metres, "M" isn't a unit here).
const UNITS = [
  [["kN"], "kilonewton", "kilonewtons"], [["N"], "newton", "newtons"], [["MPa"], "megapascal", "megapascals"],
  [["kPa"], "kilopascal", "kilopascals"], [["Pa"], "pascal", "pascals"], [["Nm", "N·m"], "newton metre", "newton metres"],
  [["kg"], "kilogram", "kilograms"], [["mg"], "milligram", "milligrams"], [["g"], "gram", "grams"],
  [["km"], "kilometre", "kilometres"], [["cm"], "centimetre", "centimetres"], [["mm"], "millimetre", "millimetres"],
  [["µm", "um"], "micrometre", "micrometres"], [["m"], "metre", "metres"],
  [["TB"], "terabyte", "terabytes"], [["GB"], "gigabyte", "gigabytes"], [["MB"], "megabyte", "megabytes"],
  [["KB", "kB"], "kilobyte", "kilobytes"], [["GiB"], "gibibyte", "gibibytes"], [["MiB"], "mebibyte", "mebibytes"],
  [["Gbps"], "gigabit per second", "gigabits per second"], [["Mbps"], "megabit per second", "megabits per second"],
  [["ms"], "millisecond", "milliseconds"], [["µs", "us"], "microsecond", "microseconds"], [["ns"], "nanosecond", "nanoseconds"],
  [["s", "sec", "secs"], "second", "seconds"], [["min", "mins"], "minute", "minutes"], [["h", "hr", "hrs"], "hour", "hours"],
  [["GHz"], "gigahertz", "gigahertz"], [["MHz"], "megahertz", "megahertz"], [["kHz"], "kilohertz", "kilohertz"],
  [["Hz"], "hertz", "hertz"], [["kV"], "kilovolt", "kilovolts"], [["mV"], "millivolt", "millivolts"], [["V"], "volt", "volts"],
  [["kW"], "kilowatt", "kilowatts"], [["W"], "watt", "watts"], [["mA"], "milliamp", "milliamps"], [["A"], "amp", "amps"],
  [["°C"], "degree Celsius", "degrees Celsius"], [["°F"], "degree Fahrenheit", "degrees Fahrenheit"], [["°"], "degree", "degrees"],
  [["px"], "pixel", "pixels"], [["fps"], "frame per second", "frames per second"], [["rpm"], "rpm", "rpm"],
  [["dB"], "decibel", "decibels"], [["%"], "percent", "percent"],
];
const UNIT_OF = new Map();
for (const [forms, one, many] of UNITS) for (const f of forms) UNIT_OF.set(f, [one, many]);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const UNIT_ALT = [...UNIT_OF.keys()].sort((a, b) => b.length - a.length).map(esc).join("|");
const NUM = String.raw`-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?`;
const UNIT_RE = new RegExp(String.raw`(?<![\w.,])(${NUM})(\s?)(${UNIT_ALT})(?![\w°%])`, "g");

// File extensions read out ("ts" → "T S"); others with up to 4 letters are spelled, longer ones read as a word.
const EXT_WORDS = { json: "jason", yaml: "yaml", yml: "yaml", txt: "text", md: "markdown", png: "P N G", jpg: "J peg",
  jpeg: "J peg", svg: "S V G", gif: "gif", toml: "toml", lock: "lock", wav: "wave", onnx: "onyx", sql: "sequel",
  html: "H T M L", htm: "H T M L", log: "log", zip: "zip", go: "go", env: "env", tar: "tar", lua: "lua", vue: "view",
  deb: "deb", java: "java", bash: "bash", diff: "diff", patch: "patch", swift: "swift", dart: "dart" };
const EXTS = "js|mjs|cjs|ts|tsx|jsx|json|md|py|rs|go|java|kt|swift|c|h|cc|cpp|hpp|cs|rb|php|sh|bash|zsh|ps1|css|scss|html|htm|xml|yml|yaml|toml|ini|cfg|conf|txt|log|lock|png|jpg|jpeg|gif|svg|wav|mp3|mp4|pdf|csv|sql|onnx|vue|svelte|lua|pl|r|dart|gradle|env|patch|diff|deb|zip|gz|tar";
const extWords = (e) => EXT_WORDS[e.toLowerCase()] || (e.length <= 3 ? e.toUpperCase().split("").join(" ") : e);

// "voiceModePlayer" / "voice-mode_player" → "voice mode player".
const nameWords = (s) => String(s).replace(/([a-z0-9])([A-Z])(?=[a-z])/g, (m, a, b) => `${a} ${b.toLowerCase()}`)
  .replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();

function fileWords(p) {
  const clean = p.replace(/[\\/]+$/, "");
  const last = clean.split(/[\\/]/).pop() || clean;
  const m = /^(\.?[^.]*?)((?:\.[A-Za-z0-9]+)*)$/.exec(last);
  let base = m ? m[1] : last, exts = m ? m[2].split(".").filter(Boolean) : [];
  if (!base && exts.length) { base = exts.shift(); }   // ".env" → "env"
  base = base.replace(/^\./, "");
  // (Only the last extension is a file type: "player.test.js" → "player dot test dot J S".)
  return [nameWords(base), ...exts.map((e, k) => `dot ${k === exts.length - 1 ? extWords(e) : nameWords(e)}`)].filter(Boolean).join(" ");
}

const SHELL = /^(npm|npx|yarn|pnpm|node|git|python3?|pip3?|cargo|go|make|docker|kubectl|cd|ls|rm|cp|mv|mkdir|curl|wget|sudo|apt|brew|\.\/)\b/;
// Inline code: a short name is read; anything longer is a phrase pointing at the screen.
function inlineCode(code, state) {
  const c = code.trim();
  if (!c) return "";
  if (c.length <= 32 && /^[\w$@.:\/\\-]+(\(\))?$/.test(c)) {
    if (/[\\/]/.test(c) || new RegExp(`\\.(${EXTS})$`, "i").test(c)) return `\u0001FILE${fileWords(c)}\u0001`;
    return nameWords(c.replace(/\(\)$/, "").replace(/[.:]+/g, " ").replace(/^[$@]/, ""));
  }
  state.codeSaid = true;
  return SHELL.test(c) || / --?\w/.test(c) ? "the command on screen" : "the code on screen";
}

const CODE_SENTENCE = "I've put the code on screen.";
const PREFIX_OK = /\b(the|a|an|this|that|these|those|file|your|my|our|its|their|in the|to the)\s*$/i;

function normalize(text, state = {}) {
  let t = String(text || "");

  // Fenced code: never read; the first block of a reply is mentioned once.
  t = t.replace(/(^|\n)[ \t]*(```|~~~)[^\n]*\n?[\s\S]*?(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g, (m, lead) => {
    if (!state.codeSaid) { state.codeSaid = true; return `${lead}\u0002`; }
    return lead;
  });
  // Inline code (before anything else looks inside it).
  t = t.replace(/(`+)([^`]+?)\1/g, (m, q, code) => inlineCode(code, state));
  t = t.replace(/`+/g, "");

  // Markdown: pictures go, links keep their words; autolinks are URLs.
  t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, "").replace(/\[([^\]]+)\]\((?:[^()]|\([^)]*\))*\)/g, "$1").replace(/<((?:https?:\/\/|www\.)[^>\s]+)>/g, "$1");
  t = t.replace(/\b(?:https?:\/\/|www\.)[^\s<>()"]*[^\s<>()".,;:!?'*_]/gi, "\u0003");
  t = t.replace(/<\/?[a-zA-Z][^>\n]*>/g, " ");
  t = t.split("\n").map((line) => {
    if (/^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(line)) return "";   // a table's ruler
    if (/^\s*([-*_])\s*(\1\s*){2,}$/.test(line)) return "";                       // a horizontal rule
    let l = line.replace(/^\s{0,3}#{1,6}\s+/, "").replace(/^\s*(>\s?)+/, "").replace(/^\s*[-*+•]\s+/, "").replace(/^\s*\d{1,3}[.)]\s+/, "");
    if (/\|/.test(l)) l = l.replace(/^\s*\|/, "").replace(/\|\s*$/, "").replace(/\s*\|\s*/g, ", ");
    return l;
  }).join("\n");
  t = t.replace(/(\*\*|__)(?=\S)([\s\S]+?)(?<=\S)\1/g, "$2").replace(/~~(?=\S)([\s\S]+?)(?<=\S)~~/g, "$1");
  t = t.replace(/(?<![\w*])\*(?=\S)([^*\n]+?)(?<=\S)\*(?![\w*])/g, "$1").replace(/(?<![\w])_(?=\S)([^_\n]+?)(?<=\S)_(?![\w])/g, "$1");
  t = t.replace(/(^|\s)[*_]+(?=\s|$)/g, "$1");

  // Abbreviations the voice would spell or stop at.
  t = t.replace(/\be\.g\.,?/gi, "for example,").replace(/\bi\.e\.,?/gi, "that is,").replace(/\betc\.(?=\s+[a-z])/gi, "et cetera").replace(/\betc\./gi, "et cetera.")
    .replace(/\bvs\.?(?=\s)/gi, "versus").replace(/\bapprox\./gi, "approximately").replace(/\bMr\./g, "Mister")
    .replace(/\bMrs\./g, "Missus").replace(/\bDr\.(?=\s+[A-Z])/g, "Doctor").replace(/\bw\/o\b/gi, "without").replace(/\bw\/(?=\s)/gi, "with");

  // File paths and file names (before numbers: paths have digits and dots).
  const pathRe = new RegExp(String.raw`(?<![\w@/\\.:-])((?:~|\.{1,2})?[\\/]?(?:[\w.@-]+[\\/])+(?:[\w.@-]*[\w@-])?|[\w-]+(?:\.[\w-]+)*\.(?:${EXTS}))(?![\w\\/-])`, "gi");
  t = t.replace(pathRe, (m) => {
    const slashes = (m.match(/[\\/]/g) || []).length;
    const ext = new RegExp(`\\.(${EXTS})$`, "i").test(m);
    const rooted = /^(~|\.{1,2}[\\/]|[\\/])/.test(m);
    if (!ext && !rooted && slashes < 2 && !/[\\/]$/.test(m)) return m;   // "and/or", "TCP/IP"
    if (/^\d+(\.\d+)+$/.test(m)) return m;                                // a version, not a file
    const folder = /[\\/]$/.test(m);   // (without a trailing slash it may be either: "the file" reads fine for both)
    return `\u0001${folder ? "DIR" : "FILE"}${fileWords(m)}\u0001`;
  });
  t = t.replace(/\u0001(FILE|DIR)([^\u0001]*)\u0001(\s+(?:file|folder|directory)\b)?/g, (m, kind, words, after, off, all) => {
    if (after || PREFIX_OK.test(all.slice(0, off))) return words + (after || "");
    return `${kind === "DIR" ? "the folder" : "the file"} ${words}`;
  });

  // Numbers.
  t = t.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) => (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `${MONTHS[+mo - 1]} ${ordinal(+d)}, ${year(+y)}` : m));
  t = t.replace(/\bv(\d+(?:\.\d+)+)(?:-([a-zA-Z]+)\.?(\d+)?)?\b/g, (m, v, tag, n, off, all) => `${/\bversion\s*$/i.test(all.slice(0, off)) ? "" : "version "}${v.split(".").map((x) => numberWords(x)).join(" point ")}${tag ? ` ${tag}${n ? ` ${numberWords(n)}` : ""}` : ""}`);
  t = t.replace(/(?<![\w.])(\d+(?:\.\d+){2,})(?:-([a-zA-Z]+)\.?(\d+)?)?(?![\w.]*\d)/g, (m, v, tag, n) => `${v.split(".").map((x) => numberWords(x)).join(" point ")}${tag ? ` ${tag}${n ? ` ${numberWords(n)}` : ""}` : ""}`);
  t = t.replace(/([$€£])\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?:\s?(k|K|M|bn|million|billion|thousand)\b)?/g, (m, cur, whole, cents, scale) => {
    const name = { $: ["dollar", "dollars"], "€": ["euro", "euros"], "£": ["pound", "pounds"] }[cur];
    const sc = scale ? ` ${{ k: "thousand", K: "thousand", M: "million", bn: "billion" }[scale] || scale}` : "";
    const w = numberWords(whole);
    if (sc) return `${cents ? decimal(`${whole.replace(/,/g, "")}.${cents}`) : w}${sc} ${name[1]}`;
    const main = `${w} ${whole.replace(/,/g, "") === "1" ? name[0] : name[1]}`;
    return cents && +cents ? `${main} and ${cardinal(+cents.padEnd(2, "0"))} cents` : main;
  });
  t = t.replace(/\b(1[0-9]|20)([0-9]0)s\b/g, (m, a, b) => year(+(a + b)).replace(/y$/, "ie") + "s").replace(/(?<![\w'])'?([2-9]0)s\b/g, (m, d) => `${cardinal(+d).replace(/y$/, "ie")}s`);
  t = t.replace(UNIT_RE, (m, n, sp, u) => {
    const [one, many] = UNIT_OF.get(u);
    return `${numberWords(n)} ${Number(n.replace(/,/g, "")) === 1 ? one : many}`;
  });
  t = t.replace(/(?<![\w.])(\d+(?:\.\d+)?)[x×](?![\w])/g, (m, n) => `${numberWords(n)} times`);
  t = t.replace(/\b(\d+)(st|nd|rd|th)\b/gi, (m, n) => ordinal(+n));
  t = t.replace(/(?<![\w:.])(\d{1,2}):(\d{2})(?![\w:])/g, (m, h, mi) => (+h < 24 && +mi < 60 ? `${cardinal(+h)}${+mi === 0 ? " o'clock" : +mi < 10 ? ` oh ${ONES[+mi]}` : ` ${cardinal(+mi)}`}` : m));
  t = t.replace(/(?<![\w.,])(1[1-9]\d\d|20\d\d)\s?[-–]\s?(1[1-9]\d\d|20\d\d)(?![\w.,])/g, (m, a, b) => `${year(a)} to ${year(b)}`);
  t = t.replace(/\b((?:in|since|from|until|till|by|of|year|before|after|around|during|circa|early|late|mid|summer|winter|spring|autumn|fall|January|February|March|April|May|June|July|August|September|October|November|December|Jan|Feb|Mar|Apr|Jun|Jul|Aug|Sep|Sept|Oct|Nov|Dec)\.?,?\s+(?:\d{1,2}(?:st|nd|rd|th)?,?\s+)?)(1[1-9]\d\d|20\d\d)(?![\w%]|[.,]\d)(?!\s?(?:ms|s|MB|GB|kg|px|lines|users|files)\b)/gi, (m, lead, y) => `${lead}${year(y)}`);
  t = t.replace(/(?<![\w.,])(\d+(?:\.\d+)?)\s?[-–]\s?(\d+(?:\.\d+)?)(?![\w.,])/g, (m, a, b) => `${numberWords(a)} to ${numberWords(b)}`);
  t = t.replace(/#(\d+)\b/g, (m, n) => `number ${cardinal(+n)}`);
  t = t.replace(/(?<![\w.,])(-|−)?(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)(?![\w])/g, (m, sign, n, off, all) => {
    const neg = sign && (off === 0 || /[\s(]/.test(all[off - 1]));
    return `${sign && !neg ? sign : ""}${neg ? "minus " : ""}${numberWords(n)}`;
  });

  // Symbols.
  t = t.replace(/\s&\s/g, " and ").replace(/\s?(->|→|=>)\s?/g, " to ").replace(/\s\+\s/g, " plus ").replace(/\s=\s/g, " equals ")
    .replace(/~(?=\s?\w)/g, "about ").replace(/[*_#|<>{}\[\]\\^]+/g, " ");
  // A camelCase name in the prose ("parseTokens") as its words; Supertonic would read it as one long word.
  t = t.replace(/\b[a-z]+(?:[A-Z][a-z0-9]+)+\b/g, (w) => nameWords(w));

  // The markers: the code sentence (once), the link phrase.
  t = t.replace(/\u0003/g, "the link on your screen").replace(/\u0001(?:FILE|DIR)?/g, "");
  t = t.replace(/\s*\u0002\s*/g, " \u0004 ");
  t = t.replace(/[ \t]*\n+[ \t]*/g, " ").replace(/\s+/g, " ").replace(/\s+([,.!?;:])/g, "$1").replace(/([,;:])(?=[,.!?;:])/g, "")
    .replace(/^[\s,.;:!?-]+/, "").trim();
  t = t.replace(/\u0004/g, CODE_SENTENCE).replace(/\s+/g, " ").trim();
  if (!/[A-Za-z]/.test(t)) return "";
  return t;
}

module.exports = { normalize, cardinal, ordinal, decimal, year, numberWords, fileWords, CODE_SENTENCE };
