// A chat is a list of events. The host writes them to disk and sends them; the host and the page apply them with the SAME
// function, so a page that was closed, reloaded or late shows exactly what the host has. ONLY THE LEAD CHANGES THIS FILE.
//
// Events:  {k: "add", item}                 a new item at the end
//          {k: "set", id, set}              fields of one item
//          {k: "rows", id, set: [[chat, fields]]} some lines of an "agents" item: only what changed, null takes a field away
//          {k: "said", id, m}               one more message in a "group"; what was being written there is over
//          {k: "live", id, live}            what is being written in a "group" now, {by, t} or null. Never on the disk
//          {k: "text", id, add}             more text of an answer ("ans") that is being written
//          {k: "out", id, add: [lines]}     more output of a command ("term"), the last LINES are kept
//          {k: "cut", id}                   this item and everything behind it goes away
//          {k: "drop", id}                  one item goes away
//          {k: "chat", set}                 fields of the chat itself (META and MORE). draft without chips: the chips stay as they are, or every key would carry his pictures. dn: counts the drafts the host wrote itself (Go back to here)
//
// Items (the kinds of the demo). Every item has {k, id, at: ms}.
//   me     {t, chips (one may be {k: "open", path, t, from?, to?}: the file he had open), wait?, joined?, spent?, by?}       his message. by "lead": in an agent's chat, what the chat that leads it said. wait: in the queue. joined: went into the running answer. spent: ms its answer worked, without the time a card waited
//   ans    {t, live?, as?: {name, sign, color}}  what Kural says (Markdown). as: the role that said it
//   think  {t}                              what it thought (a summary), between the steps; at most about 8000 letters an answer
//   step   {t, now, f?, w?, cmds?, tool?, s?}   a thing it did: t "Read 3 files", now "Reading a.py". f: files it read. w: files it changed that no "files" item names. cmds: [{cmd, repo}] behind "Ran 1 command"
//   files  {f: [[path, add, rem]], turn}    files of one answer. undone: true after Undo. done: {path: commit} for what is committed. f holds only the files that are left. none: nothing is left and nothing to redo. can: false when Undo would do nothing. part: undone except for lines changed since, also with files that are left
//   term   {repo, cmd, out, state, why?}    state: run | ok | err | stopped. why: also when it ran in the background and Kural closed
//   ask    {t, s?, code?, buttons: [[label, key]], qs?, done?, off?, what?}   what: permission | question | files. qs: [{q, head, many, opts: [{t, s}]}]. done: what he chose. off: nobody can answer it any more. spent: ms the answer had worked when this came: a part's own time is the difference
//   plan   {t, steps: [{repo, t}], text, state, spent?}   state: open | built | old
//   stop   {why, t?, over?, spent?}                 why: user | cut | error | limit | login. over: he went on. spent: the seconds of the stopped part, Continue counts from 0
//   ai     {ai: codex | agy, kind: picture | answer, q: the task, state, text?, pics?: [paths], t?: why not, ms?}   another AI helped. state: set (he adds it) | run | ok | err | stopped
//   page   {t, site, url, state, steps: [t], n, pics: [path], why?, ms}   the AI used a page in Kural's browser: one for each piece of work. state: works | waits (for his answer) | yours (he has the page) | done | stopped | failed. n: how many steps, steps: the last 60 in words, never what was typed
//   agents {state, t0, ms, low?, list: [{chat, t, model, role?, state, now, t0, ms, why?, files?, tok?}]}   the agents of one call. state: run (one waits, works or asks) | stopped (one was stopped: agents.go goes on) | done. Of an agent: wait | run | ask | ok | err | stopped.
//          chat: its chat (parent = this one; "" in a fork). now: what it does. Time worked: ms + (t0 ? now - t0 : 0). why: one sentence. files: how many it changed. role: {t, id?, sign?, color?}, without id it was made up for this. tok: tokens it took, without what was only read again.
//          low: those that wait do so because the computer has no memory left
//          An "ask" of an agent stands here too, with the same id and agent: {chat, t}; the answer in either chat settles both. Its own "files" item has own: true and no turn: only to look at
//   group  {topic, state, who: [{chat, t: name, model, role?: as in agents, out?: a sentence why this one is no longer there}], list: [{id, by: chat | "me" | "lead", to?: chat, t, at}], live: null | {by, t}, turns, most: 0 = no end, why?, t0, ms, work?}
//          agents who talk with each other (claude/group.js). state: run | pause | done | stopped | err. live.t "": this one thinks. work: messages between agents that work, no turns and no pause
//   line   {t, tone?}                       one grey line
//   prs    {branch, what, list: [{repo, state, text, why?, n?, url?, id?, msg?, out?: last lines of a hook or server, note?, can?: push | pr, what commit.again can do with it}]}  state: wait | busy | committed | pushed | review | refused | failed
//          code: [{p: path, l: [["+" | "-", text]]}], the lines Kural wants to change
//   rule   {t, to?: every | me | team, act?: change | remove, rule?: its id, was?: its words, done?: yes | no | had (it counts already) | none (no such rule) | long (he changes it on its page)}   a rule to keep, change or remove: only his click does it (rules.answer). rules on a "me" item: the names of those its answer got, the first 60; rulesN: how many there were, when more
//   Later: robot.

