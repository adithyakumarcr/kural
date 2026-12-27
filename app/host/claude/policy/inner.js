// Tools with a shell of their own inside: sqlite3's .shell, psql's \!, vim's :!, tar's --to-command … What their words, their files and their input
// give to that shell comes back as shell text, for the same reader (shell.js) that judges a command. A plain query or a plain script gives "".
const path = require("path"), q = (t) => `'${t.replace(/'/g, "'\\''")}'`, all = (re, t) => [...t.matchAll(re)].map((m) => m.slice(1).find((x) => x !== undefined) || ""), bare = (t) => t.trim().replace(/^(["'])([^]*)\1$/, "$2"), sq = (t) => t.replace(/''/g, "'");
/** A call in the language of a tool: system("…"), os.execute '…', io.popen("…"), (shell-command "…"). */
const CALL = /\b(?:system(?:list)?|execute|popen|jobstart|termopen|job_start|term_start|shell-command(?:-to-string)?|run|call|Popen|check_\w+)\s{0,9}\(?\s{0,9}(?:"((?:\\.|[^"\\\n]){1,4000})"|'((?:\\.|[^'\\\n]){1,4000})')/g, calls = (t) => all(CALL, t).map((c) => c.replace(/\\(["'\\])/g, "$1")), lines = (l) => l.filter(Boolean).map((t) => (t.startsWith("\0") ? t.slice(1) : /\b(?:cd|pushd|popd|exit)\b/.test(t) ? `(${t}\n)` : t)).join("\n");        // each runs in a shell of its own: a cd in one says nothing about the next (\0: the tool itself goes there)
/** sqlite3 takes a dot command by its first letters, and "|program" where a file's name may stand. */
function sqlite(t) {
  const out = []; for (const m of t.matchAll(/^[ \t]*\.([a-z]+)[ \t]*(.*)$/gm)) {
    const [, n, r] = m, is = (w, least = 2) => n.length >= least && w.startsWith(n), pipe = () => /(?:^|\s)(?:"\s*\|([^"]*)"|'\s*\|([^']*)'|\|(.*))/.exec(r)?.slice(1).find((x) => x !== undefined), c = pipe();
    if (is("shell") || is("system")) out.push(r); else if (n === "cd") out.push(`\0cd ${r}`); else if (is("read")) out.push(c !== undefined ? `${c} | sqlite3` : `sqlite3 < ${q(bare(r))}`); else if (c !== undefined && (is("import") || is("once") || is("output", 1))) out.push(c); else if (is("load", 1)) out.push(...library(/^(?:"([^"]*)"|'([^']*)'|(\S*))/.exec(r).slice(1).find((x) => x !== undefined)));
  }
  return lines([...out, ...all(/\bedit\s{0,9}\([^;]{0,2000}?,\s{0,9}(?:'((?:[^']|''){1,4000})'|"([^"]{1,4000})")\s{0,9}\)/gi, t).map(sq), ...all(/\bload_extension\s{0,9}\(\s{0,9}'([^'\n]{1,400})'/gi, t).flatMap(library)]);
}
/** A library runs like a program of that name does. (A bare name is one of the system's.) */
const library = (f) => (!/[\\/]/.test(f || "") ? [] : /\.(so|dylib|dll)$/i.test(f) ? [q(f)] : [q(f), ...["so", "dylib", "dll"].map((e) => q(`${f}.${e}`))]);
const psql = (t, dir) => lines([...[...t.matchAll(/^[ \t]*\\(cd|i|include|ir|include_relative)[ \t]+(.+)$|(?<!\\)\\!(.+)$|\\(?:o|out|gx?|w|write)[ \t]*(?:\([^)\n]{0,400}\)[ \t]*)?\|(.+)$|\bprogram\s{1,9}'((?:[^']|''){1,4000})'/gim)].map((m) => (m[1] === "cd" ? `\0cd ${m[2]}` : m[1] ? `psql < ${q(/r/.test(m[1]) && dir ? path.resolve(dir, bare(m[2])) : bare(m[2]))}` : m[3] ?? m[4] ?? sq(m[5]))), ...all(/^[ \t]*\\\w+[^\n`]{0,400}`([^`\n]*)`/gm, t)]);
const mysql = (t) => lines([...t.matchAll(/(?:^|;)[ \t]*(?:source[ \t]+|\\\.[ \t]*)([^;\n]+)|(?:(?:^|;)[ \t]*(?:system|pager)[ \t]+|(?<!\\)\\[!P][ \t]*)(.+)$/gim)].map((m) => (m[1] ? `mysql < ${q(bare(m[1]))}` : m[2])));
/** exec "!cmd": the quote behind it is vim's. */
const whole = (t) => ['"', "'"].reduce((x, c) => (x.trimEnd().endsWith(c) && x.split(c).length % 2 === 0 ? x.trimEnd().slice(0, -1) : x), t);
const vim = (t) => lines([...all(/(?:^|[|:])(?:(?:r|read|w|write|sil|silent|exe\w*|noa|noautocmd|vert|vertical|bel|bot|tab|new|enew)\b!?|au\w*!?[ \t]+\S+[ \t]+\S+[ \t]|[ \t"'%\d.,$<>+-])*!+[ \t]*(.+)$/gm, t).map(whole), ...all(/(?:^|[|:])[ \t]*ter(?:m|mi|min|mina|minal)?!?[ \t]+(.+)$/gm, t), ...all(/(?:^|[|:])[ \t]*so(?:u|ur|urc|urce)?!?[ \t]+([^|\n]+)/gm, t).map((f) => `vim -S ${q(bare(f))}`), ...calls(t)]);
const ed = (t) => lines(all(/^[ \t\d,.$%;]*(?:[rwe][ \t]*)?!(.+)$/gm, t)), gdb = (t) => lines([...all(/^[ \t]*(?:shell|platform[ \t]+shell|!)[ \t]*(.+)$/gm, t), ...all(/^[ \t]*(?:pipe|\|)[^|\n]*\|(.+)$/gm, t), ...all(/^[ \t]*(?:command[ \t]+)?source[ \t]+(?:-\w[ \t]+)*(.+)$/gm, t).map((f) => `gdb -x ${q(bare(f))}`), ...calls(t)]);
const awk = (t) => lines([...calls(t), ...all(/\|&?\s{0,9}"((?:\\.|[^"\\\n]){1,4000})"|"((?:\\.|[^"\\\n]){1,4000})"\s{0,9}\|&?\s{0,9}getline/g, t)]);
const SSH = /^(?:-\w*o)?\s*(?:Proxy|Local|KnownHosts)Command[\s=]+(.+)/i;
// sh: a text -> what its shell gets. file: the option in front of a file with such a text. fed: what comes in through the pipe is such a text too.
// opt: the option whose value is a command itself, [1] when it stands in the same word.
const TOOLS = [
  [/^(sqlite3?|sqlcipher|duckdb)$/, { sh: sqlite, file: /^--?(init|f|file)$/, fed: (a) => a.filter((t, i) => !/^-/.test(t) && !/^--?(init|cmd|separator|newline|nullvalue|mmap|maxsize|vfs|escape|heap)$/.test(a[i - 1])).length < 2 || a.some((t) => /^\s*\.rea?d?\s.*\/dev\/(stdin|fd\/0)/m.test(t)) }],
  [/^(psql|pgcli)$/, { sh: psql, file: /^(-\w*f|--file)$/, opt: /^(?:(?:-\w*o|--output=)\s*)?\|(.+)/, fed: () => true }], [/^(mysql|mariadb|mycli)$/, { sh: mysql, opt: /^--pager=(.+)/, fed: () => true }],
  [/^(vi|vim|nvim|gvim|view|ex|rvim|vimdiff|nvim-qt)$/, { sh: (t) => vim(t.replace(/^\+/, "")), file: /^-(?:[SsulW]|\w*u)$/, fed: () => true }], [/^(less|more|most)$/, { sh: (t) => lines(all(/^\+\+?!(.+)/g, t)) }], [/^(ed|red)$/, { sh: ed, fed: () => true }],
  [/^(gdb|lldb)$/, { sh: gdb, file: /^(-x|--?command|-s|-S|--source|-ix)$/ }], [/^[gmn]?awk$/, { sh: awk, file: /^(-f|--file)$/ }], [/^(lua|luajit|gnuplot|octave)$/, { sh: (t) => lines(calls(t)) }], [/^emacs(client)?$/, { sh: (t) => lines(calls(t)), file: /^(-l|--load|--script)$/ }],
  [/^g?sed$/, { sh: (t) => lines(all(/(?:^|[;{])[ \t]{0,40}(?:\d+|\$|\/[^/\n]{0,200}\/)?(?:,(?:\d+|\$|\/[^/\n]{0,200}\/))?[ \t]{0,40}e[ \t]+(.+)$/gm, t)), file: /^(-f|--file)$/ }],
  [/^(bsd|g)?tar$/, { opt: /^(?:-?[a-z]*[IF](?:f?$|(?<=^-.*)(.+))|--(?:to-c|use-c|rsh-c|info-s|new-v|checkpoint-a)[\w-]*(?:$|=(?:exec=)?(.+)))/ }], [/^zip$/, { opt: /^(?:-TT|--unzip-command)(?:$|=(.+))/ }], [/^rsync$/, { opt: /^(?:-\w*e|--rsh)(?:$|=(.+))/ }], [/^g?split$/, { opt: /^--fil\w*(?:$|=(.+))/ }], [/^g?sort$/, { opt: /^--comp[\w-]*(?:$|=(.+))/ }], [/^man$/, { opt: /^(?:-[PH]|--pager|--html)(?:$|=?(.+))/ }],
  [/^(auto)?ssh$/, { opt: SSH }], [/^(scp|sftp)$/, { opt: new RegExp(`${SSH.source}|^-S(?:$|(.+))`, "i") }],
], tool = (p) => TOOLS.find(([re]) => re.test(p))?.[1];
/** Programs that make a text unreadable. What sed, zcat or a script of his gives to a database is only not known, like a file that isn't there. */
const DECODES = /\b(base64|base32|basenc|uudecode|xxd|openssl|gpg|rev)\b/;
module.exports = { tool, DECODES };
