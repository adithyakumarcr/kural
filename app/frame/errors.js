// What went wrong in Kural's page and in the frame itself, for Kural's log (host.log, the one he can open). An error can carry what he wrote or a key
// ("..." is not valid JSON): of it only its kind, plain words and the places in the code are kept. A page that fails with every picture must not fill
// the disk: a few lines a minute, and how many were left out.
const fs = require("fs"), path = require("path");
const KNOWN = /^(?:Uncaught )?(?:\(in promise\) )?(?:(?:[A-Z]\w*)?(?:Error|Exception)\b|Refused to |Failed to load )/;
const plain = (t) => t.replace(/"[^]*"/g, "“…”").replace(/"[^]*$/, "“…”").replace(/`[^]*`/g, "“…”").replace(/“(?!…”)[^]*”/g, "“…”").replace(/'(?![\w$.]{1,40}')[^]*'/g, "“…”").replace(/(\w+:\/\/)[^\s/@]*@/g, "$1").replace(/\?\S*/g, "").replace(/\S+@\S+/g, "…").replace(/\b(?:sk-|gh[pousr]_|github_pat_|xox[a-z]-|glpat-|AKIA)\S+/g, "…").replace(/(?=\S*\d)[\w+/=-]{20,}/g, "…");
/** An error's words without anything of his. where: file and line, when there is no stack. */
function clean(text, where = "") {
  const t = String(text ?? ""), i = t.search(/\n\s+at /), l = i < 0 ? [] : t.slice(i + 1).split("\n"), at = l.filter((x) => /^\s+at /.test(x)).slice(0, 6).map((x) => x.trim().replace(/\?[^\s:)]*/g, "")), first = KNOWN.test(t) ? plain(i < 0 ? t : t.slice(0, i)).split("\n")[0].slice(0, 300) : "something (its words are left out)";
  return [first, ...(at.length ? at : where ? [`at ${where}`] : [])].join("\n    ");
}
// Something on the page changed its size while sizes were read: the browser tells the rest one picture later. Nothing is lost, it is no error
const CALM = /^ResizeObserver loop /;
module.exports = function errors({ data, log, perMinute = 10, now = Date.now }) {
  let from = -Infinity, n = 0, more = 0; const file = path.join(data, "host.log");
  const put = (t) => { log(t); fs.appendFile(file, `${new Date().toISOString()} ${t}\n`, { mode: 0o600 }, () => {}); };      // (a full disk must not stop the frame)
  return (who, text, where) => { if (CALM.test(text)) return; const t = now(); if (t - from >= 60000 || t < from) { if (more) put(`${more} more errors were left out`); from = t; n = more = 0; } if (++n > perMinute) return void more++; put(`${who}: ${clean(text, where)}`); };
};
module.exports.clean = clean;