export const LINES = 400;

/** What the list of chats shows. Lives in state.chats. */
export const META = () => ({
  id: "", project: "", title: "New chat", at: 0, made: 0, seen: true, folder: "", pinned: false,
  status: "idle",       // idle | run | ask (waits for him)
  sub: "",              // the small second line: what it does now, or how it ended
  sign: "",             // "" | done | ask | bad: the mark on its row and on the project's tab. done and bad go away when he has seen it
  mode: "agent", model: "", branch: "",
  ahead: "",            // the mode it was in before Plan: "Build it" goes on in that one
  effort: "",           // how hard the model works, as he chose it: low | medium | high | xhigh | max, or one of ChatGPT's. "": its usual one (efforts.mjs)
  ultra: false,         // Ultracode: Kural plans big work and shares it among agents by itself
  cut: false,           // it was stopped or cut off and can go on
  did: 0, repos: 0,     // files it changed that can still be committed, and in how many repositories. Files that never can (ignored, keys, another repository) don't count
  behind: 0,            // commands of this chat that run on in the background
  parent: "",           // an agent: the id of the chat that leads it. Never in a list of chats, on the Board or in the search
  device: "",           // another computer this chat may work on (state.devices), as long as its chip is there
  role: null,           // {id, name, sign, color, mode?}: who answers here (host/roles). null: Kural as always. mode: this chat is never freer than that. id "": made up for this agent
  from: "",             // "1.x": brought over from Kural 1.x
  closed: false,        // he put it aside (in Done, on the Board). A new message or change opens it again
  wrote: false,         // something stands in its chat box that he has not sent ("Draft")
});
/** Only in the open chat. */
export const MORE = () => ({ draft: { text: "", chips: [] }, notes: [], t0: 0, spent: 0, context: null, items: [], writing: "" /* the file it writes right now, with the lines so far */, tail: "" /* the last lines of it, until something newer is there to read */ });
export const newChat = (o = {}) => ({ ...META(), ...MORE(), ...o });

const at = (c, id) => { for (let i = c.items.length - 1; i >= 0; i--) if (c.items[i].id === id) return i; return -1; };
/** Changes the chat in place (Vue sees it). Unknown events and ids do nothing: an older page must not break. */
export function apply(c, e) {
  if (e.k === "add") { if (at(c, e.item.id) < 0) c.items.push(e.item); return c; }
  if (e.k === "chat") { const d = c.draft; Object.assign(c, e.set); if (e.set.draft && !e.set.draft.chips) c.draft = { text: e.set.draft.text ?? "", chips: d?.chips || [] }; return c; }
  const i = at(c, e.id); if (i < 0) return c; const it = c.items[i];
  if (e.k === "set") Object.assign(it, e.set);
  else if (e.k === "rows") { const by = new Map(e.set), l = it.list || []; for (let n = 0; n < l.length; n++) { const d = by.get(l[n].chat); if (d) l[n] = Object.fromEntries(Object.entries({ ...l[n], ...d }).filter(([, v]) => v !== null)); } }
  else if (e.k === "said") { if (!(it.list ||= []).some((m) => m.id === e.m.id)) it.list.push(e.m); it.live = null; }
  else if (e.k === "live") it.live = e.live;
  else if (e.k === "text") it.t = (it.t || "") + e.add;
  else if (e.k === "out") { const l = (it.out || []).concat(e.add); it.out = l.length > LINES ? l.slice(-LINES) : l; }
  else if (e.k === "cut") c.items.splice(i);
  else if (e.k === "drop") c.items.splice(i, 1);
  return c;
}
/** The chat without what the list doesn't need. */
export const metaOf = (c) => ({ ...Object.fromEntries(Object.keys(META()).map((k) => [k, c[k]])), wrote: !!(c.draft?.text?.trim() || c.draft?.chips?.length) });

/** The counts on a project's tab. "needs him" comes first, then errors, finished, running. */
export function signs(chats, project) {
  const s = { ask: 0, bad: 0, done: 0, run: 0 };
  for (const c of Object.values(chats)) if (c.project === project && !c.parent) { if (c.status === "ask") s.ask++; else if (c.status === "run") s.run++; else if (!c.seen && (c.sign === "bad" || c.sign === "done")) s[c.sign]++; }
  return s;
}
