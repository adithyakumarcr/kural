// The helper of the editor (it compares texts and collects words). Normally it runs in a web worker. A preview panel that shows this page in a frame
// may forbid workers, and Monaco then writes a warning. So: in a frame the same code runs in the page from the start; elsewhere one test tells if a worker can start.
import EditorWorker from "monaco-editor/editor/editor.worker.js?worker&inline";
import { WebWorkerServer } from "monaco-editor/base/common/worker/webWorker.js";
import { EditorWorker as Helper } from "monaco-editor/editor/common/services/editorWebWorker.js";
const copy = (m) => { try { return structuredClone(m); } catch { return m; } };
/** Looks like a Worker from the outside, but the work is done here, after the current task. */
function inPage() {
  let on = true; const me = { onmessage: null, onmessageerror: null, addEventListener() {}, removeEventListener() {}, terminate() { on = false; } };
  const server = new WebWorkerServer((m) => { const data = copy(m); setTimeout(() => on && me.onmessage?.({ data })); }, () => new Helper(null));
  me.postMessage = (m) => { const data = copy(m); setTimeout(() => on && server.onmessage(data)); }; return me;
}
const framed = () => { try { return self !== self.top; } catch { return true; } };
let test, spare = null;
const able = () => (test ||= framed() ? Promise.resolve(false) : new Promise((done) => {
  let w; const end = (v) => { clearTimeout(t); if (w) w.onmessage = w.onerror = null; if (v) spare = w; else try { w?.terminate(); } catch {} done(v); }, t = setTimeout(() => end(false), 5000);
  try { w = new EditorWorker(); w.onerror = (e) => { e.preventDefault?.(); end(false); }; w.onmessage = () => end(true); w.postMessage("hello"); w.postMessage({ vsWorker: 1, req: "0", channel: "default", method: "$ping", args: [], type: 0 }); } catch { end(false); }
}));
self.MonacoEnvironment = { getWorker: async () => { if (!(await able())) return inPage(); const w = spare || new EditorWorker(); spare = null; return w; } };
