// Small helpers of the frame's tests: CDP, the X server's keyboard and mouse, pictures.
import { execFileSync, spawn } from "node:child_process";
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export async function until(f, ms = 15000, step = 50, what = "") { const end = Date.now() + ms; for (;;) { let v; try { v = await f(); } catch {} if (v) return v; if (Date.now() > end) throw new Error(`not in ${ms} ms: ${what || f}`); await sleep(step); } }
/** One page of a running app over the DevTools protocol. */
export async function attach(port, match) {
  const t = await until(async () => (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(match), 20000, 100, `page ${match}`);
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, no) => { ws.onopen = r; ws.onerror = no; }); let n = 0; const open = new Map(), ears = [];
  ws.onmessage = (e) => { const m = JSON.parse(e.data); if (m.id) { const f = open.get(m.id); open.delete(m.id); f?.(m); } else ears.forEach((f) => f(m)); };
  const send = (method, params = {}) => new Promise((done, no) => { const id = ++n; open.set(id, (m) => (m.error ? no(new Error(`${method}: ${m.error.message}`)) : done(m.result))); ws.send(JSON.stringify({ id, method, params })); });
  const js = async (expression) => { const r = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text); return r.result.value; };
  return { url: t.url, title: t.title, id: t.id, send, js, on: (f) => ears.push(f), close: () => ws.close(), ws };
}
export const x = (display) => {
  const env = { ...process.env, DISPLAY: display }, run = (cmd, ...a) => execFileSync(cmd, a.map(String), { env, encoding: "utf8" }).trim(), xd = (...a) => run("xdotool", ...a);
  return { env, run, xd, click: (px, py, b = 1) => xd("mousemove", px, py, "click", b), key: (...k) => xd("key", "--clearmodifiers", ...k), type: (t) => xd("type", "--delay", "15", t), shot: (f) => run("scrot", "-o", f),
    windows: () => { try { return xd("search", "--onlyvisible", "--name", ".").split("\n").filter(Boolean); } catch { return []; } } };
};
/** Records some points of the screen, 60 times a second, and gives the colours of every picture: [[r,g,b], ...] per picture. */
export function watch(display, points, size = "1600x1000") {
  const crops = points.map((p, i) => `[s${i}]crop=2:2:${p[0]}:${p[1]}[c${i}]`), split = `[0:v]split=${points.length}${points.map((_, i) => `[s${i}]`).join("")}`;
  const filter = points.length > 1 ? `${split};${crops.join(";")};${points.map((_, i) => `[c${i}]`).join("")}hstack=inputs=${points.length}[o]` : `[0:v]crop=2:2:${points[0][0]}:${points[0][1]}[o]`;
  const p = spawn("ffmpeg", ["-loglevel", "error", "-f", "x11grab", "-draw_mouse", "0", "-framerate", "60", "-video_size", size, "-i", display, "-filter_complex", filter, "-map", "[o]", "-f", "rawvideo", "-pix_fmt", "rgb24", "-"], { stdio: ["pipe", "pipe", "inherit"] });
  const parts = []; p.stdout.on("data", (d) => parts.push(d)); const w = points.length * 2, len = w * 2 * 3;
  return async () => { p.stdin.write("q"); await new Promise((r) => p.on("close", r)); const b = Buffer.concat(parts), out = []; for (let f = 0; f + len <= b.length; f += len) out.push(points.map((_, i) => [b[f + i * 6], b[f + i * 6 + 1], b[f + i * 6 + 2]])); return out; };
}
export const near = (a, b, d = 6) => a.every((v, i) => Math.abs(v - b[i]) <= d);
/** On Wayland nobody outside can count windows: the visible ones of the app, asked in its main process (started with --inspect=<port>). VS Code's
    message boxes belong to the toolkit and are not in it. */
export const inside = (port) => () => { try { return JSON.parse(execFileSync(process.execPath, [import.meta.filename, String(port)], { encoding: "utf8", timeout: 5000 })); } catch { return []; } };
if (process.argv[1] === import.meta.filename) {
  const p = await attach(process.argv[2], () => true); console.log(await p.js("JSON.stringify(process.getBuiltinModule('module').createRequire('/x')('electron').BaseWindow.getAllWindows().filter(w=>w.isVisible()).map(w=>w.id))")); process.exit();
}
