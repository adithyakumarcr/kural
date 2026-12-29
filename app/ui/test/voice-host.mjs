// A pretended host that can talk, for building the page without the engine: everything of protocol/standin, and in front of it the voice.
// What it "hears" comes from the script: say(text) or the words given with heard(). Its voice is a soft tone, every voice another pitch.
import { ACTIONS, EVENTS, STATE } from "../../protocol/messages.mjs";
import { serve, pair } from "../../protocol/link.mjs";
import { standin } from "../../protocol/standin/host.mjs";

const wait = (ms) => new Promise((r) => setTimeout(r, ms));
export const NAMES = [["ava", "Ava", "Clear and friendly"], ["bella", "Bella", "Warm, a little slower"], ["nora", "Nora", "Calm and deep"], ["emma", "Emma", "British, precise"], ["lily", "Lily", "British, light"], ["adam", "Adam", "Relaxed, deep"], ["michael", "Michael", "Clear, even"], ["george", "George", "British, warm"], ["lewis", "Lewis", "British, dry"]].map(([id, t, about]) => ({ id, t, about }));
/** voice: how state.voice begins. fast: everything at once (tests). wire: a page wire, like standin(). log: what the page asked for. */
export function talkingHost({ speed = 1, voice = {}, fast = false, base } = {}) {
  const [page, wire] = pair(), log = [], sounds = [], V = { ...STATE().voice, ...voice }, back = [], inner = base || standin({ speed }), H = {};
  let script = false, next = [{}], say = 0, now = "", load = 0; const live = new Map();
  const { emit } = serve({ send: (m) => wire.send(m), on: (f) => back.push(f) }, { actions: ACTIONS, events: EVENTS, handlers: H });
  // the page's messages: voice.* is answered here, the rest goes on to the stand-in; its answers go straight back
  wire.on((m) => { if (m?.name) log.push([m.name, m.args]); if (/^voice\./.test(m?.name || "")) back.forEach((f) => f(m)); else inner.send(m); });
  inner.on((m) => { if (m?.v?.state) m.v.state.voice = structuredClone(V); wire.send(m); });
  const put = (o) => { Object.assign(V, o); emit("state", { set: { voice: structuredClone(V) } }); }, z = (ms) => (fast ? wait(1) : wait(ms));
  async function speak(text, name = V.name, rate = V.speed, chat) {
    const id = (now = `s${++say}`), hz = 24000, f = 150 + 22 * Math.max(0, NAMES.findIndex((n) => n.id === name)), words = text.split(" "); let at = 0;
    for (let n = 0; n < words.length && now === id; n++) {
      const pcm = new Int16Array(Math.round((hz * 0.26) / rate)); for (let i = 0; i < pcm.length; i++, at++) pcm[i] = 5000 * Math.sin((2 * Math.PI * f * at) / hz);
      emit("voice.speak", { say: id, n, pcm, rate: hz, last: n === words.length - 1, t: words[n], ...(chat ? { chat } : {}) }); await z(60);
    }
  }
  const turn = (l) => Object.assign(l, { t: "", say: "", list: null, do: null, aloud: "", hang: false }, script ? (next.length > 1 ? next.shift() : next[0]) : {}, { n: 0, w: "" });
  async function answer(l) { const x = { ...l }; l.t = ""; emit("voice.words", { id: l.id, t: x.t, done: true, what: x.what, ...(x.say ? { say: x.say } : {}), ...(x.list ? { list: x.list } : {}) }); if (x.do) emit("voice.do", x.do); if (x.aloud) { emit("voice.thinks", { id: l.id, on: true }); await z(900); if (!live.has(l.id)) return; emit("voice.thinks", { id: l.id, on: false }); await speak(x.aloud); await z(600); now = ""; } if (live.has(l.id)) turn(l); }
  Object.assign(H, {
    "voice.set": async ({ set }) => {
      if (set.on === true && !V.have) { const me = ++load, total = 1.02e9; for (let i = 0; i <= 50 && me === load; i++) { put({ state: "load", load: i * 2, got: (total * i) / 50, total, t: "" }); await z(60); } if (me !== load) return {}; put({ on: true, have: true, state: "start", names: NAMES, name: V.name || "ava" }); await z(500); return put({ state: "ready" }), {}; }
      if (set.on === true) { put({ on: true, state: "start", names: NAMES, name: V.name || "ava" }); await z(400); put({ state: "ready" }); } else if (set.on === false) put({ on: false, state: "off" }); else put(set); return {};
    },
    "voice.cancel": () => { load++; put({ state: "off", load: 0 }); return {}; }, "voice.remove": () => { put({ on: false, have: false, state: "off", got: 0, load: 0 }); return {}; },
    "voice.start": ({ id }) => { now = ""; live.set(id, { id, n: 0 }); turn(live.get(id)); return {}; },
    // a conversation: the words come with the sound, then what they did, then Kural answers; on and on, the last one again
    "voice.sound": ({ id, n, pcm }) => { sounds.push({ id, n, pcm }); const l = live.get(id); if (!l?.t || l.hang) return {}; if (!(pcm instanceof Int16Array)) throw new Error("not Int16Array"); if (now || ++l.n < 12) return {}; const all = l.t.split(" "), k = Math.ceil((l.n - 11) / 5), w = all.slice(0, k).join(" "); if (k <= all.length) { if (w !== l.w) emit("voice.words", { id, t: (l.w = w) }); } else if (l.n > all.length * 5 + 20) answer(l); return {}; },
    "voice.end": ({ id }) => { live.delete(id); now = ""; return {}; },
    "voice.pick": ({ id, n }) => { if (!n) return {}; const x = live.get(id)?.list?.find((y) => y.n === n); emit("voice.words", { id, t: "", done: true, what: "did", say: `Opened ${x?.t}.` }); return {}; },
    "voice.sample": async ({ name, speed: s }) => { if (me.lag) await wait(me.lag); speak("Good morning. This is how I sound when I read an answer to you.", name, s); return {}; }, "voice.at": () => ({}), "voice.done": () => ({}), "voice.hush": () => { now = ""; return {}; }, "voice.played": () => ({}),
  });
  const me = { lag: 0, wire: page, log, sounds, put, emit, speak, state: V, /** lag: ms until a sample sounds. what he says next: {t, what, say?, list?, do?, aloud?, hang?}. Nothing by itself before that */ heard(...l) { next = l; script = true; } }; return me;
}
