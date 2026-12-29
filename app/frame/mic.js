// Voice mode, the frame's part: who may use the microphone (Kural's own page, only its sound, only while voice mode is there), and Esc in the
// editor or the preview, which ends a conversation too. Alt K is one of Kural's own keys (keys.js, KEYS in the protocol).

/** page: its WebContents, origin: where it comes from ("kural://app"), system: Electron's systemPreferences, which ask on a Mac. */
module.exports = function mic({ page, origin, emit, mac = false, system }) {
  let on = false, busy = false;
  const from = (u) => typeof u === "string" && (u === origin || u.startsWith(origin + "/"));
  /** What macOS says about the microphone, elsewhere "granted". It asks once in its life, and Kural makes it do so when he turns voice on, not at his first word. */
  let asking = null; const may = () => { if (!mac) return Promise.resolve("granted"); const says = () => system.getMediaAccessStatus("microphone"); return says() !== "not-determined" ? Promise.resolve(says()) : (asking ||= system.askForMediaAccess("microphone").catch(() => {}).then(() => { asking = null; return says(); })); };
  return {
    may, get on() { return on; },
    /** b: a conversation goes on. Then Esc in the editor and the preview is the page's too. */
    set(v, b = false) { on = v; busy = v && b; },
    asks: (wc, d) => on && wc === page && d?.isMainFrame !== false && from(d?.requestingUrl) && d?.mediaTypes?.length === 1 && d.mediaTypes[0] === "audio",
    has: (wc, o, d) => on && (!wc || wc === page) && d?.isMainFrame !== false && from((d?.requestingUrl || o || "").replace(/\/$/, "")) && d?.mediaType === "audio",
    /** A key in the editor or the preview. True: it was Kural's. */
    key(e, i) { if (!busy || i.type !== "keyDown" || i.key !== "Escape" || i.control || i.meta || i.shift || i.alt) return false; e.preventDefault(); if (!i.isAutoRepeat) emit("key", { name: "esc" }); return true; },
  };
};
