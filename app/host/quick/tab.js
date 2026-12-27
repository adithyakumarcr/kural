// Tab completion: who answers (the model on this computer or Claude), the offer to fetch the model, its download. The state
// for the page and the editor is S.tab. index.js asks the model.
const L = require("./local");

const SLOW = 400;        // ms: a suggestion that took this long is where the faster way is offered, once
const OLD = 10000;       // ms: what is known about Ollama is looked at again after this

module.exports = (ctx) => {
  const local = L(ctx.options.quick?.ollama, ctx.log);
  let at = 0, looking = null, job = null, asks = 0;
  const by = () => (["local", "claude"].includes(ctx.S.prefs.tabBy) ? ctx.S.prefs.tabBy : "auto");
  const now = () => ctx.S.tab || {};
  function set(more) {
    const t = { local: "", model: "", ask: false, job: null, error: "", big: false, ...now(), ...more };
    t.engine = by() === "claude" ? "claude" : by() === "local" || t.local === "ready" ? "local" : "claude";
    if (JSON.stringify(t) !== JSON.stringify(ctx.S.tab)) ctx.set("tab", t);
  }
  /** Looks at Ollama, unless that was just now. */
  function look(again) {
    if (by() === "claude" && !again) return Promise.resolve(set({}));
    if (looking) return looking;
    if (!again && at && Date.now() - at < OLD) return Promise.resolve();
    return (looking = local.look(ctx.S.prefs.tabModel).then(async (x) => { const big = x.state === "nomodel" && (await local.roomy()); at = Date.now(); set({ local: x.state, model: x.model, big }); }).finally(() => { looking = null; }));
  }
  /** The card with the offer. asked: he asked for it, so also when he said "Not now" before; it may then come in the middle
      of the window (n counts these). By itself it takes no place over his work. */
  async function offer(asked) {
    await look(true);
    if (now().local === "ready" || job || (!asked && (ctx.S.prefs.tabAsked || now().ask))) return;
    set({ ask: true, error: "", ...(asked ? { n: ++asks } : {}) });
  }
  const answered = () => { if (!ctx.S.prefs.tabAsked) ctx.set("prefs", { ...ctx.S.prefs, tabAsked: true }); };

  async function download(id) {
    if (job || !L.MODELS.some((m) => m.id === id)) return;
    answered();
    const ctl = (job = new AbortController());
    set({ ask: true, error: "", tried: id, job: { model: id, percent: 0 } });
    const bad = await local.pull(id, (percent) => { if (job === ctl && percent !== now().job?.percent) set({ job: { model: id, percent } }); }, ctl.signal);
    job = null;
    if (bad === null) return set({ job: null, ask: false });
    if (bad) return set({ job: null, ask: true, error: bad });
    ctx.set("prefs", { ...ctx.S.prefs, tabModel: id });
    await look(true);
    set({ job: null, ask: true });      // the card says it once, with Close
  }
  ctx.on("state", (key) => {
    if (key !== "prefs" || !ctx.S.tab) return;
    const was = now().engine; set({});
    if ((ctx.S.prefs.tab === false || by() === "claude") && was === "local" && now().model) local.unload(now().model);
    else if (was !== now().engine) look(true);
  });

  return {
    local, look, offer, by,
    state: now,
    /** Which of the two answers this key. Waits only the first time. */
    async engine() { if (by() === "claude") return set({}), "claude"; const p = look(); if (!at) await p; return now().engine || (set({}), now().engine); },
    took(ms) { if (ms >= SLOW && by() === "auto" && ctx.S.tab && now().local !== "ready") offer().catch((e) => ctx.log(`tab: ${e.message}`)); },
    failed(why) { ctx.log(`tab: the model on this computer: ${why}`); at = 0; look(); },
    /** The buttons of the card, of Settings and of the sparkle's menu. */
    async do(what, model) {
      if (what === "offer") await offer(true);
      else if (what === "no") { answered(); set({ ask: false, error: "" }); }
      else if (what === "stop") job?.abort();
      else if (what === "check") await look(true);
      else if (what === "download") download(model).catch((e) => ctx.log(`tab: ${e.stack}`));
      else if (what === "start") { answered(); const up = await local.start(); await look(true); set(up ? { ask: now().local !== "ready", error: "" } : { ask: true, error: "Ollama didn’t start." }); }
      else if (L.WAYS.includes(what)) {
        ctx.set("prefs", { ...ctx.S.prefs, tab: what !== "off", ...(what === "off" ? {} : { tabBy: what }) });
        if (what === "local") await offer(true);
      }
    },
    stop() { job?.abort(); local.stop(); },
  };
};
