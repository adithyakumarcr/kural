// Which words of a chat are spoken. He asked by voice: Kural speaks that answer while it is written, a few sentences of it, and says in
// one sentence that something waits for him. It only listens to the chat's events; it can't answer anything there.
const { Prose, PAUSE } = require("./prose");
const MOST = 4, WORDS = 75, REST = "The rest is on the screen.";
const WAITS = { permission: "I need your OK for a command. It is on the screen.", files: "I need your OK to change a file. It is on the screen.", robot: "This goes to a machine, so only your hand can send it. It is on the screen.", question: "I have a question for you. It is on the screen." };
const ENDS = { limit: "Claude can’t go on right now. The reason is on the screen.", login: "You need to sign in to Claude first. It is on the screen.", error: "That did not work. The reason is on the screen." };
const count = (t) => (t.match(/\S+/g) || []).length, one = (t) => [{ text: t, spoken: t.replace(/’/g, "'"), pause: PAUSE["."] }];

/** on(): voice is on and speaks. */
module.exports = ({ mouth, item, on }) => {
  let T = null;        // the answer that is followed: {chat, ans, prose, say, n, words, full, rest, any}. One say from its first word to its end
  const add1 = (l) => { if (!T.say || T.say.closed) T.say = mouth.say({ chat: T.chat }); T.say.add(l); T.any = true; }, say = (t) => add1(one(t));
  function add(l) {
    for (const p of l) {
      if (T.say?.closed) T.full = true; if (T.full) return; if (T.n >= MOST || T.words >= WORDS) { T.full = true; if (!T.rest) { T.rest = true; say(REST); } return; }
      add1([p]); T.words += count(p.spoken); if (!p.few) T.n++;
    }
  }
  function close() { if (!T.ans) return; add(T.prose.end()); if (T.prose.left && !T.rest && T.n && !T.say?.closed) { T.rest = true; say(REST); } T.ans = ""; }
  const over = () => { T?.say?.done(); T = null; };
  function me(chat, i) { if (i.by === "voice" && on()) { over(); T = { chat, ans: "", prose: null, say: null, n: 0, words: 0, full: false, rest: false, any: false }; } else if (T?.chat === chat && !i.joined) { T = null; mouth.hush(); } }

  return {
    get chat() { return T?.chat || ""; },
    /** He wants quiet: the rest of this answer isn't spoken, only what needs him. */
    mute() { if (T) T.full = T.mute = true; },
    off() { T = null; },
    event(chat, e) {
      if (e.k === "add" && e.item.k === "me") return void (e.item.wait || me(chat, e.item)); if (e.k === "set" && e.set.wait === false) { const i = item(chat, e.id); if (i?.k === "me") me(chat, i); return; } if (T?.chat !== chat) return;
      if (!on()) return void over();
      if (e.k === "add") {
        const i = e.item;
        if (i.k === "ans") { close(); if (T.say?.closed) T.say = null; T.say?.skip(); Object.assign(T, { ans: i.id, prose: new Prose({ brief: true }), n: 0, words: 0, full: !!T.mute }); add(T.prose.push(i.t)); if (!i.live) close(); }
        else if (i.k === "ask") { close(); say(WAITS[i.what] || WAITS.permission); } else if (i.k === "plan") { close(); say("The plan is ready. It is on the screen."); }
        else if (i.k === "stop") { close(); if (i.why !== "user" && i.why !== "cut") say(ENDS[i.why] || ENDS.error); else T.any = true; }
      } else if (e.k === "text" && e.id === T.ans) add(T.prose.push(e.add)); else if (e.k === "set" && e.id === T.ans && e.set.live === false) close();
      else if (e.k === "chat" && e.set.status === "idle") { close(); if (!T.any && !T.mute) say("Done. It is on the screen."); over(); }
    },
  };
};
module.exports.REST = REST; module.exports.WAITS = WAITS;
