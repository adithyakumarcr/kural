// The rules of his projects: his own ("only me", rules.json in Kural's folder: for one project or for every one) and the team's (files in the
// repositories, core.js). The page shows and changes them, a chat gets them (chat.js here).
//
// The files of a repository count only when he trusts its authors. What stands in them at that moment he has said yes to; what comes later
// with a pull, from another branch or from a command waits until he has seen it (known: sums of texts, for each folder). What he writes
// himself, here or in Code, and what an AI wrote after his yes on a card, he has seen.
const fs = require("fs"), path = require("path"), crypto = require("crypto"), files = require("../core/files"), R = require("./core"), own = require("./own"), { InRules } = require("./chat"), { within } = require("../claude/policy/paths"), { real } = require("../projects/paths");
const KNOWN = 2000, KEPT = 20, LONG = 6000 /* letters told with every chat: from here on the page says how long they are */;

module.exports = (ctx) => {
  const file = path.join(ctx.data, "rules.json"), db = { every: [], mine: {}, off: {}, known: {}, ...files.readJson(file) }, save = () => files.writeJson(file, db), gone = new Map(), seen = new Map(); let n = 0;
  const project = (id) => ctx.S.projects.find((p) => p.id === id), repos = (p) => (p?.repos || []).filter((r) => !r.missing), open = (r) => r.trust === "yes", no = (t) => ctx.no("rule", t);
  const lost = "That rule is not there any more.", mine = (id) => (id ? (db.mine[id] ||= []) : db.every);
  /** The rules in the files of a project, with what he decided about each: on, and state "" | new | changed. */
  function team(p) {
    const out = []; for (const r of repos(p)) if (open(r)) {
      const at = real(r.dir), l = R.find(r.dir, r.id); if (!db.known[at]) { db.known[at] = l.map((x) => x.sum); save(); } const had = new Set(db.known[at]), off = db.off[at] || [], was = (db.names ||= {})[at] || [];
      for (const x of l) out.push({ ...x, on: !off.includes(x.rel), state: had.has(x.sum) ? "" : was.includes(x.rel) ? "changed" : "new" }); const names = [...new Set([...was, ...l.filter((x) => had.has(x.sum)).map((x) => x.rel)])].slice(-R.MAX.files * 2); if (names.length !== was.length) { db.names[at] = names; save(); }
    }
    return out;
  }
  const his = (id) => [...db.every.map((r) => ({ ...r, who: "every", repo: "" })), ...(id ? (db.mine[id] || []).map((r) => ({ ...r, who: "me", repo: r.repo || "" })) : [])];
  /** Those that count now, his own first. (With one repository it needs no name.) */
  const now = (p) => { const one = repos(p).length < 2; return [...his(p?.id), ...team(p)].filter((r) => r.on !== false && !r.state).map((r) => (one ? { ...r, repo: "" } : r)); };
  const accept = (dir, sums) => { const at = real(dir); db.known[at] = [...new Set([...(db.known[at] || []), ...sums])].slice(-KNOWN); };
  /** "repo/.kural/rules/x.md", or a file on the disk -> {r: its repository, rel, abs} */
  function where(p, f) { if (path.isAbsolute(f)) { for (const r of repos(p)) if (within(f, [r.dir])) return { r, rel: path.relative(real(r.dir), real(f)).split(path.sep).join("/"), abs: f }; return null; } const i = f.indexOf("/"), r = repos(p).find((x) => x.id === f.slice(0, i)); return r ? { r, rel: f.slice(i + 1), abs: path.join(r.dir, ...f.slice(i + 1).split("/")) } : null; }
  /** He wrote it, or said yes to it on a card. */
  const unread = (p, f) => { const w = where(p, f); return !!w && team(p).some((x) => x.id === `${w.r.id}/${w.rel}` && x.state); };
  function wrote(p, f) { if (!R.isRule(f)) return; const w = where(p, f); if (!w || !open(w.r)) return; team(p); const x = R.find(w.r.dir, w.r.id).find((y) => y.rel === w.rel); if (x) { accept(w.r.dir, [x.sum]); save(); } look(p.id); }

  // ---------- the page hears of it
  /** Is something else there now? n: the page asks for the list again; wait: how many of a project he has not seen yet. */
  function look(id) {
    const p = project(id); if (!p || p.closed) return; let l; try { l = team(p); } catch (e) { return ctx.log(`rules: ${e.message}`); } const sign = JSON.stringify([his(id), l.map((x) => [x.id, x.sum, x.on, x.state])]), wait = l.filter((x) => x.on && x.state).length, S = ctx.S.rules;
    if (seen.get(id) === sign && (S.wait[id] || 0) === wait) return; seen.set(id, sign); const { [id]: _, ...rest } = S.wait; ctx.set("rules", { n: ++n, wait: wait ? { ...rest, [id]: wait } : rest });
  }
  const all = () => { for (const p of ctx.S.projects) look(p.id); }, soon = new Map(), later = (id) => { if (!id || soon.has(id)) return; soon.set(id, setTimeout(() => { soon.delete(id); look(id); }, 150).unref()); };
  ctx.on("repo:changed", (x) => later(x?.project)); ctx.on("bridge:saved", (x) => { const p = project(x?.project); if (p && x.path) try { wrote(p, x.path); } catch (e) { ctx.log(`rules: ${e.message}`); } });
  let trust = ""; ctx.on("state", (key) => { if (key !== "projects") return; const t = JSON.stringify(ctx.S.projects.map((p) => [p.id, !!p.closed, repos(p).map((r) => [r.dir, r.trust])])); if (t !== trust) { trust = t; return all(); } for (const p of ctx.S.projects) if (!p.closed) later(p.id); /* (a pull: git says so there) */ });

  // ---------- what he does with them
  const show = (r) => ({ id: r.id, who: r.who, repo: r.repo, name: r.name, t: r.t, when: r.when, globs: r.globs, about: r.about, on: r.on !== false, ...(r.who === "team" ? { file: r.id, from: r.from, sum: r.sum, ...(r.state ? { state: r.state } : {}) } : {}) });
  function find(id, pid) { const r = [...his(pid), ...(pid ? team(project(pid)) : [])].find((x) => x.id === id); if (!r) throw no(lost); return r; }
  const names = (pid, not) => [...his(pid), ...(pid ? team(project(pid)) : [])].filter((x) => x.id !== not).map((x) => x.name);
  /** Which repository a rule of the team goes to: the one he names, else the first he trusts. */
  function home(p, id) { const l = repos(p), r = id ? l.find((x) => x.id === id) : l.find(open); if (!r) throw no(id ? "That folder isn’t there now." : "Trust a folder of this project first: a rule for the team is a file in it."); if (!open(r)) throw no(`Trust ${r.name || r.id} first: a rule for the team is a file in it.`); return r; }
  function put(p, r, rel, raw) {
    const abs = path.join(r.dir, ...rel.split("/")); if (!within(path.dirname(abs), [r.dir])) throw no("That folder leads out of the repository.");
    fs.mkdirSync(path.dirname(abs), { recursive: true }); fs.writeFileSync(abs, raw); accept(r.dir, [R.sumOf(raw)]); save(); told(p, `${r.id}/${rel}`);
  }
  /** (as if he had saved it in Code: these lines are his own, not those of a chat that works at the moment) */
  const told = (p, f) => { ctx.fire("bridge:saved", { project: p.id, path: f }); ctx.fire("repo:changed", { project: p.id, repo: f.slice(0, f.indexOf("/")) }); };
  function add({ project: pid = "", t, who = pid ? "me" : "every", repo = "", not = "" /* moved: its own name is free */, ...o }) {
    const r = R.neat({ ...o, t }), p = project(pid); if (!r.t) throw no("Write what should hold, in one sentence."); if (who !== "every" && !p) throw no("That project is not there."); const name = R.nameOf(r.t, names(pid, not));
    const equal = (x) => x.id !== not && x.t === r.t && x.when === r.when && x.about === r.about && x.globs.join() === r.globs.join();      // the same rule again is no second one
    if (who === "team") { const h = home(p, repo), has = team(p).find((x) => x.repo === h.id && equal(x)); if (has) { if (has.state) accept(h.dir, [has.sum]); const at = real(h.dir); db.off[at] = (db.off[at] || []).filter((x) => x !== has.rel); save(); all(); return { id: has.id, had: true }; } let rel = `.kural/rules/${name}.md`; for (let i = 2; fs.existsSync(path.join(h.dir, rel)); i++) rel = `.kural/rules/${name}-${i}.md`; put(p, h, rel, R.print(r)); all(); return { id: `${h.id}/${rel}` }; }
    const l = who === "every" ? db.every : mine(pid), same = l.find((x) => (x.repo || "") === repo && equal(x)); if (same) { same.on = true; save(); all(); return { id: same.id, had: true }; }
    const id = `r-${crypto.randomBytes(5).toString("hex")}`; l[who === "every" ? "unshift" : "push"]({ id, name, ...r, on: true, ...(who === "me" && repo ? { repo } : {}) }); save(); all(); return { id };
  }
  function remove(id, pid) {
    const r = find(id, pid); if (r.who === "team") { const p = project(pid), w = where(p, id), raw = fs.readFileSync(w.abs, "utf8"); fs.unlinkSync(w.abs); gone.set(id, () => { if (fs.existsSync(w.abs)) throw no("There is a file of that name again."); put(p, w.r, w.rel, raw); }); told(p, id); }
    else { const l = r.who === "every" ? db.every : mine(pid), i = l.findIndex((x) => x.id === id), [x] = l.splice(i, 1); save(); gone.set(id, () => { l.splice(Math.min(i, l.length), 0, x); save(); }); } while (gone.size > KEPT) gone.delete(gone.keys().next().value);
  }
  function set({ id, project: pid = "", set: s }) {
    const r = find(id, pid), p = project(pid), to = s.who || r.who, repo = s.repo ?? r.repo; if (s.on !== undefined && Object.keys(s).length === 1) { if (r.who === "team") { const at = real(where(p, id).r.dir), l = (db.off[at] || []).filter((x) => x !== r.rel); db.off[at] = s.on ? l : [...l, r.rel]; } else (r.who === "every" ? db.every : mine(pid)).find((x) => x.id === id).on = !!s.on; save(); all(); return { id }; }
    const next = R.neat({ t: r.t, when: r.when, globs: r.globs, about: r.about, ...s }); if (!next.t) throw no("A rule needs a text. To get rid of it, remove it.");
    if (to !== r.who || (to === "team" && repo !== r.repo)) { const back = gone.get(id), made = add({ ...next, project: to === "every" ? "" : pid, who: to, repo, not: id }); remove(id, pid); back ? gone.set(id, back) : gone.delete(id); all(); return made; }
    if (r.who === "team") { const w = where(p, id), raw = fs.readFileSync(w.abs, "utf8"); if (s.sum && s.sum !== R.sumOf(raw)) throw no("Its file changed meanwhile. Look at it again."); put(p, w.r, w.rel, R.print(next, raw)); }
    else { Object.assign((r.who === "every" ? db.every : mine(pid)).find((x) => x.id === id), next, r.who === "me" ? { repo } : {}); save(); } all(); return { id };
  }

  const area = {
    now, all: (p) => [...his(p?.id), ...team(p)], find: (id, pid) => find(id, pid), wrote, unread, own, later, LONG,
    chat: (c) => new InRules(c, area, ctx),
    handlers: {
      "rules.list": ({ project: pid = "" }) => {
        const p = project(pid), l = [...his(pid), ...team(p)], closed = repos(p).filter((r) => !open(r)).map((r) => ({ repo: r.id, n: R.find(r.dir, r.id).length })).filter((x) => x.n), told = R.always(now(p)); later(pid);      // (another program may have put one there: nothing says so)
        return { list: l.map(show), closed, files: repos(p).filter(open).flatMap((r) => own.has(r.dir).map((f) => ({ repo: r.id, f }))), long: told.length > LONG ? told.length : 0, cut: told.length >= R.MAX.all };
      },
      "rules.add": (a) => add(a), "rules.set": (a) => set(a), "rules.remove": ({ id, project: pid = "" }) => { remove(id, pid); all(); return {}; },
      "rules.back": ({ id }) => { const f = gone.get(id); if (!f) throw no(lost); f(); gone.delete(id); all(); return {}; },
      // he has read them: list of {id, sum}, so that what changed again since then is shown again
      "rules.seen": ({ project: pid, list, use }) => { const p = project(pid), l = team(p); for (const { id, sum } of list) { const r = l.find((x) => x.id === id && x.sum === sum); if (!r) continue; const at = where(p, id).r.dir; accept(at, [sum]); if (!use) db.off[real(at)] = [...new Set([...(db.off[real(at)] || []), r.rel])]; } save(); all(); return {}; },
      // Kural Rules stand in his order, and so the AI is told them
      "rules.order": ({ id, to }) => { const i = db.every.findIndex((x) => x.id === id); if (i < 0) throw no(lost); const [x] = db.every.splice(i, 1); db.every.splice(Math.max(0, Math.min(to, db.every.length)), 0, x); save(); all(); return {}; },
      // the card under an answer: a rule to keep (who: every | me, his choice), to change or to remove
      "rules.answer": ({ chat, item, yes, who }) => {
        const c = ctx.chats.get(chat), i = c?.items.find((x) => x.id === item && x.k === "rule"); if (!i || i.done) throw no("That question is over."); const pid = c.project || "", to = !pid ? "every" : who || i.to || "me"; let made = {};
        if (yes && i.act) { const r = find(i.rule, pid); if (r.t !== i.was) throw no("That rule changed meanwhile. Look at it again."); made = { id: r.id }; if (i.act === "remove") { remove(r.id, pid); all(); } else made = set({ id: r.id, project: pid, set: { t: i.t, ...(r.sum ? { sum: r.sum } : {}) } }); }
        else if (yes) { const own = to === "every" && pid && mine(pid).find((x) => x.t === R.neat(i).t && !x.repo && x.when === "always"); made = own ? set({ id: own.id, project: pid, set: { who: "every", on: true } }) : add({ project: to === "every" ? "" : pid, t: i.t, who: to }); }      // one of this project that is to hold everywhere moves
        ctx.chats.ev(chat, { k: "set", id: item, set: { done: yes ? "yes" : "no", ...(yes && !i.act ? { to } : {}) } }); return made;
      },
    },
    start: all, stop: () => { for (const t of soon.values()) clearTimeout(t); },
  };
  return area;
};
