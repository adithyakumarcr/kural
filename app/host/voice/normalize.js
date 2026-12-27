// What the voice says for a sentence of an answer (moved from 1.x, much added). Kural writes for the eye: `cell/preflow.py:42`, 3.5 GB,
// "42/42 tests", Ctrl+K. The voice reads letters, so here everything becomes what a colleague would say: "preflow dot pie, line forty-two".
// normalize(text, state) -> the words, "" when nothing is left to say. Never read out: code blocks, links, commands with options.
// How a word must be written so that the voice says it right was tried with every spelling and heard back by Whisper (test/measure.py).
// Every rule has a row in test/normalize.test.js.

const ONES = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve",
  "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = [[1e12, "trillion"], [1e9, "billion"], [1e6, "million"], [1e3, "thousand"]];
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

function under1000(n) {
  const out = [];
  if (n >= 100) { out.push(`${ONES[Math.floor(n / 100)]} hundred`); n %= 100; if (n) out.push("and"); }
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
  if (n > 0 || !out.length) out.push(`${out.length && n < 100 ? "and " : ""}${under1000(n)}`);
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
  [["mm/s"], "millimetre per second", "millimetres per second"], [["cm/s"], "centimetre per second", "centimetres per second"], [["m/s"], "metre per second", "metres per second"],
  [["m/min"], "metre per minute", "metres per minute"], [["l/min", "L/min"], "litre per minute", "litres per minute"], [["°/s"], "degree per second", "degrees per second"], [["bar"], "bar", "bar"], [["mbar"], "millibar", "millibar"],
  [["kB/s", "KB/s"], "kilobyte per second", "kilobytes per second"], [["MB/s"], "megabyte per second", "megabytes per second"], [["GB/s"], "gigabyte per second", "gigabytes per second"], [["ml"], "millilitre", "millilitres"], [["l", "L"], "litre", "litres"],
  [["d"], "day", "days"], [["Ω"], "ohm", "ohms"], [["Wh"], "watt hour", "watt hours"], [["kWh"], "kilowatt hour", "kilowatt hours"], [["mAh"], "milliamp hour", "milliamp hours"], [["B"], "byte", "bytes"],
  [["dB"], "decibel", "decibels"], [["%"], "percent", "percent"],
];
const UNIT_OF = new Map();
for (const [forms, one, many] of UNITS) for (const f of forms) UNIT_OF.set(f, [one, many]);
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const UNIT_ALT = [...UNIT_OF.keys()].sort((a, b) => b.length - a.length).map(esc).join("|");
const NUM = String.raw`-?\d{1,3}(?:,\d{3})+(?:\.\d+)?|-?\d+(?:\.\d+)?`;
const UNIT_RE = new RegExp(String.raw`(?<![\w.,])(?:(${NUM})\s?(?:[-–]|to)\s?)?(${NUM})\s?(${UNIT_ALT})(?![\w°%/])(\s+(?!and\b|or\b|of\b|to\b|in\b|on\b|at\b|is\b|for\b|after\b|before\b|with\b|than\b|from\b|more\b|less\b)[a-z]+)?`, "g");

// How people say an ending; others with up to three letters are spelled, longer ones are read.
const EXT_WORDS = { py: "pie", json: "jason", jsonl: "jason L", yaml: "yammel", yml: "yammel", txt: "text", md: "M D", png: "P N G", jpg: "J peg", jpeg: "J peg", gif: "gif", toml: "toml", lock: "lock", wav: "wave", onnx: "onyx", sql: "S Q L",
  html: "H T M L", htm: "H T M L", log: "log", zip: "zip", go: "go", env: "env", tar: "tar", lua: "lua", vue: "view", java: "java", bash: "bash", diff: "diff", patch: "patch", swift: "swift", dart: "dart", ini: "ini", launch: "launch", urdf: "U R D F", xacro: "zacro", ipynb: "notebook", svelte: "svelte" };
const EXTS = "jsonl|json|mjs|cjs|jsx|js|tsx|ts|md|pyi|py|rs|go|java|kt|swift|cpp|cxx|hpp|cc|cs|c|h|rb|php|sh|bash|zsh|ps1|scss|css|html|htm|xml|yml|yaml|toml|ini|cfg|conf|txt|log|lock|png|jpg|jpeg|gif|svg|wav|mp3|mp4|pdf|csv|sql|onnx|vue|svelte|lua|pl|r|dart|gradle|env|patch|diff|deb|zip|gz|tar|ipynb|launch|urdf|xacro|proto|ino|st";
const extWords = (e) => EXT_WORDS[e.toLowerCase()] || (e.length <= 3 ? e.toUpperCase().split("").join(" ") : e);

