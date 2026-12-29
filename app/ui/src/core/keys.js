// Kural's own keys (KEYS in the protocol). The frame takes them out of the editor and the preview and sends "key"; in the page
// they are read here. Esc is one step back: menu, box, dialog, list, the wide side, the page.
import { KEYS, BOARD } from "../../../protocol/messages.mjs";
import { S, front, floats, project, chat, tabbed, faceOf, asked } from "./store.js";
import { tabs } from "./panes.js";
import { nativeShown } from "./native.js";
import * as A from "./actions.js"; import { shut } from "./move.js";
import { press as talk, toggle } from "../voice/voice.js";

export function run(name) {
  if (name === "chat" || name === "code" || (name === "board" && BOARD)) { if (name !== "code" || !project.value.none) A.go(name); }
  else if (name === "talk") toggle();
  else if (name === "settings") A.settingsPage(S.settingsPage);
  else if (name === "search") {   // Ctrl+Space and Ctrl+P, from anywhere: open and closed again
    if (S.quick) S.quick = null;
    else if (!boxed()) { A.quick({}); if (!nativeShown()) A.frame()?.call("ui.focus"); }   // over a native view the lift brings the keyboard, and gives it back when the box closes
  }
  else if (name === "new") { if (S.page !== "code") A.go("chat"); A.newChat().then(A.toBox); }
  else if (name === "zoomIn" || name === "zoomOut") A.setZoom((S.look.zoom || 0) + (name === "zoomIn" ? 0.5 : -0.5));
  else if (name === "zoomReset") A.setZoom(0);
  // from the menu bar of a Mac (frame/menu.js); the K mark has the same elsewhere (AppMenu.vue)
  else if (/^(project|folders|close|welcome|shortcuts)$/.test(name) && boxed()) return;
  else if (name === "project") A.openFolder(); else if (name === "folders") { if (S.projectId) A.addFolders(); } else if (name === "close") { if (S.projectId) A.closeProject(); }
  else if (name === "welcome") A.welcome(); else if (name === "shortcuts") { S.showKeys = true; A.settingsPage("General"); }
  else if (name === "projects") { S.menu = S.menu === "project" ? null : "project"; }
  else if (name === "next" || name === "prev") {
    const l = tabbed.value.map((p) => p.id);
    const i = l.indexOf(S.projectId), id = l[(i + (name === "next" ? 1 : -1) + l.length) % l.length];
    if (id && id !== S.projectId) A.openProject(id);
  }
}
const boxed = () => S.dialog || asked.value;      // a question stands in the middle: no key goes past it
/** F2, Ctrl T, W, Shift T, Tab and \ are the chats', as in a browser, while the chat has the keyboard. Elsewhere Ctrl Tab goes through the projects. */
function rows(e, k) {
  const inChat = !S.quick && !project.value.none && (S.page === "chat" || (S.page === "code" && !S.hid && S.codeTab === "chat"));
  if (k === "f2" && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey) { const el = document.activeElement; if (!inChat || boxed() || (el && el !== document.body && el.tagName !== "TEXTAREA")) return false; S.nameTab++; return true; }      // (a row or a tab with the keyboard names itself)
  if (k === "tab" && e.ctrlKey && !e.altKey) { if (!inChat || boxed() || tabs(A.rowsOf(S.projectId)).length < 2) return false; A.stepTab(e.shiftKey ? -1 : 1); return true; }
  if (!(S.os === "mac" ? e.metaKey : e.ctrlKey) || e.altKey) return false;
  const f = k === "t" ? (e.shiftKey ? A.reopenTab : () => A.newChat().then(A.toBox)) : k === "w" && !e.shiftKey ? () => A.closeTab() : (e.code === "Backslash" || k === "\\") && !e.shiftKey ? () => A.splitTab() : null;
  if (!f) return false; if (inChat && !boxed() && !e.repeat) f(); return true;
}
export function press(e) {
  if (talk(e)) return true;                  // voice mode: Alt K, the numbers of a choice, and Esc in a conversation
  const k = e.code === "Space" ? "space" : e.key?.toLowerCase(), mod = S.os === "mac" ? e.metaKey && !e.ctrlKey /* with Ctrl it is macOS's own: its signs, full screen */ : e.ctrlKey && !e.getModifierState?.("AltGraph") /* Windows tells AltGr as Ctrl Alt: a letter */;
  // zoom: by what is printed on the key, and on the number pad (as frame/keys.js). Also with a box open, and held down
  const zoom = !mod || e.altKey ? "" : k === "+" || k === "=" || e.code === "NumpadAdd" ? "zoomIn" : e.code === "NumpadSubtract" || (k === "-" && !e.shiftKey) ? "zoomOut" : !e.shiftKey && (k === "0" || e.code === "Digit0") ? "zoomReset" : "";
  if (zoom) { e.preventDefault(); e.stopPropagation(); run(zoom); return true; }
  if (rows(e, k)) { S.menu = null; e.preventDefault(); e.stopPropagation(); return true; }
  // Ctrl+Shift+W closes the project. In Code it is a key of the bridge, also while the chat beside it has the keyboard
  if (mod && e.shiftKey && !e.altKey && k === "w") { e.preventDefault(); if (!boxed() && !e.repeat && front.value !== "code") A.closeProject(); return true; }
  const name = k === "tab" && e.ctrlKey ? (e.shiftKey ? "ctrl+shift+tab" : "ctrl+tab") : mod && e.altKey ? "ctrl+alt+" + (e.code?.startsWith("Key") ? e.code.slice(3).toLowerCase() : k) : mod && !e.shiftKey && !e.altKey ? "ctrl+" + k : "";
  if (KEYS[name]) { e.preventDefault(); e.stopPropagation(); if (!boxed() && !e.repeat) run(KEYS[name]); return true; }
  if (mod && !e.altKey && k === "a" && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "")) { e.preventDefault(); return true; }   // not the whole window
  return false;
}
export function esc(e) {
  const used = (f) => { e.preventDefault(); e.stopPropagation(); f(); };
  if (e.key !== "Escape" || e.defaultPrevented) return;
  const typing = /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || "");
  if (S.quick) return used(() => (S.quick = null));
  if (S.menu) return used(() => (S.menu = null));
  if (asked.value) return used(() => A.shutAsk(asked.value));
  if (S.dialog) return used(() => (S.dialog.name === "move" ? shut() : (S.dialog = null)));
  // out of an agent's own chat, back to the one that leads. Nothing stops
  if (faceOf(S.chatId) !== S.chatId && !S.list && !S.wide && ((S.page === "chat" && !(S.narrow && S.right)) || (S.page === "code" && !S.hid && S.codeTab === "chat" && typing))) return used(() => A.leaveAgent(S.chatId, true));
  if (typing && S.page === "code" && S.app && !project.value.none) return used(() => A.frame()?.call("code.do", { what: "focus" }));   // from the chat beside the code back to the editor
  if (typing) return;
  if (S.list) return used(() => (S.list = false));
  if (floats(S.page)) return used(() => A.back());
  if (S.page === "chat" && chat.value?.status === "run" && !S.wide && !(S.narrow && S.right)) return used(() => A.stop(chat.value));
  if (S.page === "chat" && S.wide) return used(() => (S.wide = false));
  if (S.page === "chat" && S.narrow && S.right) return used(() => (S.right = null));
  if (S.page === "board" || S.page === "welcome") return used(() => A.back());
}
