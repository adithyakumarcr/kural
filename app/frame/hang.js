// A page that hangs. Chromium says "unresponsive" when a page hasn't taken a click or a key for some seconds. It gets a while longer (alive.js: more when
// the computer is crowded, none of the time it slept), then its process is ended, and whoever owns the page does the same as after a crash.
const watch = require("./alive");
module.exports = function hang(wc, name, log, { after = 10000, pace } = {}) {
  let w = null; const free = () => { w?.stop(); w = null; }, end = (why) => { free(); if (wc.isDestroyed()) return; log(`${name}: ${why}, ended`); wc.forcefullyCrashRenderer(); };
  wc.on("unresponsive", () => { if (w || wc.isDevToolsOpened?.()) return; log(`${name}: doesn't answer`); w = watch({ ask() {}, every: 2000, slow: Infinity, dead: () => after, ...pace, on: (_, ms) => end(`no answer for ${Math.round(ms / 1000)} s more`) }); });      // (with the developer tools open it may stand at a breakpoint)
  wc.on("responsive", () => { if (w) log(`${name}: answers again`); free(); }); wc.once("destroyed", free); wc.on("render-process-gone", free);
  return { end };
};
/** Does the page run JavaScript within this time? (three times as long when the computer has far too much to do) */
module.exports.answers = (wc, ms = watch.crowded() ? 12000 : 4000) => new Promise((done) => { const t = setTimeout(done, ms, false); wc.executeJavaScript("1").then(() => (clearTimeout(t), done(true)), () => (clearTimeout(t), done(false))); });
/** Something was asked of a workbench, and it answers when he has. true when it is gone meanwhile, or hangs so long that it had to be ended: its unsaved text is in VS Code's own backup, and there again the next time. */
module.exports.until = (f, asked, log, { after = 20000, pace } = {}) => new Promise((done, bad) => {
  let w; const over = (v) => { w?.stop(); f.em.off("closed", gone); done(v); }, gone = () => setImmediate(over, true); f.em.once("closed", gone); asked.then(over, (e) => { w?.stop(); f.em.off("closed", gone); bad(e); });
  w = watch({ ask: () => f.wc.executeJavaScript("1").then(() => w?.heard(), () => {}), every: 2000, slow: Infinity, dead: () => after, ...pace, on: () => { log(`code ${f.project}: doesn't answer the question, ended`); f.wc.forcefullyCrashRenderer(); } });
});
