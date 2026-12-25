// Breakpoints in an editor: F9, or a click at the left edge of the line numbers. They move with the lines while he types. S.code[pid].stops[path] = lines. Both editors use this. Owner: code-edit
import { monaco } from "./monaco.js"; import { code } from "../../core/store.js";
const DEBUG = /\.py$/;                                   // only what the debugger can stop in
/** path() = the file in this editor, box() = its element, zoom() = the zoom of the app */
export function dotsOf(ed, path, box, zoom) {
  const set = ed.createDecorationsCollection(), soft = ed.createDecorationsCollection(), R = (n) => new monaco.Range(n, 1, n, 1), c = () => code.value, all = () => c().stops?.[path()] || [], put = (l) => { const p = path(); if (l.length) (c().stops ||= {})[p] = l; else delete c().stops?.[p]; };
  const paint = () => { const n = ed.getModel()?.getLineCount() || 0; set.set(all().filter((l) => l <= n).map((l) => ({ range: R(l), options: { stickiness: 1, marginClassName: "k-bp", overviewRuler: { color: "#e51400", position: 1 } } }))); };
  const toggle = (n = ed.getPosition()?.lineNumber) => { if (!path() || !n || !DEBUG.test(path())) return false; put(all().includes(n) ? all().filter((x) => x !== n) : [...all(), n].sort((a, b) => a - b)); paint(); return true; };
  const edge = (e) => ([2, 3, 4].includes(e.target.type) && DEBUG.test(path()) && e.target.position && e.event.posx - box().getBoundingClientRect().left < 17 * zoom() ? e.target.position.lineNumber : 0);
  return { paint, toggle, edge, hover(e) { const n = edge(e); soft.set(n && !all().includes(n) ? [{ range: R(n), options: { marginClassName: "k-bp soft" } }] : []); }, follow() { const l = [...new Set(set.getRanges().map((r) => r.startLineNumber))]; if (all().length && l.join() !== all().join()) put(l); } };
}
