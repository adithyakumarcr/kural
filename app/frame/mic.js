// Talking, the frame's part: who may use the microphone (Kural's own page, only its sound, only while voice is on), and Alt K held down
// in the editor or in the preview. In the page itself the page reads the key (ui/src/voice/voice.js).
const LETTER = (i) => (/^[a-z]$/i.test(i.key || "") ? i.key.toLowerCase() : i.code === "KeyK" ? "k" : "");      // on a Mac Alt K types a sign of its own

/** page: its WebContents, origin: where it comes from ("kural://app"), system: Electron's systemPreferences, which ask on a Mac. */
module.exports = function mic({ page, origin, emit, mac = false, system, now = Date.now, later = setTimeout, stop = clearTimeout }) {
  let last = 0, gap = 0, timer = null, on = false, busy = false, held = false, down = false, there = false;                                       // held: he talks. down: K was taken here and isn't up yet, its repeats must not be typed. there: K is down in the page
  const from = (u) => typeof u === "string" && (u === origin || u.startsWith(origin + "/"));
  const up = () => { stop(timer); if (!held) return; held = false; emit("key", { name: "talk", up: true }); }, back = () => { stop(timer); if (!held) return; held = false; emit("key", { name: "esc" }); };
  /** K or Alt came up. A held key repeats until another one is pressed: long after the last repeat means that he pressed one the desktop kept for
   *  itself (Alt Esc in GNOME). He takes his sentence back then. */
  const free = () => (last && now() - last > Math.max(100, gap * 2.5) ? back() : up());
  /** On a busy computer Chromium can still swallow the key-up: it comes right behind a repeat, before again() had its turn. A held key
   *  repeats, so when the repeats end without a key-up he let go or another key was pressed that never came here. The microphone must not stay
   *  open, and nobody knows that he let go: his words stay in the box. */
  const watch = () => { stop(timer); const wait = Math.max(mac && !gap ? 2500 : 600, gap * 4), due = now() + wait; timer = later(() => { if (now() - due > 100) return watch(); down = false; back(); }, wait); timer?.unref?.(); };      // (fired late: the computer was busy, his keys are late as well)
  const repeat = () => { const t = now(); if (last) gap = Math.max(gap, Math.min(t - last, mac ? 2000 : 1000 /* a Mac's slowest repeat is 1.8 s */)); last = t; if (held) watch(); };
  const drop = () => { stop(timer); held = down = there = false; };
  /** What macOS says about the microphone, elsewhere "granted". It asks once in its life, and Kural makes it do so when he turns voice on, not at his first word. */
  let asking = null; const may = () => { if (!mac) return Promise.resolve("granted"); const says = () => system.getMediaAccessStatus("microphone"); return says() !== "not-determined" ? Promise.resolve(says()) : (asking ||= system.askForMediaAccess("microphone").catch(() => {}).then(() => { asking = null; return says(); })); };
  return {
    may,
    get on() { return on; }, get held() { return down; }, get talks() { return busy && (down || there); },      // K is taken, whether he still talks or not
    /** b: he talks or Kural speaks. Then Esc in the editor and the preview is the page's too. */
    set(v, b = false) { on = v; busy = v && b; if (!v) drop(); },
    /** The window lost the keyboard: the key would not come up here any more. That is no letting go, so no "up": the page hears of the
     *  window itself and keeps the words. When the keyboard only moves to another view of ours, the key comes up there. */
    away: drop,
    asks: (wc, d) => on && wc === page && d?.isMainFrame !== false && from(d?.requestingUrl) && d?.mediaTypes?.length === 1 && d.mediaTypes[0] === "audio",
    has: (wc, o, d) => on && (!wc || wc === page) && d?.isMainFrame !== false && from((d?.requestingUrl || o || "").replace(/\/$/, "")) && d?.mediaType === "audio",
    /** A key in the editor or the preview. True: it was Kural's. again(): Chromium keeps every key-up to itself after a key-down that was
     *  stopped, until the next key-down. So that K and Alt are heard when they come up, F24 is pressed, which
     *  nobody has. It also keeps VS Code from taking Alt for pressed alone: that would put the keyboard into its menu. */
    key(e, i, again = () => {}) {
      if (busy && i.type === "keyDown" && i.key === "Escape" && !i.control && !i.meta && !i.shift) { e.preventDefault(); stop(timer); held = false; if (down) again(); if (!i.isAutoRepeat) emit("key", { name: "esc" }); return true; }
      const k = LETTER(i) === "k";
      if (i.type === "keyUp") { if (k && down) { down = false; free(); e.preventDefault(); return true; } if (i.key === "Alt" || /^Alt/.test(i.code || "")) free(); return false; }      // Alt itself goes on to whoever has it, or it would stay pressed there
      if (!k) {      // any other key takes it back. It is Kural's as long as Alt is down with it
        if (/^(Alt|AltGraph|F24)$/.test(i.key) || (!held && !down)) return false; back(); if (!i.alt) return false;
        e.preventDefault(); again(); return true;
      }
      if (down && i.isAutoRepeat) { e.preventDefault(); again(); repeat(); return true; }
      if (down) { down = false; up(); }                                              // pressed anew: the key-up before was lost
      if (!on || !i.alt || i.control || i.meta || i.shift) return false;
      e.preventDefault(); again(); down = true; last = gap = 0; if (!i.isAutoRepeat || busy) { held = true; emit("key", { name: "talk" }); } return true;      // a repeat while he talks: he began in the page, and the editor just took the keyboard. The key comes up here
    },
    /** The page got the keyboard while K is still down: that isn't text. */
    pageKey(e, i, again = () => {}) { if (LETTER(i) === "k") there = on && i.type === "keyDown" && (there || i.alt); if (!down || LETTER(i) !== "k") return; e.preventDefault(); if (i.type === "keyUp") { down = false; free(); } else { again(); if (i.isAutoRepeat) repeat(); } },
  };
};
