// Work he gave away by voice, watched until it ends: the chat's events say when a card waits for him and how it went. It only listens; it can't
// answer anything there. What he typed himself is his to read: Kural says nothing about it.

/** on(): a conversation goes on. card(chat, item): it waits for him. done(chat, {task, how: done|plan|limit|login|error, t: the last answer, files, why}). item(chat, id) -> the item. */
module.exports = ({ on, card, done, item }) => {
  const jobs = new Map();         // chat -> {task, ans: id of its newest answer, t: its text, files, how, why}
  function me(chat, i) {
    if (i.by === "voice" && on()) { const j = jobs.get(chat); if (j && i.joined) j.task = `${j.task} ${i.t}`; else jobs.set(chat, { task: i.t, ans: "", t: "", files: new Set(), how: "", why: "" }); } else if (!i.joined) jobs.delete(chat);
  }
  return {
    has: (chat) => jobs.has(chat), get any() { return jobs.size > 0; }, off() { jobs.clear(); },
    event(chat, e) {
      if (e.k === "add" && e.item.k === "me") return void (e.item.wait || me(chat, e.item)); if (e.k === "set" && e.set.wait === false) { const i = item(chat, e.id); if (i?.k === "me") me(chat, i); return; } const j = jobs.get(chat); if (!j) return; if (!on()) return void jobs.clear();
      if (e.k === "add") {
        const i = e.item; if (i.k === "ans") { j.ans = i.id; j.t = i.t || ""; } else if (i.k === "ask") card(chat, i); else if (i.k === "plan") { j.how = "plan"; j.t = i.t || i.text || ""; } else if (i.k === "files") for (const f of i.f || []) j.files.add(f[0]);
        else if (i.k === "stop") { if (i.why === "user" || i.why === "cut") return void jobs.delete(chat); j.how = i.why === "limit" || i.why === "login" ? i.why : "error"; j.why = i.t || ""; }
      } else if (e.k === "text" && e.id === j.ans) j.t += e.add; else if (e.k === "set" && e.set.f && Array.isArray(e.set.f)) for (const f of e.set.f) j.files.add(f[0]);
      else if (e.k === "chat" && e.set.status === "idle") { jobs.delete(chat); done(chat, { task: j.task, how: j.how || "done", t: j.t, files: [...j.files], why: j.why }); }
    },
  };
};
