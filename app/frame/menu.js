// The menu bar on a Mac. macOS leaves copy, paste, undo, hide and quit to it, so it is there from the first second and on every page.
// With Code in front it is VS Code's own, with Kural's first menu and Kural's entries in it; else it is Kural's alone.
//
//   theirs   the menu VS Code just made, or null
//   code     a workbench is in front
//   does     what a click does: does("chat") is the same as the key (core/keys.js run())
const SEP = { type: "separator" }, { BOARD } = require("../protocol/messages.mjs");

/** What is in it, as plain objects. app: its name. their: VS Code's Preferences, when Code is in front */
function parts({ app, does, quit, their }) {
  const it = (label, name, accelerator) => ({ label, ...(accelerator ? { accelerator } : {}), click: () => does(name) });
  return {
    app: { label: app, submenu: [{ label: `About ${app}`, role: "about" }, SEP, it("Settings...", "settings", "Cmd+,"), ...(their ? [{ label: "Settings of the editor", submenu: their }] : []), SEP, { label: "Services", role: "services" }, SEP,
      { label: `Hide ${app}`, role: "hide" }, { label: "Hide others", role: "hideOthers" }, { label: "Show all", role: "unhide" }, SEP, { label: `Quit ${app}`, accelerator: "Cmd+Q", click: () => quit() }] },      // no role: that would end Kural past its questions when a page hangs
    file: [it("New chat", "new", "Cmd+Alt+N"), it("New project...", "project"), it("Add folder to project...", "folders"), it("Close project", "close", "Cmd+Shift+W")],
    edit: [["Undo", "undo"], ["Redo", "redo"], 0, ["Cut", "cut"], ["Copy", "copy"], ["Paste", "paste"], ["Paste and match style", "pasteAndMatchStyle"], ["Select all", "selectAll"]].map((x) => (x ? { label: x[0], role: x[1] } : SEP)),
    places: [it("Chat", "chat", "Cmd+1"), it("Code", "code", "Cmd+2"), ...(BOARD ? [it("Board", "board", "Cmd+3")] : [])],
    view: [it("Search", "search", "Cmd+P"), SEP, it("Zoom in", "zoomIn", "Cmd+="), it("Zoom out", "zoomOut", "Cmd+-"), it("Normal size", "zoomReset", "Cmd+0"), SEP, { label: "Full screen", role: "togglefullscreen" }],
    window: { label: "Window", role: "window", submenu: [{ label: "Minimise", role: "minimize" }, { label: "Zoom", role: "zoom" }, SEP, { label: "Bring all to front", role: "front" }] },
    help: { label: "Help", role: "help", submenu: [it("Welcome", "welcome"), it("Keyboard shortcuts", "shortcuts")] },
  };
}
function template(o) { const p = parts(o); return [p.app, { label: "File", submenu: p.file }, { label: "Edit", submenu: p.edit }, { label: "View", submenu: [...p.places, SEP, ...p.view] }, p.window, p.help]; }

/** -> the menu for now. No "Close window" anywhere: Cmd+W closes a chat's tab, and must never end Kural when the page didn't take it. */
function build({ Menu, MenuItem }, { theirs, code, ...o }) {
  const tops = (code && theirs?.items) || [];
  if (tops.length < 4) return Menu.buildFromTemplate(template(o));      // no Code, or one that has told nothing about its menus yet
  const all = parts({ ...o, their: tops[0].submenu?.items.find((i) => i.submenu && !/^services$/i.test(i.role || ""))?.submenu }), menu = new Menu(), into = (m, l, at) => l.forEach((x, i) => m.insert(at + i, new MenuItem(x)));
  into(tops[1].submenu, [SEP, ...all.file], tops[1].submenu.items.length); if (tops[4].submenu && !tops[4].role) into(tops[4].submenu, [...all.places, SEP], 0);      // the app's, File, Edit, Selection, View: by their place, the words may be in another language
  menu.append(new MenuItem(all.app)); for (const t of tops.slice(1)) menu.append(new MenuItem(t.role === "window" ? all.window : { label: t.label, submenu: t.submenu, ...(t.role ? { role: t.role } : {}) }));      // Window is ours: theirs has "Switch window", and there is one
  return menu;
}
module.exports = { template, build };
