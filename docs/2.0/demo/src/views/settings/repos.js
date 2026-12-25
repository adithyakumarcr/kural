// Repos into a project that is already there: a folder of this computer, a clone, another project as context. Owner: settings
import { S } from "../../core/store.js";
import { SKIP, BIN, sleep, toast } from "../../core/actions.js";
const base = (t) => ({ text: t, base: t }), of = (pid) => S.projects.find((p) => p.id === pid);
// the few repos of this demo that a clone finds. Every other address gives a repo with a README
const KNOWN = {
  "weld-docs": { kind: "Manuals and notes", access: "context", files: { "README.md": "# weld-docs\n\nNotes for everybody who works on the weld cell.\n\n- `gas.md`: which gas for which job\n", "gas.md": "# Shielding gas\n\n| Job | Gas | Flow |\n|---|---|---|\n| Steel, 3 mm | M21 | 12 l/min |\n| Aluminium, 3 mm | Argon | 15 l/min |\n\nLet the gas flow for half a second before the arc starts.\n" } },
  "cell-sim": { kind: "Python simulator", access: "edit", files: { "README.md": "# cell-sim\n\nA pretend weld cell, to test without a robot.\n\n    python -m cell_sim\n", "cell_sim/__main__.py": "from .cell import Cell\n\ncell = Cell()\ncell.start()\n", "cell_sim/cell.py": "class Cell:\n    \"\"\"Answers like the real cell, only slower.\"\"\"\n\n    def __init__(self) -> None:\n        self.running = False\n\n    def start(self) -> None:\n        self.running = True\n        print(\"cell is running\")\n" } },
};
export const repoName = (u) => u.trim().replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/\.git$/i, "").split(/[/:]/).pop().replace(/[^\w.-]/g, "-");
export const goodAddress = (u) => /^(git@[\w.-]+:\S+|(https?|ssh|git):\/\/[^\s/]+\/\S+|[\w-]+(\.[\w-]+)+\/\S+)$/.test(u.trim());
export async function cloneInto(pid, address, onProgress = () => {}) {
  if (!goodAddress(address)) return { error: "address" }; const id = repoName(address), p = of(pid); if (!p || !id) return { error: "address" }; if (p.repos.some((r) => r.id === id)) return { error: "there", id };
  for (let i = 0; i <= 100; i += 10) { onProgress(i); await sleep(160); if (i === 20 && /private/i.test(address)) return { error: "key", id }; }
  if (!S.projects.includes(p)) return { error: "gone" }; const k = KNOWN[id] || { kind: "Cloned just now", access: "edit", files: { "README.md": `# ${id}\n` } }; S.files[pid] ||= {}; for (const f in k.files) S.files[pid][`${id}/${f}`] = base(k.files[f]); p.repos.push({ id, kind: k.kind, access: k.access }); return { ok: true, id };
}
export async function addFolderTo(pid, list) {   // list: files of <input webkitdirectory>
  const all = [...list].filter((f) => !SKIP.test(f.webkitRelativePath || f.name)), id = (all[0]?.webkitRelativePath || "folder").split("/")[0], p = of(pid), out = {}; if (!all.length) return { error: "empty" }; if (p.repos.some((r) => r.id === id)) return { error: "there", id };
  for (const f of all.filter((f) => !BIN.test(f.name) && f.size < 400000).slice(0, 1500)) { const t = await f.text(); if (!t.includes("\u0000")) out[f.webkitRelativePath || `${id}/${f.name}`] = base(t); } if (!Object.keys(out).length) return { error: "empty" };
  S.files[pid] ||= {}; Object.assign(S.files[pid], out); p.repos.push({ id, kind: "Your folder", access: "edit" }); return { ok: true, id };
}
// out of the project. The files stay on the computer, so here they only leave the project, and Undo brings all of it back
export function takeRepo(pid, r) {
  const p = of(pid), i = p.repos.indexOf(r); if (i < 0) return; const mine = (k) => k.startsWith(r.id + "/"), all = S.files[pid], files = {}, pend = {}, c = S.code[pid], was = c && { open: [...c.open], active: c.active };
  for (const k of Object.keys(all).filter(mine)) { files[k] = all[k]; delete all[k]; if (S.pending[k]) { pend[k] = S.pending[k]; delete S.pending[k]; } } if (c) { c.open = c.open.filter((k) => !mine(k)); if (mine(c.active || "")) c.active = c.open[0] || ""; } p.repos.splice(i, 1);
  toast(`${r.id} is removed from this project`, () => { if (p.repos.some((x) => x.id === r.id)) return; p.repos.splice(Math.min(i, p.repos.length), 0, r); Object.assign(all, files); Object.assign(S.pending, pend); if (was) { c.open = [...new Set([...was.open, ...c.open])]; c.active ||= was.active; } });
}
export function share(pid, other, on) { const p = of(pid); p.shared ||= []; if (on && !p.shared.includes(other)) p.shared.push(other); if (!on) p.shared = p.shared.filter((x) => x !== other); }
