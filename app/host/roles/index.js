// Roles: who answers in a chat, or what an agent is. A role is a name, a sign with a colour, what it does, and instructions; it may have a
// model of its own. It only says how to work: what may run is decided by claude/policy alone.
//   S.roles          all there are, for the pages: from "kural" (ready.js; changed, hidden), "mine", "project" (a file; ask: he has not read it yet)
//   list({project})  the ones that may be used there            get(idOrName, {project})  one of them, or one made up from these words
//   of(chat)         the role that speaks in a chat now         take(chat, id)            what chat.set keeps of the one he chose
//   text(role, agent), over(name)   what an AI hears            wear(role)               the fields of a chat that has it from the start: an agent's
//   fromMoods(list)  the moods of Kural 1.3
const { aiOf } = require("../ai/table");
const path = require("path"), crypto = require("crypto"), files = require("../core/files"), { READY } = require("./ready"), N = require("./neat"), speak = require("./speak"), F = require("./files"), { write } = require("./write");

module.exports = (ctx) => {
  const { S } = ctx, file = path.join(ctx.data, "roles.json"), kept = { mine: [], ready: {}, hidden: [], seen: {}, old: [], ...files.readJson(file) }, gone = new Map(); let found = [], trusted = "", off = false;
  const save = () => files.writeJson(file, kept), face = (r) => r && { id: r.id, name: r.name, sign: r.sign, color: r.color };
  // what an older Kural kept of his (mode, effort) goes, once
  if (kept.mine.concat(Object.values(kept.ready)).some((r) => "mode" in r || "effort" in r)) { kept.mine = kept.mine.map(N.unmoded); for (const id in kept.ready) kept.ready[id] = N.unmoded(kept.ready[id]); save(); }
  const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== null));
  const ready = () => READY.map((r) => ({ ...some({ ...r, ...kept.ready[r.id] }), id: r.id, from: "kural", ...(kept.ready[r.id] ? { changed: true } : {}), ...(kept.hidden.includes(r.id) ? { hidden: true } : {}) }));
  const all = () => [...ready(), ...kept.mine.map((r) => ({ ...r, from: "mine" })), ...found.map((r) => (kept.seen[r.abs] === r.sum ? r : { ...r, ask: true }))], byId = (id) => all().find((r) => r.id === id);
  const draw = () => ctx.set("roles", all().map(({ abs, ...r }) => r)), copy = ({ abs, sum, changed, hidden, ...r }, o) => ({ ...r, was: o?.was, ...(o?.set ? { set: o.set } : {}) });
  /** The chats that have this role: its sign and name, and its text, which stays with them when the role goes. */
  function tell(id) { const r = byId(id); if (r && !r.ask) for (const { id: chat } of ctx.chats.all().filter((c) => c.role?.id === id)) ctx.chats.set(chat, { role: face(r), acts: copy(r, ctx.chats.get(chat).acts) }); draw(); }
  /** What stands in the files of the projects now. */
  function look() { const l = F.find(S.projects), was = JSON.stringify(found); found = l; if (JSON.stringify(l) !== was) draw(); }
  const need = (id) => byId(id) || (() => { throw ctx.no("gone", "This role is not there any more."); })();
  const list = ({ project } = {}) => all().filter((r) => !r.hidden && !r.ask && (r.from !== "project" || r.project === project));
  /** The one with this id or name: his own first, then a ready made one, then one of the project. Other words make one up. null: no words. */
  function get(ref, { project } = {}) {
    const t = String(ref || "").trim(), l = list({ project }), rank = { mine: 0, kural: 1, project: 2 }, bare = t.replace(/^(?:an?|the)\s+/i, ""); if (!t) return null;
    return l.find((r) => r.id === t) || l.filter((r) => N.same(r.name, t) || N.same(r.name, bare)).sort((a, b) => rank[a.from] - rank[b.from])[0] || N.madeUp(t);
  }
  /** As it stands in the list now, so a change of its text counts everywhere; one that was deleted, or that a project changed since he read it, stays as he chose it. */
  function of(c) { const kept = (c?.acts && (c.acts.from === "project" ? c.acts : N.unmoded(c.acts))) || null, live = c?.role?.id && byId(c.role.id); return (live && !live.ask ? live : kept) || null; }
  /** Is the model of a role still there? Its own AI's list says it; without that list (Kural has not heard from the AI yet) it counts as there. */
  const known = (m) => { const l = ((aiOf(m) === "codex" ? S.ais?.codex : S.claude)?.models || []).filter((x) => x?.id); return !l.length || l.some((x) => x.id === m); };
  /** id "": none. Its model comes with it, and the one from before comes back when it goes, unless he chose another one since. */
  function take(c, id) {
    const old = (c.acts?.set && c.model === c.acts.set ? c.acts.was : c.model) || ""; if (!id) return c.role ? { role: null, acts: null, ...(old !== (c.model || "") ? { model: old } : {}) } : {};
    const r = need(id); if (r.ask) throw ctx.no("ask", `“${r.name}” comes from a file of the project. Read it first.`); if (r.from === "project" && r.project !== c.project) throw ctx.no("gone", "This role belongs to another project."); const own = r.model && known(r.model) ? r.model : "", model = own || old;
    return { role: face(r), acts: copy(r, { was: old, set: own }), ...(model !== (c.model || "") ? { model } : {}) };
  }
  const names = (but) => [...ready(), ...kept.mine].filter((r) => r.id !== but).map((r) => r.name);
  const tidy = (r) => { const n = N.neat(r); if (!n.name) throw ctx.no("name", "Give it a name."); if (!n.instructions) throw ctx.no("text", "Say how it should work."); return n; };
  const add = (r) => { const x = { id: `m-${crypto.randomUUID().slice(0, 8)}`, ...r, name: N.free(r.name, names()) }; kept.mine.push(x); return x.id; };

  const handlers = {
    "role.look": () => { look(); return {}; },
    /** Without an id a new one. A ready made one stays itself and can go back; a project's is a file: he copies it. */
    "role.save": ({ id, role }) => {
      const n = tidy(role), taken = () => ctx.no("name", `There is already a role called “${n.name}”.`); if (!id && names().some((x) => N.same(x, n.name))) throw taken(); if (!id) { const made = add(n); save(); draw(); return { id: made }; } const r = need(id); if (r.from === "project") throw ctx.no("wrong", "This role is a file of the project. Make a copy to change it.");
      if (names(id).some((x) => N.same(x, n.name))) throw taken();
      if (r.from === "kural") { const { id: _, ...own } = READY.find((x) => x.id === id), was = N.neat(own); if (JSON.stringify(was) === JSON.stringify(n)) delete kept.ready[id]; else kept.ready[id] = { ...n, model: n.model || null }; }
      else kept.mine = kept.mine.map((x) => (x.id === id ? { id, ...n } : x)); save(); tell(id); return { id };
    },
    "role.delete": ({ id }) => { const i = kept.mine.findIndex((r) => r.id === id); if (i < 0) throw ctx.no("gone", "This role is not there any more."); gone.set(id, [kept.mine[i], i]); kept.mine.splice(i, 1); save(); draw(); return {}; },
    "role.putBack": ({ id }) => { const g = gone.get(id); if (!g) throw ctx.no("gone", "This role can’t come back any more."); gone.delete(id); kept.mine.splice(g[1], 0, { ...g[0], name: N.free(g[0].name, names()) }); save(); draw(); return {}; },
    "role.hide": ({ id, on }) => { if (!READY.some((r) => r.id === id)) throw ctx.no("wrong", "Only a role that came with Kural can be hidden."); kept.hidden = [...kept.hidden.filter((x) => x !== id), ...(on ? [id] : [])]; save(); draw(); return {}; },
    "role.reset": ({ id }) => { delete kept.ready[id]; save(); tell(id); return {}; },
    /** He read a project's role and says yes. sum: of the very text he saw. */
    "role.accept": ({ id, sum }) => { look(); const r = found.find((x) => x.id === id); if (!r) throw ctx.no("gone", "This file is not there any more."); if (r.sum !== sum) throw ctx.no("ask", "The file changed just now. Read it again."); kept.seen[r.abs] = sum; save(); tell(id); return {}; },
    /** One that was made up for an agent stays. */
    "role.keep": ({ chat }) => { const c = ctx.chats.need(chat), own = c.agent?.role, r = of(c) || (own?.instructions ? { id: "", color: 1, ...own, sign: own.sign || N.signFor(own.name) } : null); if (!r) throw ctx.no("gone", "There is no role here."); const is = byId(r.id) || kept.mine.find((x) => N.same(x.name, r.name) && x.instructions === r.instructions); if (is) return { id: is.id }; const id = add(tidy(r)); save(); ctx.chats.set(chat, { role: { ...face(r), id }, acts: { ...copy(r, c.acts), id } }); draw(); return { id }; },
    /** One of his as a file of the project, for everybody who works on it. He wrote it, so he needn't read it first. */
    "role.share": ({ id, project, repo }) => {
      const r = need(id), p = S.projects.find((x) => x.id === project && !x.closed), at = p?.repos?.find((x) => x.id === repo); if (!at || at.missing) throw ctx.no("gone", "This folder is not there any more."); if (r.from === "project") throw ctx.no("wrong", "This role is a file of a project already."); if (at.trust !== "yes" || at.access !== "edit") throw ctx.no("wrong", `Kural may not change files in ${at.name || at.id}.`);
      let f; try { f = F.put(at, r); } catch (e) { const t = ctx.disk?.failed?.(e); ctx.log(`role: ${e.stack}`); throw ctx.no("disk", t || (e.message === "outside" ? "Its folder .kural is a link that leads out of the repository." : `Kural can’t write there: ${e.code || e.message}`)); } kept.seen[f.abs] = f.sum; save(); look(); draw(); ctx.fire("bridge:saved", { project, path: f.file }); ctx.fire("repo:changed", { project, repo }); return { file: f.file };      // (as if he had saved it in Code: it is not of a chat that works at the moment)
    },
    "role.write": async ({ words }) => {
      const t = words.trim(), A = ctx.areas.claude?.account, opt = ctx.options.claude || {}, hand = N.madeUp(t); if (!hand) throw ctx.no("text", "Say in a few words what it should do."); const own = { ...hand, instructions: t.length > 60 ? t : hand.instructions };
      if (!A?.bin?.() || A.blocked?.()) return { role: own, t: "Claude can’t write it now, so your own words stand here." };
      const r = await write({ words: t, bin: A.bin(), env: opt.env, args: opt.args, tmp: path.join(ctx.data, "tmp"), usage: A.usage }).catch(() => null); if (off) return {}; if (!r) return { role: own, t: "Kural couldn’t write it just now, so your own words stand here." };
      const used = all().filter((x) => !x.hidden).map((x) => x.color); r.color = Array.from({ length: N.COLORS }, (_, i) => i + 1).sort((a, b) => used.filter((x) => x === a).length - used.filter((x) => x === b).length)[0]; r.name = N.free(r.name, names()); return { role: r };
    },
  };
  /** The moods he wrote in Kural 1.3 ([{id, name, hint, instructions}]) as roles of his. The ones that came with 1.3 are here already. Each comes once: one he
   *  changed or deleted here since doesn't come again. The name of one that is here already stays with that one. -> {done, renamed: [[was, is]], left: [names]} */
  function fromMoods(l) {
    const left = [], renamed = []; let done = 0; for (const m of Array.isArray(l) ? l : []) {
      const n = N.neat({ name: m?.name, does: m?.hint, instructions: m?.instructions, sign: N.signFor(`${m?.name} ${m?.hint}`), color: 1 + (kept.mine.length % N.COLORS) }); if (!n.name || !n.instructions) { if (n.name) left.push(n.name); continue; }
      const key = crypto.createHash("sha256").update(`${n.name}\n${n.instructions}`).digest("hex").slice(0, 16); if (kept.old.includes(key)) continue; kept.old.push(key); if (kept.mine.some((r) => N.same(r.name, n.name) && r.instructions === n.instructions)) continue;
      done++; const is = byId(add(n)).name; if (is !== n.name) renamed.push([n.name, is]);
    }
    save(); if (done) draw(); return { done, renamed, left };
  }
  // a folder he trusts now, or doesn't any more
  ctx.on("state", (k) => { if (k !== "projects" || off) return; const key = JSON.stringify(S.projects.map((p) => [p.id, p.closed, (p.repos || []).map((r) => [r.dir, r.trust, r.missing])])); if (key !== trusted) { trusted = key; look(); } });
  return { handlers, start: () => { found = F.find(S.projects); draw(); }, stop: () => { off = true; }, list, get, of, take, fromMoods, face, wear: (r) => ({ role: face(r), acts: copy(r) }), keyOf: speak.keyOf, text: speak.text, over: speak.over };
};
