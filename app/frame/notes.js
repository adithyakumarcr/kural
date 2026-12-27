// The system's notifications. A Mac drops those of an app that isn't signed, some without a word: when one didn't come up, the system's own
// script shows it and the Dock's icon jumps once.
const { execFile } = require("child_process");
const SCRIPT = ["-e", "on run a", "-e", "display notification (item 2 of a) with title (item 1 of a)", "-e", "end run"];

module.exports = function notes({ Notification, app, icon, log = () => {}, mac = process.platform === "darwin", run = execFile, wait = 2000 }) {
  const all = new Map(); let dumb = false;                                          // dumb: they don't come up here, so the script is asked at once
  const clear = (id) => { const n = all.get(id); all.delete(id); n?.close(); };
  function script(title, body, why) { if (!dumb) log(`notify: ${why}, by the script from now on`); dumb = true; app.dock?.bounce("informational"); run("/usr/bin/osascript", [...SCRIPT, title.replace(/^-/, " -") /* or it is an option of osascript */, body], (e) => e && log(`notify: ${e.message}`)); }
  return {
    /** click: what happens when he clicks it (the script can't tell) */
    show({ id, title, body, click }) {
      if (!Notification.isSupported()) return false; clear(id); if (dumb) { script(title, body); return true; }
      const n = new Notification({ title, body, ...(mac ? {} : { icon }) }); let seen = false, late = 0; all.set(id, n);      // a Mac puts the app's icon there itself
      const failed = (why) => { clearTimeout(late); if (seen) return; seen = true; if (all.get(id) === n) { all.delete(id); if (mac) script(title, body, why); else log(`notify: ${why}`); } };
      n.on("click", click); n.on("close", () => all.get(id) === n && all.delete(id)); n.on("show", () => { seen = true; clearTimeout(late); }); n.on("failed", (_, why) => failed(why));
      if (mac) { late = setTimeout(failed, wait, "it didn't come up"); late.unref?.(); } n.show(); return true;
    },
    clear,
  };
};
