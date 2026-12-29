// Keys while the chat beside the code has the keyboard: VS Code's shortcuts still work, as they do from a chat of VS Code itself.
// Kural's own keys (KEYS in the protocol), text keys and everything without Ctrl stay in the page.
const CODES = { Backquote: "`", Minus: "-", Equal: "=", BracketLeft: "[", BracketRight: "]", Backslash: "\\", Semicolon: ";", Quote: "'", Comma: ",", Period: ".", Slash: "/" };

/** What Electron's before-input-event says -> null (the page's own) or { keyCode, modifiers, goes, into }.
    goes: he wants to be there afterwards, also when nothing there took the keyboard because it had it before (Explorer, search, the first key of two).
    into: opens and closes. When it closes, VS Code puts the keyboard into the editor; he stays in the chat box, so only a place inside this counts. */
function toCode(i, mac = false) {
  const code = i.code || "", mod = mac ? i.meta : i.control, f = /^F([1-9]|1[0-2])$/.test(code) && !i.alt && !i.meta;
  // the place of the key and not its letter: Electron makes the place out of a US keyboard, and VS Code goes by the place
  const keyCode = f ? code : /^Key[A-Z]$/.test(code) ? code[3] : /^Digit\d$/.test(code) ? code[5] : CODES[code], letter = (i.key || "").toLowerCase();
  if (!keyCode || i.isComposing) return null;
  const modifiers = [i.control && "control", i.shift && "shift", i.meta && "meta"].filter(Boolean);
  if (f) return { keyCode, modifiers, goes: code === "F1" };
  if (code === "Backquote" && i.control && !i.alt && !i.meta) return { keyCode, modifiers, goes: false, into: ".part.panel" };
  if (mac && !i.shift && !i.control && (/^[hmq]$/.test(letter) || code === "Backquote")) return null;      // hide, minimise, quit and the next window are the Mac's own
  if (!mod || i.alt || (mac && i.control)) return null;                                                   // Ctrl+Alt is AltGr on Windows: letters
  // Ctrl+K and Ctrl+L would take the keyboard along (the first of two keys, the editor): his next words would land in the code
  if (i.shift ? "vz".includes(letter) : "acvxzyfpkl".includes(letter)) return null;                       // text, the chat's own search, Kural's file box
  if (code === "Backslash" || letter === "\\" ? !i.shift : letter === "t" || (letter === "w" && !i.shift)) return null;   // the chats are tabs too: a new one, close, open again, split (core/keys.js)
  if (zoomKey(i, mac)) return null;                                                                       // the whole window's zoom is Kural's
  return { keyCode, modifiers, goes: i.shift && "efgxdmpuo".includes(letter), ...(!i.shift && (letter === "j" || letter === "b") ? { into: ".part.panel" } : {}) };
}
/** What a key is called in KEYS (the protocol): Cmd counts as ctrl on a Mac. "" for all that can't be one of Kural's. */
function keyName(i, mac = false) {
  const mod = mac ? i.meta : i.control, code = /^(Key|Digit)(.)$/.exec(i.code || ""), k = i.code === "Space" ? "space" : (i.key || "").toLowerCase();
  if (k === "tab") return i.control && !i.alt ? `ctrl+${i.shift ? "shift+" : ""}tab` : "";
  if (i.alt && !i.control && !i.meta && !i.shift && (k === "k" || i.code === "KeyK" && !/^[a-z]$/.test(k))) return "alt+k";      // (⌥K types a sign of its own on a Mac)
  if (!mod || i.shift || (mac && i.control)) return "";                                                   // Ctrl+Cmd is macOS's: Space for its signs, F for full screen
  return `ctrl+${i.alt ? "alt+" : ""}${code && (i.alt || code[1] === "Digit") ? code[2].toLowerCase() : k}`;
}
/** The keys that zoom the whole window, by what is printed on the key and on the number pad: "zoomIn" | "zoomOut" | "zoomReset" | "".
    Ctrl+Shift+- stays VS Code's (Go Forward), and Ctrl+Insert (the number pad's 0 without Num Lock) stays Copy. */
function zoomKey(i, mac = false) {
  if (!(mac ? i.meta : i.control) || i.alt || (mac && i.control)) return "";
  const k = i.key, code = i.code || "";
  if (k === "+" || k === "=" || code === "NumpadAdd") return "zoomIn";
  if (code === "NumpadSubtract" || (k === "-" && !i.shift)) return "zoomOut";
  return !i.shift && (k === "0" || code === "Digit0") ? "zoomReset" : "";
}
/** Ctrl held and Tab again and again goes through the projects, also past one that shows its Code: there Ctrl+Tab is VS Code's (the files
    he had last), but only once Ctrl was up. page(i): a key in the page. code(i): a key in a workbench -> may this Ctrl+Tab be Kural's? */
function walk() {
  let on = false; const up = (i) => { if (!i.control || (i.type === "keyUp" && i.key === "Control")) on = false; };
  return { page(i) { up(i); if (i.type === "keyDown" && i.key === "Tab" && i.control && !i.alt) on = true; }, code(i) { up(i); return on; } };
}
module.exports = { toCode, zoomKey, keyName, walk };
