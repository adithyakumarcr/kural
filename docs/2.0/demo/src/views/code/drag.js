// A file or a folder from the Explorer (or a changed file) dragged into the chat becomes a chip there. Works for every chat box on the page. Owner: code-side
import * as A from "../../core/actions.js"; import { base, files } from "../../core/store.js";
let path = "", zone = null; export const dragging = () => path; const at = (e) => (path ? e.target.closest?.(".aux, .chat, [data-drop]") : null), light = (z) => { if (zone === z) return; zone?.removeAttribute("data-over"); zone = z; zone?.setAttribute("data-over", ""); };
export function dragStart(e, p) { path = p; e.dataTransfer.effectAllowed = "all"; e.dataTransfer.setData("text/plain", p); }
export function dragEnd() { path = ""; light(null); }
addEventListener("dragover", (e) => { const z = at(e); light(z); if (z) { e.preventDefault(); e.stopPropagation(); e.dataTransfer.dropEffect = "copy"; } }, true);
addEventListener("drop", (e) => { const z = at(e); if (!z) return; e.preventDefault(); e.stopPropagation(); const p = path; dragEnd(); A.addPath ? A.addPath(p) : A.addChip({ k: files.value[p] ? "file" : "folder", t: base(p), path: p }); }, true);
