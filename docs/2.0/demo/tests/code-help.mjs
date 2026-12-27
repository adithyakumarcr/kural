// Shared helpers for the tests of the Code form (code-edit and code-side). import { start } from "./code-help.mjs"
import { createRequire } from "node:module"; const { chromium } = createRequire(import.meta.url)("playwright");
export const D = "/tmp/claude-0/s/008011010681/scratchpad/demo/", PRE = "weld-module/weld/preflow.py", LIM = "cell-api/src/limits.js", CY = "weld-module/weld/cycle.py", SIG = "weld-module/weld/signals.py";
// always: words of code that run each time the app opens, for example to have the panel open: start(html, shots, "K.S.termOpen=true")
export async function start(html, shots, always = "") {
  const b = await chromium.launch(); let bad = 0, n = 0, p; const t = {};
  t.ok = (name, v, x = "") => { n++; if (!v) { bad++; console.log("  BAD ", name, typeof x === "string" ? x.slice(0, 500) : JSON.stringify(x)?.slice(0, 500)); } };
  t.wait = (ms) => p.waitForTimeout(ms); t.shot = (s) => p.screenshot({ path: `${D}${shots}/${s}.png` }).catch(() => {}); t.ev = (f, a) => p.evaluate(f, a); t.page = () => p;
  t.open = async (w = 1440, h = 860, js = "", opt = {}) => {
    await p?.context().close(); const c = await b.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1, ...opt }); await c.grantPermissions(["clipboard-read", "clipboard-write"]).catch(() => {}); p = await c.newPage();
    p.on("pageerror", (e) => { bad++; console.log("  PAGE ERROR", e.message.slice(0, 300), (e.stack || "").split("\n").slice(1, process.env.DEEP ? 14 : 2).join("\n").slice(0, 2400)); }); p.on("console", (m) => { if (/error|warning/.test(m.type())) { bad++; console.log("  console:", m.type(), m.text().slice(0, 300)); } });
    await p.goto("file://" + D + html); await t.wait(350); await t.ev(`(async()=>{K.FAST.v=0.03;K.S.os='win';${always};${js};K.go('code')})()`); await t.wait(550);
  };
  t.text = (f) => t.ev((f) => K.S.files[K.S.projectId][f]?.text, f);
  t.C = () => t.ev(() => { const c = K.S.code[K.S.projectId]; return JSON.parse(JSON.stringify({ open: c.open, active: c.active, temp: c.temp, dirty: c.dirty, closed: c.closed, diff: c.diff, split: c.split, tab: c.tab, caret: K.S.caret, pending: Object.keys(K.S.pending) })); });
  t.focusEd = async (l, col = 1) => { const q = await p.locator(".grp .edw").first().boundingBox(); await p.mouse.click(q.x + q.width * 0.8, q.y + q.height * 0.42); await p.keyboard.press("Control+Home"); for (let i = 1; i < l; i++) await p.keyboard.press("ArrowDown"); if (col === "end") await p.keyboard.press("End"); else for (let i = 1; i < col; i++) await p.keyboard.press("ArrowRight"); };
  t.line = async (f, re) => (await t.text(f)).split("\n").findIndex((l) => re.test(l)) + 1;
  t.on = () => t.ev(() => { const a = document.activeElement; return a?.closest?.(".monaco-editor") && !a.closest(".kbx") ? "code" : a?.ariaLabel || a?.className || a?.tagName; });
  t.run = async (T, only) => { for (const [k, f] of Object.entries(T)) { if (only.length && !only.includes(k)) continue; const b0 = bad, n0 = n; try { await f(); } catch (e) { bad++; console.log("  STOPPED", e.message.slice(0, 600)); await t.shot("stopped-" + k); } console.log(`${bad === b0 ? "ok " : "BAD"} ${k}: ${n - n0} checks`); } console.log(`${n} checks, ${bad} failed`); await b.close(); process.exit(bad ? 1 : 0); };
  return t;
}