// "voiceModePlayer" / "voice-mode_player" → "voice mode player".
const nameWords = (s) => String(s).replace(/\b[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)+\b/g, (m) => m.toLowerCase()).replace(/([a-z0-9])([A-Z])(?=[a-z])/g, (m, a, b) => `${a} ${b.toLowerCase()}`)
  .replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_\-]+/g, " ").replace(/\s+/g, " ").trim();

const KNOWN_FILES = { "readme.md": "the readme", readme: "the readme", ".gitignore": "the git ignore file", ".env": "the dot env file", dockerfile: "the docker file", makefile: "the make file", "changelog.md": "the change log", "license": "the licence", "claude.md": "the Claude notes" };
function fileWords(p) {
  const clean = p.replace(/[\\/]+$/, "");
  const last = clean.split(/[\\/]/).pop() || clean;
  if (Object.hasOwn(KNOWN_FILES, last.toLowerCase())) return KNOWN_FILES[last.toLowerCase()];
  const m = /^(\.?[^.]*?)((?:\.[A-Za-z0-9]+)*)$/.exec(last);
  let base = m ? m[1] : last, exts = m ? m[2].split(".").filter(Boolean) : [];
  if (!base && exts.length) { base = exts.shift(); }   // ".env" → "env"
  base = base.replace(/^\./, "");
  // (Only the last extension is a file type: "player.test.js" → "player dot test dot J S".)
  return [nameWords(base), ...exts.map((e, k) => `dot ${k === exts.length - 1 ? extWords(e) : nameWords(e)}`)].filter(Boolean).join(" ");
}

