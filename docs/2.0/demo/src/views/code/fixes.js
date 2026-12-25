// "Fix with Kural" at a problem: files that can't be read and the gas step of the sample. Gives the new text, or null when it can't. Owner: code-edit
import { files } from "../../core/store.js";
import { pytest } from "../../core/shell.js";
import { mend } from "../../core/diff.js"; import { broken, healed } from "../../core/broken.js";
import { STORY, WELD_CELL } from "../../data/files.js";
const PRE = "weld-module/weld/preflow.py";
export function fixed(path) {
  const t = files.value[path]?.text; if (t === undefined) return null;
  if (path !== PRE || !WELD_CELL[PRE] || !files.value["weld-module/tests/test_preflow.py"]) { if (!broken(path, t)) return null; const r = healed(path, files.value[path]); return r ? { text: r, say: r === files.value[path].base ? "Back to the last commit" : /\.json$/.test(path) ? "The JSON can be read again" : "The file can be read again" } : null; }
  const good = /MAX_PREFLOW_MS|def __post_init__|elapsed/.test(t) ? STORY[PRE] : WELD_CELL[PRE], max = +t.match(/MAX_PREFLOW_MS = (\d+)/)?.[1], full = max && max < 60000 ? good.replace(/(MAX_PREFLOW_MS = )\d+/, `$1${max}`) : good, soft = mend(full, t), pass = (x) => !pytest({ ...files.value, [PRE]: { text: x } }).bad.some((b) => (b.path || PRE) === PRE);
  const r = pass(soft) ? soft : pass(full) ? full : null; return r && r !== t ? { text: r, say: "The tests pass with this" } : null;
}
