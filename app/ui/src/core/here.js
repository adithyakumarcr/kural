// Code: the file he has open goes along with what he writes or says, unless he took it off or a chip of his stands for it.
import { S } from "./store.js";
const covers = (x, h) => { const d = x.data?.path ? x.data : x; return d.path === h.path && (!d.from || (!!h.from && d.from <= h.from && (d.to || d.from) >= h.to)); };
export function openFileOf(c) { const e = S.editor[c.project || S.projectId]; return e && !e.left && !c.draft.chips.some((x) => covers(x, e.chip)) ? e.chip : null; }