const PARTS = { "1/2": "one half", "1/3": "one third", "2/3": "two thirds", "1/4": "one quarter", "3/4": "three quarters" };
const SIGNS = { "==": "double equals", "===": "triple equals", "=": "equals", "!=": "not equals", "!==": "not equals", ">=": "greater or equal", "<=": "less or equal", ">": "greater than", "<": "less than", "&&": "and", "||": "or", "!": "not", "=>": "the arrow", "->": "the arrow", "+": "plus", "-": "minus", "*": "star", "/": "slash", "\\": "backslash", "_": "underscore", "|": "pipe", "&": "ampersand", "#": "hash", "@": "at", "?": "question mark", ":": "colon", ";": "semicolon", ",": "comma", ".": "dot", "''": "an empty text", '""': "an empty text", "{}": "an empty object", "[]": "an empty list", "()": "brackets", "0": "zero", "~": "tilde", "%": "percent" };
const KEY_WORDS = { ctrl: "control", cmd: "command", "⌘": "command", alt: "alt", shift: "shift", esc: "escape", del: "delete", ins: "insert", enter: "enter", return: "return", tab: "tab", space: "space", win: "windows", option: "option", up: "up", down: "down", left: "left", right: "right" };
const KEYS = /^(?:ctrl|cmd|⌘|alt|shift|win|option|control|command)(?:\s?\+\s?(?:[A-Za-z]+|\d|[.,/\\`=-]))+$/i, keyWords = (k) => k.split("+").map((x) => { const w = x.trim(); return KEY_WORDS[w.toLowerCase()] || SIGNS[w] || (w.length === 1 ? (/\d/.test(w) ? ONES[+w] : w.toUpperCase()) : w); }).join(" ");
// A Mac's keys as Claude writes them: ⌘K, ⌥⇧F, ⌃C. The voice has no sound for these signs and would say only "K"
const MAC = { "⌘": "command", "⌥": "option", "⇧": "shift", "⌃": "control", "↩": "return", "⏎": "return", "⌫": "delete", "⎋": "escape", "⇥": "tab" };
const macKeys = (t) => t.replace(/([⌘⌥⇧⌃](?:\s?\+?\s?[⌘⌥⇧⌃])*)(?:(?:\s?\+\s?)?([↩⏎⌫⎋⇥]|,(?= (?:to|opens?|for)\b)|(?:F\d{1,2}|[A-Za-z]{2,9}|[A-Za-z\d/\\`=-])(?![A-Za-z\d])))?|[↩⏎⌫⎋⇥]/g, (m, mods, key) => { const k = mods ? [...mods].filter((c) => MAC[c]).map((c) => MAC[c]) : [MAC[m]]; if (key) k.push(MAC[key] || (/^F\d/.test(key) ? `F ${cardinal(+key.slice(1))}` : keyWords(key))); return k.join(" "); });
const SHELL = /^(npm|npx|yarn|pnpm|node|git|python3?|pip3?|cargo|go|make|docker|kubectl|cd|ls|rm|cp|mv|mkdir|curl|wget|sudo|apt|brew|\.\/)\b/;
// Inline code: a short name is read; anything longer is a phrase pointing at the screen.
function inlineCode(code, state) {
  const c = code.trim();
  if (!c) return ""; if (Object.hasOwn(SIGNS, c)) return SIGNS[c];
  if (KEYS.test(c)) return keyWords(c); if (/^[⌘⌥⇧⌃↩⏎⌫⎋⇥]/.test(c)) return macKeys(c); let e;
  if (/^[-+]?\d+(?:[.,]\d+)*%?$/.test(c)) return c.replace(/^-/, "minus ").replace(/^\+/, "plus "); if ((e = /^<\/?([A-Za-z][\w-]*)\s*\/?>$/.exec(c))) return nameWords(e[1]); if ((e = /^\*\.(\w+)$/.exec(c))) return `dot ${extWords(e[1])}`; if ((e = /^(\w+(?:Error|Exception|Warning))\b/.exec(c))) return nameWords(e[1]);
  if (c.length <= 32 && /^[\w$@.:\/\\-]+(\(\))?$/.test(c)) {
    if (/[\\/]/.test(c) || Object.hasOwn(KNOWN_FILES, c.toLowerCase()) || new RegExp(`\\.(${EXTS})(:\\d+(-\\d+)?)?$`, "i").test(c)) return c;      // a file: the rule for paths says it
    return nameWords(c.replace(/\(\)$/, "").replace(/[.:]+/g, " ").replace(/^[$@]/, ""));
  }
  const w = c.split(/\s+/); if (w.length >= 3 && w.length <= 5 && w.some((x) => Object.hasOwn(SIGNS, x)) && w.every((x) => Object.hasOwn(SIGNS, x) || /^(?:[A-Za-z_][\w.]*|\d+(?:\.\d+)?)$/.test(x))) return w.map((x) => (x === "==" || x === "===" ? "equals" : Object.hasOwn(SIGNS, x) ? SIGNS[x] : nameWords(x.replace(/[.](?=\D)/g, " ")))).join(" ");      // `x == y`
  if (w.length <= 3 && c.length <= 32 && w.every((x) => /^[A-Za-z][\w-]*$/.test(x))) return w.map(nameWords).join(" ");      // `npm test`, `git push`
  state.codeSaid = true;
  return SHELL.test(c) || / --?\w/.test(c) ? "the command on screen" : "the code on screen";
}


