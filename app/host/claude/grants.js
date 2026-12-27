// His yes on the card of one command, for the guard (guard.js): which calls of ssh, git and the others belong to it. He saw its text, so the
// calls that stand in it may run, each once (more often from a loop or a script), and what these start themselves: rsync its ssh, git pull its
// merge. And only to the machines his card named, unless it said "maybe another one": a script may have changed since he read the card.
const path = require("path"), fs = require("fs"), { starts, base } = require("./policy/shell"), { hosts, known, GUARDED } = require("./policy/far"), { expand } = require("./policy/paths"), { repo } = require("./policy/main");
const MANY = /\b(?:for|while|until|select|function|xargs|parallel|watch|repeat|find|fd|entr|seq|trap)\b|\(\s*\)/, THEIRS = /^(rsync|scp|sftp|sshpass|autossh|mosh|sshfs|ansible.*|git|docker|podman|nerdctl|docker-compose|podman-compose)$/, COPY = /^(rsync|scp|sftp)$/, SSH = /^(ssh|scp|sftp|rsync|ssh-copy-id)$/, real = (d) => { try { return fs.realpathSync(d); } catch { return d; } };
// What git starts of itself. Never a push: a hook that pushes has a card of its own.
const GITS = { pull: /^(fetch|merge|rebase|reset|checkout|update-ref|commit)$/, push: /^(send-pack|http-push)$/, "filter-branch": /^(update-ref|reset|checkout|read-tree)$/ }, OTHER = /^(merge|commit|reset|checkout|update-ref|rebase|am|cherry-pick)$/;
/** The words with a hole where the shell puts something: "\0ssh\0" + hole + "\0reboot". Compared from left to right, so it takes no time. */
const parts = (w) => { let s = ""; for (const x of w) { const t = expand(x.t); if (!x.raw) s += `\0${t.replace(/\u0001/g, "")}`; else if (/^(\$\w+|\$\{[^}]*\}|[$`])$/.test(t)) s += "\u0001"; else s += `\0${t.replace(/\$\{[^}]{0,200}\}|\$\w+|[$`*?~]|\[[^\]]{0,60}\]|\{[^{}]{0,2000}\}/g, "\u0001")}`; } return s.split("\u0001"); };
function fits(l, args) { const s = args.map((t) => `\0${t}`).join(""); let i = 0; for (let k = 0; k < l.length; k++) { if (k === l.length - 1) return k ? s.length - l[k].length >= i && s.endsWith(l[k]) : s.endsWith(l[0]) && /^(\0-[^\0]*(\0[^\0-][^\0]*)?)*$/.test(s.slice(0, s.length - l[0].length)); const j = k ? s.indexOf(l[k], i) : s.startsWith(l[0]) ? 0 : -1; if (j < 0) return false; i = j + l[k].length; } return false; }        // (an alias of his may put options in front)
const sub = (args) => { let i = 0; while (/^-/.test(args[i] || "")) i += /^(-C|-c|--git-dir|--work-tree|--namespace|--config-env)$/.test(args[i]) ? 2 : 1; return args[i] || ""; };

/** far, main: what the card said. to: the machines on it. seen: the guard had stopped something inside it before. */
function grant({ command = "", cwd = "/", far = false, main = false, to = null, seen = false }) {
  const calls = [], times = new Map(), it = starts(command, cwd, { files: true }), many = MANY.test(command); let loose = !!seen;
  for (const y of it) {
    if (y.code !== undefined || y.opaque || y.hidden || y.bad) { loose = true; continue; } if (!y.w.length) continue; const p = base(y.w[0].t); if (!GUARDED.includes(p)) continue;
    const l = known(it, y).map((w) => parts(w.slice(1))), key = JSON.stringify([p, l]), old = times.get(key); if (old) { old.left++; continue; } const c = { p, l, at: y.at, left: many || y.file || y.fed ? Infinity : 1, fed: y.fed }; times.set(key, c); calls.push(c);
  }
  // (the reader may come to the same word on two ways)
  for (const c of calls) c.left = Math.min(c.left, c.left === Infinity ? Infinity : Math.max(1, command.split(c.p).length - 1));
  const also = [];
  /** May this call run? w: its words. */
  function use({ prog, args, cwd: at }, kind, w) {
    if (!(kind === "far" ? far : main)) return false; const git = prog === "git", s = git ? sub(args) : "", where = git && repo(at)?.common, h = git ? null : hosts(prog, w), on = git || !to || to.open || (!h.open && h.l.every((x) => to.l.includes(x))), theirs = () => { if (git) also.push({ git: GITS[s] || (s === "commit" ? /^$/ : OTHER), where }); else if (THEIRS.test(prog)) also.push({ to: h, only: COPY.test(prog) }); return true; };
    const c = calls.find((c) => c.left > 0 && c.p === prog && (!git || c.at === null || c.left === Infinity || real(c.at) === real(at)) && c.l.some((l) => fits(c.fed ? [...l, ""] : l, args))); if (c && on) { c.left--; return theirs(); }
    if (also.some((a) => (git ? a.git?.test(s) && a.where === where : a.to && SSH.test(prog) && (!a.only || /\0(rsync\0--server|scp\0-|sftp|\S*sftp-server)/.test(args.map((t) => `\0${t}`).join(""))) && (a.to.open || (!h.open && h.l.every((x) => a.to.l.includes(x))))))) return true;
    return loose && on && theirs();
  }
  return { use };
}
module.exports = { grant };
