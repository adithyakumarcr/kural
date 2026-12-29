// What a whole sentence means for the app: "open preflow", "go to line 28", "next error". No AI, nothing leaves the computer. Pure: it
// only reads the words. A sentence that fits only in part is no command: it goes to the chat as he said it, never half of it.
const { spoken } = require("./names"), { BOARD } = require("../../protocol/messages.mjs");
const ONES = { zero: 0, oh: 0, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12, thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19 };
const TENS = { twenty: 20, thirty: 30, forty: 40, fourty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90 };
/** "42", "forty two", "one hundred and five", "two eighteen" (218), "one oh five" (105) -> the number, else null. */
function number(text) {
  const t = String(text).toLowerCase().replace(/(\d),(?=\d{3}\b)/g, "$1").trim(); if (/^\d+$/.test(t)) return +t; const w = t.split(/[\s-]+/).filter((x) => x && x !== "and"); if (!w.length) return null;
  let all = 0, n = 0, digits = "", size = 0;       // size: how the last word was: 1 ones, 2 teens and tens, 3 hundred
  for (const x of w) {
    if (x === "hundred") { if (!n || n > 99) return null; n *= 100; size = 3; } else if (x === "thousand") { if (!n) return null; all += n * 1000; n = 0; size = 0; }
    else { const v = x in ONES ? ONES[x] : x in TENS ? TENS[x] : /^\d+$/.test(x) ? +x : null; if (v === null) return null; if (size === 3 || size === 0) n += v; else if (size === 2 && n % 10 === 0 && n % 100 >= 20 && v < 10 && x !== "oh") n += v; else { digits += String(n); n = v; if (digits.length > 6) return null; } size = v < 10 ? 1 : 2; }
  }
  return digits ? +(digits + String(n)) : all + n;
}
const ORDER = { first: 1, second: 2, third: 3, fourth: 4, fifth: 5 }, NEAR = { won: 1, to: 2, too: 2, tree: 3, for: 4, fore: 4, five: 5, hive: 5 };
/** While numbers are on the screen: "two", "number two", "the second one" -> 2. "none", "cancel" -> 0. Else null. */
function choice(t) {
  t = plain(t).replace(/#\s?(?=\d)/g, "").replace(/\b(\d+)(?:st|nd|rd|th)\b/g, "$1"); if (/^(none|none of (them|these|those)|neither|cancel|never mind|nothing)$/.test(t)) return 0; const m = /^(?:take |open |use |the |numbers? |option |no (?=\d)|i mean )*(.+?)(?: one| please)?$/.exec(t), x = m ? m[1] : t; if (x in ORDER) return ORDER[x]; if (x in NEAR) return NEAR[x]; const n = number(x); return n >= 1 && n <= 5 ? n : null;
}
/** Only a number: "2", "Two.", "number two". Also what "two" and "four" are misheard as. */
const alone = (t) => { const x = plain(t).replace(/^(?:numbers?|option|no) (?=\S)/, "").replace(/^#\s?(?=\d)/, ""); return x in NEAR || number(x) !== null; };
/** Without the full stop, "please" and "Kural": what Whisper adds and people say. */
const plain = (t) => String(t).toLowerCase().replace(/[“”"]/g, "").replace(/(?<!\w)[‘’'`]|[‘’'`](?!\w)/g, "").replace(/’/g, "'").replace(/[,!?;:]+/g, " ").replace(/\.+(?=\s|$)/g, " ").replace(/\bnevermind\b/g, "never mind").replace(/\s+/g, " ").trim()
  .replace(/^(?:(?:okay|ok|hey|kural|kurol|coral|please|now|and|then|um|uh|so|can you|could you|would you|will you|let's|let us|just|go ahead and|i want (?:you )?to|i'd like (?:you )?to|i would like (?:you )?to) )+(?=\S)/, "").replace(/(?: (?:please|now|kural|for me|again please|in the editor|thanks|thank you))+$/, "").trim().replace(/^((?:split|scroll|move)\b.*) (?:write|rite)$/, "$1 right");

/** Every word that could be a yes. Whoever says one of these while a card waits is told to click. More than claude/chat.js takes for a yes. */
const AGREE = /^(?:(?:yes|yeah|yep|yup|ya|ja|jawohl|aye|ok|okay|okey|k|sure|of course|certainly|absolutely|definitely|right|fine|good|great|perfect|correct|klar|genau|gut|mach|please|kural|then|just|now|i|you|we|can|may|do|that|this|it|them|so|go|ahead|on|run|start|execute|send|allow|allowed|accept|accepted|approve|approved|confirm|confirmed|agree|agreed|permit|permission|granted|proceed|continue|always|all|everything|in|chat|hold|press|click|enter|commit|push|to|main|the|command|commands|robot|machine|is|sounds|looks|with|and|for|me|once|thanks|thank|a|lets|let's|let|us|button|card|yes's|go's)\b[\s.,!?]*)+$/i;
const CORE = /\b(yes|yeah|yep|yup|ya|ja|jawohl|aye|ok|okay|okey|k|sure|of course|certainly|absolutely|definitely|right|fine|good|great|perfect|correct|klar|genau|gut|mach|do|go|run|start|execute|send|allow|allowed|accept|accepted|approve|approved|confirm|confirmed|agree|agreed|permit|permission|granted|proceed|continue|always|press|click|enter|commit|push|hold)\b/i;
const agrees = (t) => { const s = String(t).replace(/[“”"’'`]/g, "'").trim(); return AGREE.test(s) && CORE.test(s) && s.split(/\s+/).length <= 10; };
const refuses = (t) => /^(?:no|nope|nein|don't|dont|do not|deny|denied|refuse|reject|not(?: now)?|never mind|never|skip|skip it)(?: (?:do|run|allow|send|that|it|this|don't|do it|way|thanks|thank you))*$/.test(plain(t));

const PAGE = { chat: "chat", "the chat": "chat", chats: "chat", code: "code", "the code": "code", editor: "code", "the editor": "code", ...(BOARD ? { board: "board", "the board": "board" } : {}), settings: "settings", "the settings": "settings" };
/** The pages of the settings, and the rules of the project, by the names people give them. The first ones only with "settings" or "page" beside them: alone they are words of every day. */
const SET = { look: "Look", appearance: "Look", themes: "Look", "colours and themes": "Look", "colors and themes": "Look", ai: "AI", voice: "Voice", "voice mode": "Voice", general: "General" };
const NAMED = { roles: "Roles", skills: "Skills", connectors: "Connectors", plugins: "Plugins", "plug ins": "Plugins", "plug-ins": "Plugins", shortcuts: "Shortcuts", "short cuts": "Shortcuts", "shortcuts for messages": "Shortcuts", computers: "Devices", "remote pc": "Devices", "remote pcs": "Devices", "kural rules": "KuralRules", "rules for all projects": "KuralRules", "rules for every project": "KuralRules", rules: "Rules", "project rules": "Rules", "rules of this project": "Rules", "rules of the project": "Rules", "rules for this project": "Rules" };
const TO = "(?:go to|goto|open up|open|switch to|take me to|show me|show|bring up) ", OF = "(?:the |my |kural's )?";
const SETS = [`^(?:${TO})?${OF}settings? (?:page )?(?:(?:for|of|about) )?${OF}(.+?)(?: page| settings)?$`, `^(?:${TO})?${OF}(.+?) (?:page|settings?|settings page)(?: (?:in|of) ${OF}settings)?$`, `^(?:${TO})?${OF}(.+?) (?:in|of) ${OF}settings$`, `^${TO}my (.+)$`].map((x) => new RegExp(x));
/** "open the skills", "voice settings", "settings, connectors" -> {do: "set", page}. bare: he named neither page nor settings, it may be a file of that name. */
function setting(t) {
  for (const [i, re] of SETS.entries()) { const q = re.exec(t)?.[1]; if (!q) continue; const n = [q, `${q}s`].find((x) => Object.hasOwn(NAMED, x)); if (n) return { do: "set", page: NAMED[n] }; if (i < 3 && Object.hasOwn(SET, q)) return { do: "set", page: SET[q] }; }
  const q = new RegExp(`^${TO}(?:the )?(.+)$`).exec(t)?.[1]; return q && Object.hasOwn(NAMED, q) ? { do: "set", page: NAMED[q], bare: q } : null;
}
const A = "(?:the |this |that )?", GO = "(?:go to|goto|go two|jump to|take me to|show me|show|move to)";
const SAME = [
  [/^(?:go )?back$|^go back (?:one|again)$|^(?:the )?(?:previous|last) (?:place|position)$/, { do: "nav", what: "back" }], [/^(?:go )?forwards?$|^go forwards? again$/, { do: "nav", what: "forward" }],
  [/^(?:go to |show |show me |jump to )?(?:the |my )?last (?:change|edit)$/, { do: "nav", what: "lastEdit" }],
  [/^(?:go to |show |show me |jump to )?(?:the )?next (?:error|problem|mistake)$/, { do: "nav", what: "nextError" }], [/^(?:go to |show |show me |jump to )?(?:the )?(?:previous|last) (?:error|problem|mistake)$/, { do: "nav", what: "prevError" }],
  [/^(?:scroll|page|go|move) down(?: a (?:bit|little|page))?$|^(?:down|further down|scroll)$/, { do: "nav", what: "down" }], [/^(?:scroll|page|go|move) up(?: a (?:bit|little|page))?$|^(?:up|further up)$/, { do: "nav", what: "up" }],
  [new RegExp(`^(?:(?:scroll|go|jump) (?:to |all the way (?:to |up )?)?)?(?:the )?(?:top|start|beginning)(?: of (?:the|this) (?:file|page))?$`), { do: "nav", what: "top" }], [/^(?:(?:scroll|go|jump) (?:to |all the way (?:to |down )?)?)?(?:the )?(?:end|bottom)(?: of (?:the|this) (?:file|page))?$/, { do: "nav", what: "end" }],
  [new RegExp(`^close ${A}(?:file|tab)$`), { do: "nav", what: "closeTab" }], [/^(?:go to )?(?:the )?next (?:tab|file)$/, { do: "nav", what: "nextTab" }], [/^(?:go to )?(?:the )?(?:previous|last) (?:tab|file)$/, { do: "nav", what: "prevTab" }],
  [/^(?:show|open|see|show me|let me see|go to|review) (?:me )?(?:the |my |your |all |all the )?changes$/, { do: "changes" }],
  [/^(?:make it|switch to|turn it|go|use)(?: the)? (light|dark)(?: mode| theme)?$|^(light|dark) (?:mode|theme)$/, (m) => ({ do: "theme", mode: m[1] || m[2] })],
  // A machine first: nobody may believe that a word stops one
  [/^(?:emergency|e) ?-?stop$|^(?:stop|halt|hold|pause|freeze|abort|kill|switch off|turn off|shut down)(?: the| that| this)? (?:robots?|machines?|arms?|cell|controller|motors?|torch|arc|laser|welding|weld|gas|movement|motion|moving|press|conveyor|spindle|axis|axes)(?: .{0,20})?$/, { do: "machine" }],
  [/^(?:stop|cancel|end|abort|kill)(?: the| this| that| your)? (?:job|work|task|answer|chat|run|command)$|^stop working$|^stop what you(?:'re| are) doing$/, { do: "stopJob" }],
  [/^(?:stop|quiet|be quiet|silence|shush|hush|enough|that's enough|shut up|stop (?:talking|speaking|reading|it|that)|stop stop(?: stop)*)$/, { do: "quiet" }],
  [/^(?:again|repeat|repeat (?:that|it)|say (?:that|it) again|once more|one more time|what did you say|what was that|pardon|sorry what)$/, { do: "again" }],
  [/^(?:(?:speak |talk |a (?:bit|little) |much )*slower|slow down|(?:you're |you are )?too fast)$/, { do: "speed", by: -1 }], [/^(?:(?:speak |talk |a (?:bit|little) |much )*(?:faster|quicker)|speed up|(?:you're |you are )?too slow)$/, { do: "speed", by: 1 }],
];
/** What the editor, the message and the page can do besides. The rest is found in what is on the screen (act.js), so that nothing has to be listed twice. */
const nav = (what) => ({ do: "nav", what }), key = (name) => ({ do: "key", name }), THE = "(?:the |this |that |my |your )?";
const WINDOW = "(?:(?:the|this|that|my|kural's) )?(?:settings|setting|window|menu|dialogue?|box|page|pop-?up|search|list|changes|review|preview|manage project|project (?:page|window|settings|menu|list)|manage project (?:page|window))", TOWARDS = "(?: (?:to the )?(right|down|bottom|below|side|left))?";
const beside = (m) => (/down|bottom|below/.test(m[1] || "") ? "Down" : "Right");
const MORE = [
  // what lies over the page goes first; act.js asks the page
  [new RegExp(`^(?:close|exit|leave|dismiss|hide|get out of) ${WINDOW}$|^(?:close|cancel|dismiss|exit|escape)(?: (?:it|this|that))?$`), (m) => ({ do: "shut", bare: /^(?:close|cancel|dismiss|exit|escape)(?: (?:it|this|that))?$/.test(m[0]), close: /^close/.test(m[0]) })],
  [/^(?:open|show|show me|go to)?(?: ?the| ?my)? ?(?:project|projects) (?:menu|list|picker|switcher)$/, key("projects")], [/^(?:(?:open|show|show me|go to) )?(?:the )?(?:manage (?:the |this |my )?project(?: page| window)?|project (?:page|window|settings))$/, key("manage")],
  [/^(?:go to |switch to |show |show me |open )?(?:the )?next (?:chat|conversation)$/, key("nextChat")], [/^(?:go to |switch to |show |show me |open )?(?:the )?(?:previous|last) (?:chat|conversation)$/, key("prevChat")], [/^close (?:the |this |that |my )?(?:chat|conversation)$/, key("closeChat")],
  [new RegExp(`^split (?:the |this |my )?(?:chat|chats|conversation)${TOWARDS}$`), (m) => key(`splitChat${beside(m)}`)], [new RegExp(`^split (?:the |this |my )?(?:editor|file|code|tab)${TOWARDS}$`), (m) => ({ do: "nav", what: "command", q: `voice:split${beside(m)}`, word: "Split." })],
  [/^(?:run|start|execute) (?:the |all |all the |all of the |my )?(?:unit )?tests?(?: again)?$/, { do: "tests" }],
  [/^(?:clear|delete|remove|erase) (?:all )?(?:of )?(?:the |my |these )?(?:chats|conversations)$/, { do: "clearChats" }],
  [/^(?:discard|undo|revert|reset|throw away) (?:all|everything|all of it)(?: of)?(?: (?:the|my|your|these))?(?: changes| edits| work)?$|^(?:discard|revert|throw away) (?:the |my |your |these )?changes$/, { do: "undoAll" }],
  [/^(?:delete|remove|trash) (?:this|the|that|the open|the current) file$/, { do: "delete", q: "" }],
  [/^(?:go to|show|show me|jump to|open|take me to|find|where is) (?:the |its |this )?definition$|^where is (?:this|that|it) (?:defined|made|declared)$/, nav("definition")], [/^(?:show|show me|find|go to|list) (?:all )?(?:the |its )?(?:references|usages|uses)$|^where is (?:this|that|it) used$/, nav("references")],
  [/^save(?: (?:it|this|that|the file|this file|file|all|everything))?$/, nav("save")],
  [/^(?:hide|close)(?: the)? (?:left |right )?(?:side ?bar|side panel)$/, { ...nav("sidebar"), q: "close", word: "Closed." }], [/^(?:hide|close)(?: the)? (?:terminal|console)$/, { ...nav("terminal"), q: "close", word: "Closed." }], [/^(?:hide|close)(?: the)? (?:bottom )?panel$/, { ...nav("panel"), q: "close", word: "Closed." }],
  [/^(?:show|show me|open)(?: the)? (?:left |right )?(?:side ?bar|side panel)$/, { ...nav("sidebar"), q: "open" }], [/^toggle(?: the)? (?:left |right )?(?:side ?bar|side panel)$/, nav("sidebar")], [/^(?:open|show|show me|go to|toggle)(?: the| a)? (?:terminal|console)$/, nav("terminal")], [/^show(?: me)?(?: the)? (?:bottom )?panel$/, { ...nav("panel"), q: "open" }], [/^toggle(?: the)? (?:bottom )?panel$/, nav("panel")],
  [/^(?:open|show|show me|go to)(?: the)? (?:explorer|file ?tree|files|file list)$/, nav("explorer")], [/^(?:open|show|show me|go to)(?: the)? (?:source control|git)$/, nav("scm")],
  [/^(?:go to |show |show me |jump to )?(?:the )?next change$/, nav("nextChange")], [/^(?:go to |show |show me |jump to )?(?:the )?(?:previous|last one|change before) ?(?:change)?$/, nav("prevChange")], [/^(?:keep|accept|take) (?:it|this|that|the change|this change|that change)$|^keep$/, nav("keep")], [/^(?:undo|reject|revert) (?:it|this|that|the change|this change|that change)$|^undo$/, nav("undo")],
  [/^(?:zoom in|bigger|larger|make (?:it|everything|(?:the )?text) (?:bigger|larger))$/, key("zoomIn")], [/^(?:zoom out|smaller|make (?:it|everything|(?:the )?text) smaller)$/, key("zoomOut")], [/^(?:reset (?:the )?zoom|normal size|zoom reset)$/, key("zoomReset")],
  [/^(?:go to |switch to )?(?:the )?next project$/, key("next")], [/^(?:go to |switch to )?(?:the )?(?:previous|last) project$/, key("prev")], [new RegExp(`^close ${THE}project$`), key("closeProject")], [/^(?:show|open|show me|list)(?: the| my| all)?(?: my)? projects$/, key("projects")],
  [/^(?:(?:start|open|make|create|begin) )?(?:a |another |the )?new (?:chat|conversation)$/, { do: "newChat" }],
  // a spoken "as" is nearly always heard as "is": then it is this only when there is a role of that name
  [/^(?:(?:start|open|make|create|begin) )?(?:a |another |the )?new (?:chat|conversation) (as|is|has) (?:a |an |the |my )?(.+)$/, (m) => (m[1] === "as" ? { do: "newChat", role: m[2] } : /^the /.test(m[0]) ? null : { do: "newChat", role: m[2], heard: true })],
  [new RegExp(`^(?:send|submit)(?: ${THE}(?:it|message|that|this|off))?$`), { do: "send" }], [new RegExp(`^(?:clear|delete|empty|remove|discard) ${THE}(?:message|box|draft|text)$|^start over$`), { do: "clear" }],
  [new RegExp(`^(?:commit(?: and push)?|push|merge)(?: ${THE}(?:it|this|that|changes?|work|files|everything|all of it))? (?:to|on|into|in) (?:the )?(?:main|master)(?: branch)?$`), { do: "commit", what: "main" }],
  [new RegExp(`^commit(?: ${THE}(?:it|this|that|changes?|work|files|everything|all of it))?$`), { do: "commit", what: "commit" }], [new RegExp(`^commit (?:${THE}(?:it|changes) )?(?:and )?push(?: it)?$|^push(?: ${THE}(?:it|changes|branch|commit))?$`), { do: "commit", what: "push" }],
  [/^(?:read (?:me )?|readme )(?:it|that|this|(?:the|your|its) (?:last )?answer|the last message|(?:aloud|allowed|a loud)|out loud)(?: (?:again|(?:aloud|allowed|a loud)|out|out loud|to me))*$/, { do: "read" }], [/^(?:what is|what's|read)(?: me)? the (?:question|card)$|^what (?:do you|does it) (?:need|want|ask)(?: from me)?$/, { do: "card" }],
  [/^(?:what can (?:i|you) (?:say|do)(?: here)?|help|help me|voice commands|show(?: me)? the (?:voice )?commands)$/, { do: "help" }], [/^(?:stop listening|(?:turn |switch )?(?:the )?(?:microphone|mic) off|(?:turn|switch) off (?:the )?(?:microphone|mic)|go to sleep|good ?bye(?: kural)?|that's all|that is all)$/, { do: "off" }],
];
const LINES = /^(?:lines? |line number |number )?(.+?)(?: (?:to|through|until|till|and|up to) (?:line )?(.+))?$/;
/** "line 28", "28 to 36" -> {line, to}, else null. */
function lines(t, bare) { if (!bare && !/^lines? /.test(t)) return null; t = t.replace(/(\d)\s?[-–]\s?(?=\d)/g, "$1 to "); const all = number(t.replace(/^lines? (?:number )?/, "")); if (all) return { line: all }; const m = LINES.exec(t); if (!m) return null; const a = number(m[1]), b = m[2] ? number(m[2]) : null; if (!a || (m[2] && !b)) return null; return b && b !== a ? { line: Math.min(a, b), to: Math.max(a, b) } : { line: a }; }
/** Things people ask the chat to open or go to: no file. */
const WORK = /^(?:a|an|another|new)\b|\b(?:pull request|pr|issue|ticket|terminal|browser|branch|preview|website|page|link|window|connection|socket|port|and|then|so that|because|if|when|where|which|that|how|what|why|who|everything|everywhere|all)\b/;

const KIND = "(?:function|method|class|variable|constant|component|symbol|type|struct|interface)";

/** -> {do: ...} or null (it goes to the chat). */
function parse(text) {
  const t = plain(text); if (!t || t.length > 120) return null;
  for (const [re, v] of SAME) { const m = re.exec(t); if (m) return typeof v === "function" ? v(m) : { ...v }; }
  for (const [re, v] of MORE) { const m = re.exec(t); if (m) return typeof v === "function" ? v(m) : { ...v }; }
  const set = setting(t); if (set) return set;
  let m = /^(?:open|open up|show|show me|go to|reveal|expand|unfold)(?: up)? (?:the |my )?(?:folder (?:called |named )?(.+)|(.+?) (?:folder|directory))$/.exec(t); if (m && !/ (?:in|from|of) /.test(` ${m[1] || m[2]} `) && !WORK.test(m[1] || m[2])) return { do: "folder", q: m[1] || m[2] };
  m = /^(?:delete|remove|trash) (?:the |my )?(.+)$/.exec(t); if (m && !WORK.test(m[1])) { const f = file(m[1]); if (f.sure && f.q.split(" ").length <= 4) return { do: "delete", ...f }; }
  m = /^(?:search|look|find)(?: everywhere| all files| the (?:files|code|project))? for (.+?)(?: in (?:the |all |all the )?(?:files|code|project|repo))?$|^(?:find|search) (.+) in (?:the |all |all the )?(?:files|code|project|repo)$|^search (.+)$/.exec(t); if (m) return { do: "nav", what: "search", q: (m[1] || m[2] || m[3]).replace(/^the words? (?=\S)/, "") };
  m = new RegExp(`^(?:(?:${GO}|open|switch to|mark|select) )?(lines? .+)$`).exec(t); if (m) { const l = lines(m[1]); if (l) return { do: "line", ...l }; } m = /^(?:go to|goto|jump to) (.+)$/.exec(t); if (m) { const n = lines(m[1], true); if (n) return { do: "line", ...n }; }
  m = new RegExp(`^(?:${GO}|open|switch to|back to|go back to) (.+?)(?: page| view)?$`).exec(t); if (m && Object.hasOwn(PAGE, m[1])) return { do: "page", name: PAGE[m[1]] };
  if (Object.hasOwn(PAGE, t) && t !== "editor") return { do: "page", name: PAGE[t] };
  m = /^(?:open|switch to|go to|show)(?: the| my)? project (.+)$|^(?:open|switch to|go to)(?: the| my)? (.+?) project$/.exec(t); if (m) return { do: "project", q: m[1] || m[2] };
  m = /^(?:open|show|show me|go to)(?: up)? (.+?)(?:,| and)?(?: and)? (?:(?:go|jump) to |at |on |in )?(?:the )?(lines? .+)$/.exec(t); if (m) { const l = lines(m[2]); if (l && !WORK.test(m[1])) return { do: "open", ...file(m[1]), ...l }; }
  m = new RegExp(`^(?:open|open up|show me|show|go to|goto|jump to|take me to) (?:the )?(?:${KIND} (.+)|(.+) ${KIND})$`).exec(t); if (m && !WORK.test(m[1] || m[2])) return { do: "name", q: m[1] || m[2], sure: true };
  m = /^(?:open|open up|show me|show|bring up|pull up|load|display|let me see|see|switch to|open me|go into)(?: up)? (.+)$/.exec(t); if (m && !WORK.test(m[1])) { const f = file(m[1]); if (f.sure || f.q.replace(/ (?:in|from|of) (?:the )?\S+(?: folder| repo| repository)?$/, "").split(" ").length <= 4) return { do: "open", ...f }; return null; }
  m = /^(?:go to|goto|jump to|take me to)( where)? (.+)$/.exec(t); if (m && !/^lines?$/.test(m[2]) && !WORK.test(m[2].replace(/^the /, ""))) { const f = file(m[2]); if (f.sure) return { do: "open", ...f }; if (f.q.split(" ").length <= 5) return { do: "name", q: f.q, sure: false, ...(m[1] ? { where: true } : {}) }; }
  return null;
}
/** "the panel file", "the file preflow", "preflow dot pie": sure = he said that it is a file. all: "docker file" as he said it, that is a name too. */
function file(t) { const q = t.replace(/^(?:the |my )?file (?:called |named )?/, "").replace(/ file$/, "").replace(/^the /, ""); const all = t.replace(/^the /, ""); return { q, sure: q !== all || !!spoken(q).ext, ...(/ file$/.test(all) ? { all } : {}) }; }
/** Yes, to what Kural just asked. Narrow on purpose: nothing else counts. */
const yes = (t) => /^(?:(?:yes|yeah|yep|yup|sure|of course|absolutely|definitely|okay|ok|please|do it|do that|go ahead|go on|confirm|confirmed|please do|that's right|correct|kural)[\s,.!]*)+$/i.test(String(t).trim().replace(/’/g, "'")) && !/^\W*(?:please|kural)\W*$/i.test(t);
module.exports = { yes, parse, number, choice, alone, plain, agrees, refuses };