function normalize(text, state = {}) {
  let t = String(text || "");

  // Fenced code: never read; the first block of a reply is mentioned once.
  t = t.replace(/(^|\n)[ \t]*(```|~~~)[^\n]*\n?[\s\S]*?(?:\n[ \t]*\2[ \t]*(?=\n|$)|$)/g, (m, lead) => {
    state.codeSaid = true; return lead;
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
  const pathRe = new RegExp(String.raw`(?<![\w@/\\.:-])((?:~|\.{1,2})?[\\/]?(?:[\w.@-]+[\\/])+(?:[\w.@-]*[\w@-])?|(?:[\w-]+(?:\.[\w-]+)*)?\.(?:${EXTS}|gitignore)|Dockerfile|Makefile)(?::(\d+)(?:-(\d+))?(?::\d+)?|#L(\d+))?(?![\w\\/-])`, "gi");
  t = t.replace(pathRe, (m, p, l1, to, l2, off, all) => {
    const line = l1 || l2;
    const slashes = (p.match(/[\\/]/g) || []).length, ext = new RegExp(`\\.(${EXTS})$`, "i").test(p), rooted = /^(~|\.{1,2}[\\/]|[\\/])/.test(p), last = p.split(/[\\/]/).filter(Boolean).pop() || "", known = Object.hasOwn(KNOWN_FILES, last.toLowerCase());
    if (!ext && !rooted && !known && slashes < 2 && !/[\\/]$/.test(p)) return m;      // "and/or", "TCP/IP"
    if (/^\d+(\.\d+)+$/.test(p)) return m;                                        // a version, no file
    let w = fileWords(p); const at = line ? `, ${to ? `lines ${numberWords(line)} to ${numberWords(to)}` : `line ${numberWords(line)}`},` : "", before = all.slice(0, off), noun = /^\s+(?:file|folder|directory)\b/.test(all.slice(off + m.length));
    if (/\b(the|a|an|this|that|your|my|our|its|their|new|old|whole|file|files|folder)\s+$/i.test(before)) return w.replace(/^the /, "") + at; if (ext || known || noun) return w + at;
    return `the ${/[\\/]$/.test(p) || !rooted ? "folder" : "file"} ${w}${at}`;
  });

  // Names of files that are words. Written as it sounds: "readme" came out as "raid me" in all ten voices, "reed me" in none (test/measure.py spelled)
  t = t.replace(/\bread_?me\b/gi, "reed me").replace(/\b(c)hange_?log(s?)\b/gi, (m, c, s) => `${/^Ch/.test(m) ? c : "c"}hange log${s}`).replace(/\bLICEN[SC]E\b/g, "licence").replace(/\bTODOs\b/g, "to dos").replace(/\byaml\b/gi, "yammel");

  // Things people don't read as numbers.
  t = t.replace(/\b(?:(?:the )?commit )?(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b/gi, "the commit");
  t = t.replace(/\b(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})(?::(\d{2,5}))?\b/g, (m, a, b, c, d, port) => `${[a, b, c, d].map(digits).join(" dot ")}${port ? `, port ${digits(port)}` : ""}`);
  t = t.replace(/\blocalhost(?::(\d{2,5}))?\b/gi, (m, port) => `local host${port ? `, port ${digits(port)}` : ""}`).replace(/\b(port|PIN|pin code|extension)\s+(\d{3,5})\b/g, (m, w, n) => `${w} ${digits(n)}`);
  t = t.replace(/\b(HTTP|status|status code|error|code)\s+([1-5])0([1-9])\b/g, (m, w, a, b) => `${w} ${ONES[a]} oh ${ONES[b]}`);
  t = t.replace(/(?<![\w.])\+(\d+)\s?[,/ ]\s?[-−–](\d+)(?![\w.])/g, (m, a, b) => `${cardinal(+a)} ${+a === 1 ? "line" : "lines"} added, ${cardinal(+b)} removed`);
  t = t.replace(/(?<![\w./])(?:all )?(\d+)\/\1(?= [a-z]+)/gi, (m, a) => `${/^A/.test(m) ? "All" : "all"} ${cardinal(+a)}`);
  t = t.replace(/(?<![\w./])(\d+)\/(\d+)(?![\w./])(?=(\s+(?:of|second|metre|the)\b)?)/g, (m, a, b) => PARTS[m] || `${cardinal(+a)} of ${cardinal(+b)}`);
  t = t.replace(/\b(Python|Node(?:\.js)?|Vue|Vite|Java|Electron|Ubuntu|Debian|Qt|Go|Rust|Django|React|TypeScript|ROS|Kural|version|Version)\s+v?(\d+)\.(\d+)(?![\w.]*\d)/g, (m, w, a, b) => `${w} ${cardinal(+a)} ${/^0\d/.test(b) ? `oh ${ONES[+b]}` : `point ${cardinal(+b)}`}`);
  t = macKeys(t);
  t = t.replace(/(?<![\w+])((?:ctrl|cmd|⌘|alt|shift|option|control|command)(?:\s?\+\s?(?:[A-Za-z]+|\d))+)(?!\w)/gi, (m, k) => (KEYS.test(k) ? keyWords(k) : m));
  t = t.replace(new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)? (${MONTHS.map((x) => `${x}|${x.slice(0, 3)}`).join("|")})\\b\\.?(?:,? ((?:1[1-9]|20)\\d\\d)\\b)?`, "g"), (m, d, mo, y) => (+d >= 1 && +d <= 31 ? `the ${ordinal(+d)} of ${MONTHS.find((x) => x.startsWith(mo))}${y ? `, ${year(+y)}` : ""}` : m));
  t = t.replace(/\b(?:pull request|PR)\s*#(\d+)/gi, (m, n) => `pull request ${cardinal(+n)}`);
  t = t.replace(/[±]\s?(?=\d)/g, "plus or minus ").replace(/[≈~]\s?(?=\d)/g, "about ").replace(/\s?≥\s?/g, " at least ").replace(/\s?≤\s?/g, " at most ").replace(/\s(>=|<=|===?|!==?|>|<)\s/g, (m, o) => ` ${{ ">": "is more than", "<": "is less than", ">=": "is at least", "<=": "is at most" }[o] || SIGNS[o]} `);

  // Numbers.
  t = t.replace(/\bbetween\s+(\d+(?:\.\d+)?)\s?[-–]\s?(?=\d)/gi, "between $1 and ").replace(/\bline (\d+)\s?[-–]\s?(\d+)\b/gi, "lines $1 to $2").replace(/\butf-?(\d+)/gi, "U T F $1").replace(/\bbase(\d\d)\b/gi, "base $1").replace(/\bx86([_-]64)?\b/g, (m, l) => `x eighty-six${l ? " sixty-four" : ""}`);
  t = t.replace(/\b(\d{4})-(\d{2})-(\d{2})\b/g, (m, y, mo, d) => (+mo >= 1 && +mo <= 12 && +d >= 1 && +d <= 31 ? `the ${ordinal(+d)} of ${MONTHS[+mo - 1]}, ${year(+y)}` : m));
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
  t = t.replace(UNIT_RE, (m, from, n, u, next = "", off, all) => {
    const [one, many] = UNIT_OF.get(u), v = Number(n.replace(/,/g, "")), before = all.slice(0, off);
    if (!from && v === 0.5 && ["s", "h"].includes(u) && !/\ba\s*$/i.test(before)) return `half ${u === "h" ? "an hour" : "a second"}${next}`;
    const each = next && /\b(?:an?|the|this|that|every|each)\s+$/i.test(before);       // "a 5 m cable": a five metre cable
    return `${from ? `${numberWords(from)} to ` : ""}${numberWords(n)} ${v === 1 || each ? one : many}${next}`;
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

  // Brackets and dashes are small pauses. Capitals of a name are its letters, a shouted word is a word.
  t = t.replace(/\s*\(([^()]*)\)/g, (m, x) => (x.trim() ? `, ${x.trim()},` : "")).replace(/\s+[-–—]+\s+|\s*—\s*/g, ", ");
  t = t.replace(/\b(NOT|NO|ALL|MUST|NEVER|ALWAYS|ONLY|AND|OR|DO|STOP|BOTH|ANY|EVERY|IS|DONE|TODO|FIXME|WARNING|IMPORTANT|NOTE|TRUE|FALSE|NULL)\b/g, (w) => ({ TODO: "to do", FIXME: "fix me" }[w] || w.toLowerCase())).replace(/\bPRs\b/g, "pull requests").replace(/\bPR\b/g, "pull request");

  // Symbols.
  t = t.replace(/\s&\s/g, " and ").replace(/\s?(->|→|=>)\s?/g, " to ").replace(/\s\+\s/g, " plus ").replace(/\s=\s/g, " equals ")
    .replace(/~(?=\s?\w)/g, "about ").replace(/[*_#|<>{}\[\]\\^]+/g, " ");
  // A camelCase name in the prose ("parseTokens") as its words; Supertonic would read it as one long word.
  t = t.replace(/\b[a-z]+(?:[A-Z][a-z0-9]+)+\b/g, (w) => nameWords(w));

  // The markers: the code sentence (once), the link phrase.
  t = t.replace(/\u0003/g, "the link on your screen").replace(/\u0001(?:FILE|DIR)?/g, "");
  t = t.replace(/[ \t]*\n+[ \t]*/g, " ").replace(/\s+/g, " ").replace(/\s+([,.!?;:])/g, "$1").replace(/[,;:]+(?=\s*[,.!?;:])/g, "")
    .replace(/^[\s,.;:!?-]+/, "").trim();
  t = t.replace(/\b(the|a|an|this|that|these|those|your|my|our|its) the (code|command) on screen/gi, "$1 $2 on screen").replace(/²/g, " squared").replace(/³/g, " cubed");
  return /[A-Za-z]/.test(t) ? t : "";
}

module.exports = { normalize, cardinal, ordinal, decimal, year, numberWords, fileWords };
