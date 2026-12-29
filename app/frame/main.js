// Kural's frame: started by VS Code's main process (platform/kural/electron-main/kural.ts) in place of its first window.
// One OS window with Kural's page, one workbench per project, the preview, and the host as a process of its own.
const path = require("path"), fs = require("fs");
const TYPES = { html: "text/html; charset=utf-8", js: "text/javascript", mjs: "text/javascript", css: "text/css", svg: "image/svg+xml", png: "image/png", woff2: "font/woff2", json: "application/json", wasm: "application/wasm" };

/** vs: what VS Code gives the frame, see platform/kural/electron-main/kural.ts */
async function start(vs) {
  const electron = require("electron"), { app: eapp, dialog, shell, clipboard, Notification, session, screen } = electron, { FrameWindow } = require("./window"), { FRAME, KEYS, check } = require("../protocol/messages.mjs"), { toCode, zoomKey, keyName: named, walk } = require("./keys"), theme = require("./theme"), hang = require("./hang");
  if (globalThis.kuralThreads) delete process.env.UV_THREADPOOL_SIZE;               // more file threads are for this process (main.ts), not for what he starts in a terminal
  const { log } = vs, mac = process.platform === "darwin"; fs.mkdirSync(vs.data, { recursive: true, mode: 0o700 });

  let pageUp = false, stopped = false;                                                 // stopped: the small page that stands there when Kural's own stops again and again
  // What went wrong here and in the page goes into Kural's log. VS Code has listeners of its own for the same, this only writes down what is Kural's
  const wrong = require("./errors")({ data: vs.data, log }), mine = (e) => { if (String(e?.stack).includes(vs.app)) wrong("frame", e.stack); }; for (const n of ["uncaughtException", "unhandledRejection"]) process.on(n, mine);
  if (vs.packed && require("./fresh")({ user: eapp.getPath("userData"), data: vs.data, app: vs.app })) log("another build than last time: the built-in extensions are read anew");
  require("./shortcut")({ shell, packed: vs.packed, app: vs.app, log });      // Windows

  // ---------- the window, where it was
  const file = path.join(vs.data, "window.json"); let last = {}; try { last = JSON.parse(fs.readFileSync(file, "utf8")); } catch {}
  const bounds = require("./place")(last.bounds, screen.getAllDisplays().map((d) => d.workArea));
  const test = !vs.packed && process.env.KURAL_TEST_UI, plain = test === "plain", testUi = !plain && test, icon = [path.join(vs.app, "../../resources/linux/code.png"), path.join(vs.app, "../assets/kural.png")].find((f) => fs.existsSync(f));
  const pageSession = session.fromPartition("persist:kural-page"); let talk = null;       // the microphone: mic.js decides, and only while voice is on
  pageSession.setPermissionRequestHandler((w, p, cb, d) => { if (p !== "media" || !talk?.asks(w, d)) return cb(p === "clipboard-sanitized-write"); talk.may().then((how) => cb(!/^(denied|restricted)$/.test(how) && talk.asks(w, d))); }); pageSession.setPermissionCheckHandler((w, p, o, d) => p === "clipboard-sanitized-write" || p === "local-fonts" || (p === "media" && !!talk?.has(w, o, d)));
  const ui = path.join(vs.app, "ui/dist"), built = !plain && fs.existsSync(path.join(ui, "index.html"));
  pageSession.protocol.handle("kural", async (req) => {                             // kural://app/... = the files of the page and nothing else
    const u = new URL(req.url), p = decodeURIComponent(u.pathname), own = p === "/stopped.html", root = own ? __dirname : built ? ui : vs.app, f = path.join(root, p === "/" ? "index.html" : p); if (u.host !== "app" || !f.startsWith(root + path.sep) || (!built && !own && !/^\/(frame\/plain\.html|protocol\/)/.test(p))) return new Response("", { status: 404 });
    try { return new Response(await fs.promises.readFile(f), { headers: { "content-type": TYPES[path.extname(f).slice(1)] || "application/octet-stream", "content-security-policy": "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'" } }); } catch { return new Response("", { status: 404 }); }
  });
  // The zoom of the whole window, as VS Code counts it (1.2 ^ level). Kept here too, so the next start is drawn in its size from the first picture
  const levelOf = (n) => Math.min(5, Math.max(-3, Math.round((+n || 0) * 2) / 2)); let level = levelOf(last.zoom);
  const settings = path.join(eapp.getPath("userData"), "User/settings.json");
  const url = testUi || (built ? "kural://app/" : "kural://app/frame/plain.html");
  const frame = new FrameWindow(electron, { bounds, bg: last.bg, icon, title: "Kural 2", pagePreferences: { session: pageSession, preload: path.join(__dirname, "preload.js"), zoomFactor: 1.2 ** level, autoplayPolicy: "no-user-gesture-required" /* Kural answers aloud long after his last click */ } }), { win, wc } = frame;
  frame.setZoom(1.2 ** level); wc.on("dom-ready", () => wc.setZoomFactor(frame.zoom)); wc.on("page-title-updated", (_, t) => !win.isDestroyed() && /Kural/.test(t) && win.setTitle(t));      // "<project> - Kural 2"
  // What asks for something before the page listens (the folder of the command line) waits for it. States are sent again anyway
  const waiting = [], emit = (name, args) => { if (wc.isDestroyed()) return; if (!pageUp && (name === "open.ask" || name === "notify.click")) waiting.push([name, args]); else wc.send("kural:event", name, args); };
  const asks = require("./ask")({ emit, up: () => pageUp });
  talk = require("./mic")({ page: wc, mac, system: electron.systemPreferences, origin: testUi ? new URL(testUi).origin : "kural://app", emit });
  const remember = () => { if (win.isDestroyed()) return; last.bounds = win.getNormalBounds(); last.max = win.isMaximized(); try { fs.writeFileSync(file, JSON.stringify(last)); } catch {} };
  const tellWin = () => { if (win.isDestroyed()) return; const [w, h] = win.getContentSize(); emit("win.state", { focused: win.isFocused(), max: win.isMaximized(), full: win.isFullScreen(), w, h }); };
  for (const e of ["focus", "blur", "maximize", "unmaximize", "enter-full-screen", "leave-full-screen"]) win.on(e, tellWin); frame.on("size", tellWin); let later = 0; for (const e of ["resize", "move", "maximize", "unmaximize"]) win.on(e, () => { clearTimeout(later); later = setTimeout(remember, 400); });
  const openUrl = (u) => { try { if (/^https?:$/.test(new URL(u).protocol)) { shell.openExternal(u); return true; } } catch {} return false; };

  // Kural's own keys never reach the workbench or the preview
  const keyName = (i) => named(i, mac);
  let first = false;                                                                  // the last key was Ctrl+K: Ctrl+K Ctrl+0 folds everything
  const zooms = (e, i) => {
    const name = zoomKey(i, mac), second = first; if (i.type === "keyDown" && !/^(Control|Meta)$/.test(i.key)) first = keyName(i) === "ctrl+k";
    if (!name || (second && name === "zoomReset")) return false; e.preventDefault(); if (i.type === "keyDown") emit("key", { name }); return true;    // held down it goes on
  };
  let pressed = -Infinity, step = walk();                                                          // his last key outside the page
  const keys = (c, code, ours) => c.on("before-input-event", (e, i) => { if (ours?.(i)) return; const walks = step.code(i); if (i.type === "keyDown") pressed = performance.now(); if (talk.key(e, i) || zooms(e, i)) return; const k = keyName(i), name = code ? (walks || !k.endsWith("tab")) && KEYS[k] : KEYS[k], quit = k === "ctrl+q"; if ((!name || name.startsWith("zoom")) && !quit) return; e.preventDefault(); if (i.type !== "keyDown" || i.isAutoRepeat) return; if (quit) win.close(); else emit("key", { name }); });      // Ctrl+Q (Cmd+Q) is VS Code's own, and only a workbench would hear it. Ctrl+Tab stays with a workbench (the files he had last), but for a walk through the projects
  wc.on("before-input-event", (e, i) => { step.page(i); if (keyName(i) !== "ctrl+q") return; e.preventDefault(); if (i.type === "keyDown" && !i.isAutoRepeat) win.close(); });      // the page handles its other keys itself

  // The menu bar of a Mac (menu.js): there before VS Code makes its own, and again whenever it does or a workbench comes to the front or leaves it
  const menu = (theirs) => (mac ? require("./menu").build(electron, { theirs, code: !!electron.BrowserWindow.getFocusedWindow(), app: eapp.name, quit: () => win.close(), does: (name) => { frame.front(); emit("key", { name }); } }) : theirs), bars = [];
  const bar = () => { if (mac) { electron.Menu.setApplicationMenu(bars[bars.push(menu(null)) - 1]); bars.splice(0, bars.length - 2); } }; bar();      // (the one before must live until this one is up)

  // F11 on every page. Beside the code it is VS Code's: while he debugs it is Step Into there
  const f11 = (e, i) => { if (mac || i.key !== "F11" || i.control || i.alt || i.shift || i.meta) return false; e.preventDefault(); if (i.type === "keyDown" && !i.isAutoRepeat) calls["win.do"]({ what: "full" }); return true; };
  // The chat beside the code has the keyboard: VS Code's shortcuts go to the workbench (keys.js)
  wc.on("before-input-event", (e, i) => {
    const p = projects.get(onScreen), v = p?.f?.view; if (!v || p.state !== "ready" || frame.lifted || !frame.isShown(v)) return void f11(e, i); if (e.defaultPrevented || zoomKey(i, mac) || KEYS[keyName(i)] || keyName(i) === "ctrl+q") return;
    const k = toCode(i, mac); if (!k) return; e.preventDefault(); if (i.type !== "keyDown" || i.isAutoRepeat) return;
    // Nothing in the workbench may hold the keyboard when the key comes: with an editor active Ctrl+Shift+K would delete a line of his code (VS Code can
    // believe that an editor has it although the page does). The keyboard follows when something there takes it (the palette, the search)
    const js = (t) => v.webContents.executeJavaScript(t, true).catch(() => false);
    js("window.kuralHad=document.activeElement;kuralHad?.blur();0").then(() => { for (const type of ["rawKeyDown", "keyUp"]) v.webContents.sendInputEvent({ type, keyCode: k.keyCode, modifiers: k.modifiers });
      return js(`new Promise(r=>{const t=Date.now(),D=document,f=()=>{const a=D.activeElement;if(a&&a!==D.body${k.into ? `&&a.closest("${k.into}")` : ""})return r(true);if(Date.now()-t<300)return setTimeout(f,10);if(a===D.body)kuralHad?.focus();r(false)};f()})`); }).then((moved) => { if ((moved || k.goes) && onScreen === p.id) { room(p); if (wc.isFocused()) frame.keyboard(v); } });
  });

  // ---------- the projects' workbenches
  const projects = new Map(), write = require("./paths")(); let opening = null, chain = Promise.resolve(), onScreen = "";       // onScreen: the project whose Code he looks at, "" in Chat
  // The page's own fonts, for the editor and VS Code's interface too: they are not installed on the system
  const fonts = () => { try { const dir = path.join(ui, "assets"); return fs.readdirSync(dir).filter((n) => n.endsWith(".css")).flatMap((n) => [...fs.readFileSync(path.join(dir, n), "utf8").matchAll(/@font-face\s*\{([^}]*)\}/g)]).map(([, t]) => { const v = (k) => new RegExp(`(?:^|;)\\s*${k}:([^;]*)`).exec(t)?.[1].trim() || ""; return { family: v("font-family").replace(/["']/g, ""), path: path.join(dir, path.basename(/url\(["']?([^)"']+)/.exec(t)?.[1] || "")), weight: v("font-weight") || "400", range: v("unicode-range") }; }).filter((x) => x.path.endsWith(".woff2")); } catch { return []; } };
  const layout = (p) => { if (p.f && p.layout) emit("code.layout", { project: p.id, ...p.layout }); if (p.f && p.bar) emit("code.bar", { project: p.id, ...p.bar }); };
  // The bar at the foot goes on under the chat to the end of the window (bar.js): how long the whole row is, less what the page needs there for itself
  let foot = null, said = ["", ""]; const rows = () => { const z = 1.2 ** level; for (const p of projects.values()) if (p.f && p.rect && p.foot) { p.foot.words(...said); p.foot.row(foot === null || !frame.size ? 0 : (frame.size[0] - Math.round(p.rect.x * z)) / z - foot); middle(p); } };
  // where the middle of the window is, seen from the editor, and how high the search box stands: its small boxes and messages are there too
  const middle = (p, again) => { if (!frame.size || !p.rect || !p.f || p.f.wc.isDestroyed()) return; const w = frame.size[0] / 1.2 ** level, m = [w / 2 - p.rect.x, Math.max(48, w * 0.14) - p.rect.y /* as high as the search box, core/QuickBox.vue */].map(Math.round); if (`${m}` !== p.middle || again) { p.middle = `${m}`; p.f.wc.send("vscode:kuralMiddle", ...m); } }; frame.on("size", rows);
  // Something of the editor was asked for while the chat covers nearly all of it: the page makes room (code.room). A part that was "closed" where nobody could see it was meant to be seen
  const room = (p) => { if (p && onScreen === p.id && p.state === "ready") emit("code.room", { project: p.id }); };
  const parts = (p, was) => { const w = p.rect?.w ?? 1000; if (onScreen !== p.id || p.state !== "ready" || w >= 480) return; for (const [k, seen] of [["side", 168], ["panel", 340]]) { if (p.layout[k] && !was[k]) emit("code.room", { project: p.id, part: true }); else if (was[k] && !p.layout[k] && w < seen) p.f?.wc.send("vscode:kuralDo", k); } };
  // The keyboard comes back into an editor (from the chat, the terminal, the Explorer), or he clicks where the cursor already is: VS Code tells an extension
  // neither, and Tab completion has to look at that place (bridge/tab.js). Only when an editor of a file really has the keyboard, not the search in it or the side bar
  const WRITES = '!!document.activeElement?.matches(".editor-group-container .monaco-editor :is(.native-edit-context,textarea.inputarea)")';
  const here = (f) => { const p = projects.get(onScreen); if (p?.f !== f || p.state !== "ready" || f.dead) return; f.wc.executeJavaScript(WRITES).then((yes) => { if (yes === true && !f.dead && !f.wc.isDestroyed()) f.wc.send("vscode:runAction", { id: "kuralBridge.here", from: "menu" }); }, () => {}); };
  frame.on("view-focus", (v) => { const f = projects.get(onScreen)?.f; if (f?.view === v) here(f); });
  const left = () => { const p = projects.get(onScreen); if (p) p.seen = Date.now(); };
  const byFile = (f) => [...projects.values()].find((p) => write.same(p.file, f)), state = (p, s, ms) => { p.state = s; p.up = s === "ready" ? Date.now() : 0; emit("code.state", { project: p.id, state: s, ...(ms ? { ms: Math.round(ms) } : {}) }); };
  const V = require("./facade")(electron, frame, {
    gone(f) { const p = projects.get(f.project); if (p?.f === f) { p.f = null; p.died?.(); if (f.quiet) p.state = ""; else state(p, "gone"); } },       // quiet: Kural closed it, the page has nothing to say about it
    wanted(f) { if (f.busy) return; const p = projects.get(f.project); if (!p || ending) return; frame.front(); if (onScreen !== p.id) emit("notify.click", { project: p.id }); },     // something in it asks to be seen: the page goes there
    focused: (on) => on || bar(), log,
  });
  const close = async (f) => { f.quiet = true; const ok = await hang.until(f, vs.close(f.id), log); if (!ok) f.quiet = false; return ok; };
  // His answer in Manage project is the only one. VS Code trusts a project when it trusts all of it, also the workspace file: that one is Kural's own
  // and goes with the rest, so a folder that is trusted elsewhere changes nothing here
  // ok: all he said yes to, not only what the file names now: a folder he just added gets into the file a moment later, and joins trusted
  async function trusting(p, again = true) {
    let folders = []; try { folders = JSON.parse(fs.readFileSync(p.file, "utf8")).folders.map((x) => path.resolve(path.dirname(p.file), x.path)); } catch {}
    const ok = write.once((p.trust || []).map((x) => path.resolve(x))), no = folders.filter((x) => !write.has(ok, x)), back = (p.trusted || []).some((x) => write.has(no, x)); p.trusted = ok;
    await vs.trust(...(no.length ? [ok, [p.file, ...no]] : [[p.file, ...ok], []]).map((l) => l.map(write.theirs))); if (back && p.f && !p.f.dead) p.f.wc.send("vscode:kuralDo", "untrust");
    if (no.length && again) setTimeout(() => { if (projects.get(p.id) === p && p.f && !p.f.dead) trusting(p, false).catch(() => {}); }, 1500);      // a folder he took out leaves the file a moment after his answer
  }
  function starts(p) {
    return (p.starting ||= new Promise((done) => { chain = chain.then(() => new Promise((made) => { p.made = made; run(p).finally(() => { made(); done(); }); })); }));      // one after the other, until its view is made: from then on none waits for another (a folder on a drive that is gone)
  }
  /** It comes on the screen for the first time. It takes the keyboard, as he asked for the editor; not when he has begun to write in the page meanwhile: the rest of his sentence would go into a file. */
  const writes = require("./writes")(frame.wc); async function enter(p) { const f = p.f, busy = await writes(p.asked || 0); if (p.f === f && !f.dead && onScreen === p.id) return V.show(f, { focus: !busy }); }
  async function run(p) {
    const from = performance.now(); state(p, "starting"); opening = p; watch(p); let late = 0;
    try {
      // The workspace file is Kural's own. Of the folders only those he said yes to; with the others VS Code opens in its Restricted Mode
      await trusting(p);
      try { theme.zoom(settings, level); } catch (e) { log(`zoom: ${e.message}`); }
      try { p.worn = last.dark === undefined || !theme.prepare(settings, last.dark, electron.nativeTheme.shouldUseDarkColors); } catch (e) { p.worn = true; log(`theme: ${e.message}`); }
      // VS Code waits for ever for a workbench that dies while it starts, and the next project waits behind it
      const ready = vs.open(p.file).then(() => "ready"), how = await Promise.race([ready, new Promise((r) => { p.died = () => r("gone"); late = setTimeout(r, 60000, "late"); })]); ready.catch(() => {});
      if (p.f) p.f.busy = false; if (how === "late") { log(`code ${p.id}: not ready after a minute`); if (p.f) V.kill(p.f); else state(p, "gone"); } else if (p.f) { const ms = performance.now() - from; p.up = Date.now(); await p.drawn; if (p.f) { state(p, "ready", ms); if (onScreen === p.id && !frame.isShown(p.f.view)) enter(p); } } else if (p.state !== "gone") state(p, "gone");
    } catch (e) { log(`code ${p.id}: ${e.stack}`); if (p.f) V.kill(p.f); else state(p, "gone"); } finally { clearTimeout(late); if (opening === p) opening = null; p.starting = p.died = null; }
  }
  // A project that was removed from Kural: its file is gone. Its workbench goes too, and asks about unsaved text first
  function watch(p) {
    if (p.watch) return; let soon = 0; const look = () => { clearTimeout(soon); soon = setTimeout(async () => { if (fs.existsSync(p.file)) return; p.watch?.close(); p.watch = null; const f = p.f; if (f && !f.dead && !ending) { if (vs.isDirty(f.id)) frame.front(); if (!(await close(f))) return; } projects.delete(p.id); if (onScreen === p.id) { onScreen = ""; V.hide(); } }, 500); };
    try { p.watch = fs.watch(path.dirname(p.file), look); p.watch.on("error", look); } catch {}
  }
  // Many workbenches cost a lot of memory: more than three, and one he didn't look at for half an hour goes, and after two hours all but the last one he left, when nothing is unsaved and nothing runs in it
  const IDLE = (!vs.packed && +process.env.KURAL_TEST_IDLE) || 30 * 60000, spare = require("./spare"); let asking = false;
  setInterval(async () => { if (!asking) { asking = true; await rest().catch((e) => log(`hidden projects: ${e.message}`)); asking = false; } }, Math.min(60000, IDLE));
  async function rest() {
    if (ending || opening || [...projects.values()].some((p) => p.starting)) return; const all = [...projects.values()].filter((p) => p.f), old = all.filter((p) => p.id !== onScreen && p.state === "ready" && Date.now() - (p.seen || 0) > IDLE).sort((x, y) => x.seen - y.seen);
    let n = all.length; for (const p of old) { if (!spare(p, n, all.some((x) => x.id === onScreen), IDLE)) break; const f = p.f; if (vs.isDirty(f.id) || (await spare.busy(f.wc)) || vs.isDirty(f.id) || p.id === onScreen || Date.now() - (p.seen || 0) < IDLE || ending || f.dead) continue; log(`code ${p.id}: closed, not used for a while`); if (await close(f)) n--; if (onScreen === p.id && !p.f) starts(p); }
  }
  const api = {
    menu,
    createWindow(options, dev) {
      if (dev) return undefined; const p = opening; if (!p) throw new Error("Kural: a workbench without a project"); const f = V.create(options); f.project = p.id; f.name = path.basename(p.file, ".code-workspace"); f.busy = true; p.f = f; opening = null; p.made(); keys(f.wc, true); f.wc.on("input-event", (_, i) => { if (i.type === "mouseUp" && i.button === "left") here(f); }); f.wc.on("dom-ready", () => f.wc.setZoomLevel(level)); f.wc.ipc.handle("vscode:kuralFonts", fonts); asks.attach(f.wc, p.id); f.wc.ipc.on("vscode:kuralMiddle", () => middle(p, true)); f.wc.ipc.on("vscode:kuralTrust", () => emit("trust.ask", { project: p.id })); require("./narrow")(f.wc, p.id, () => room(p)); p.foot = require("./bar")(f.wc, (b) => { p.bar = b; layout(p); }, () => emit("code.limits", {})); rows(); f.wc.ipc.on("vscode:kuralLayout", (_, l) => { const was = p.layout; p.layout = { side: !!l?.side, panel: !!l?.panel }; layout(p); if (was) parts(p, was); });
      frame.place(f.view, p.rect); const shown = () => { if (onScreen === p.id && p.f === f && !f.dead) return enter(p); }; if (!p.worn && last.bg) f.view.setBackgroundColor(last.bg); /* it is seen until the first picture is drawn */ p.drawn = theme.open(f.wc, p.worn ? undefined : last.dark, shown, () => p.up || 0).catch((e) => { log(`theme: ${e.stack}`); return shown(); }); return f.window;
    },
    mayOpen({ folders, workspaces, files, dev }) {
      [folders, workspaces, files] = [folders, workspaces, files].map((l) => l.map(write.ours));
      log(`asked to open: ${folders.length} folders, ${files.length} files, ${workspaces.length} workspaces`);
      if (dev || (opening && workspaces.some((w) => byFile(w) === opening))) return true;
      // Started with several folders: VS Code makes a workspace file of its own for them. The folders are what he chose
      if (!workspaces.some(byFile)) workspaces = workspaces.filter((w) => { try { const all = JSON.parse(fs.readFileSync(w, "utf8")).folders.map((x) => write.ours(path.resolve(path.dirname(w), x.path))); folders = write.once([...folders, ...all]); return !all.length; } catch { return true; } });
      const p = workspaces.map(byFile).find(Boolean); if (p) { if (onScreen === p.id) starts(p); else emit("notify.click", { project: p.id }); }           // after a crash of its page, or from the list of recent folders
      else if (folders.length || files.length || workspaces.length) Promise.all([folders, files, workspaces].map((l) => write.split(l))).then(([d, f, w]) => { const missing = [d, f, w].flatMap((x) => x.missing); emit("open.ask", { folders: d.there, files: f.there, workspaces: w.there, ...(missing.length ? { missing } : {}) }); });
      frame.front(); return false;
    },
  };

  // ---------- the host and the page
  let ending = false, gone = false, host = null, hostState = null;
  const line = () => { const port = pageUp && host?.port(); if (port) wc.postMessage("kural:port", null, [port]); };       // a new line after every load of the page and every start of the host
  // The pages of the AIs (docs/2.0/browser.md): in the same place as the preview, one at a time. Both share a session, so guard() comes after the preview made it its own
  const looks = { emit, keys: (c, ours) => { keys(c, false, ours); c.on("before-input-event", (e, i) => ours?.(i) || design.key(c, e, i) || f11(e, i)); }, openUrl }, pages = require("./page")(electron, frame, { ...looks, log, leave: (c) => design.leave(c), far: (!vs.packed && process.env.KURAL_TEST_FAR || "").split(",").filter(Boolean) /* made-up websites of a test */ });
  host = require("./host")(electron, { app: vs.app, data: vs.data, log, onReady: line, onPages: (port) => pages.line(port), onState: (ok, t, slow) => { hostState = { ok, ...(t ? { t } : {}), ...(slow ? { slow } : {}) }; emit("host.state", hostState); }, onWorking: (died) => working(died), onClose: () => { if (win.isDestroyed() || away) return; /* hidden until the chats are done: then it closes anyway */ frame.front(); win.close(); } });

  // ---------- what the page may ask for (FRAME in the protocol)
  const preview = require("./preview")(electron, frame, { ...looks, keys: (c) => { looks.keys(c); pages.guard(c.session); } }), notes = require("./notes")({ Notification, app: eapp, icon, log, mac }); preview.zoom(level);
  const design = require("./design")(frame, { wc: () => (pages.on ? pages.mine : preview.mine), take: () => pages.take(), emit, log });
  const calls = {
    "win.do": ({ what }) => { if (what === "min") win.minimize(); else if (what === "max") win.isMaximized() ? win.unmaximize() : win.maximize(); else if (what === "full") win.setFullScreen(!win.isFullScreen()); else win.close(); },
    "win.close": ({ how }) => asked?.done(how),
    "win.zoom": ({ level: n, bar: h }) => {
      level = levelOf(n); if (last.zoom !== level) { last.zoom = level; remember(); }
      frame.setZoom(1.2 ** level, h || undefined); preview.zoom(level); pages.zoom(); for (const f of V.all.values()) if (!f.dead) f.wc.setZoomLevel(level); rows();
      try { theme.zoom(settings, level); } catch (e) { log(`zoom: ${e.message}`); }          // VS Code follows it, also for its menus
    },
    "win.theme": ({ bg, dark }) => { win.setBackgroundColor(bg); last.bg = bg; last.dark = dark; remember(); },
    "code.trust": async ({ project, trust }) => { const p = projects.get(project); if (!p?.f || p.f.dead) return; p.trust = trust; await trusting(p); },
    "code.show": async ({ project, file: f, rect, trust }) => { let p = projects.get(project); if (!p) projects.set(project, (p = { id: project })); p.file = f; p.rect = rect; p.trust = trust; left(); onScreen = project; p.seen = Date.now(); if (p.state !== "ready" || !p.f) p.asked = performance.now(); if (p.f && p.state !== "ready") frame.place(p.f.view, rect); /* it is still starting: enter() shows it */ else if (p.f) { trusting(p).catch((e) => log(`trust: ${e.stack}`)); frame.place(p.f.view, rect); rows(); layout(p); const ms = await V.show(p.f); return { ms }; } V.hide(); await starts(p); return p.f ? {} : { ok: false, why: "gone", t: "Code didn’t start." }; },
    "code.place": ({ rect }) => { for (const p of projects.values()) { p.rect = rect; if (p.f) frame.place(p.f.view, rect); } rows(); },
    "code.foot": ({ w, words = "", tip = "" }) => { foot = w ?? null; said = w === undefined ? [words, tip] : ["", ""]; rows(); },
    "code.item": async ({ id, what, n }) => { const p = projects.get(onScreen), f = p?.f; if (!f || p.state !== "ready") return { ok: false, why: "gone", t: "Code isn’t open." }; if (what === "click") frame.keyboard(f.view); const v = await p.foot.do(what, id, n); return what === "menu" ? { items: v || [] } : { t: v || "" }; },
    "code.hide": () => { left(); onScreen = ""; V.hide(); },
    // Unsaved text is never lost silently: he is asked with VS Code's own Save, Don't save, Cancel, on the editor itself. hidden: the page shows Code first and asks again
    "code.unload": async ({ project }) => {
      const p = projects.get(project); if (p?.starting) await p.starting; const f = p?.f; if (!f) return {};
      if (vs.isDirty(f.id)) {
        const dirty = { ok: false, why: "dirty", t: "There is unsaved text in Code." };
        if (onScreen !== project || !frame.isShown(f.view)) return { ...dirty, hidden: true };
        if (!(await hang.until(f, vs.ask(f.id), log))) { stay([f]); frame.keyboard(f.view); /* he goes on with it */ return dirty; }
      }
      return (await close(f)) ? {} : { ok: false, why: "busy", t: "Something in Code still runs." };
    },
    "code.do": ({ what }) => { const p = projects.get(onScreen), f = p?.f; if (!f || p.state !== "ready") return { ok: false, why: "gone", t: "Code isn’t open." }; if (what !== "side" && what !== "panel") { room(p); frame.keyboard(f.view); } f.wc.send("vscode:kuralDo", what); },
    "code.bell": ({ what, id, n }) => { const p = projects.get(onScreen); if (p?.f && !p.f.dead) p.f.wc.send("vscode:kuralBellDo", what, id, n); },
    "code.asked": ({ id }) => asks.has(id), "code.answer": (a) => asks.answer(a), "code.link": (a) => asks.link(a),
    "win.mic": async ({ on, busy }) => { talk.set(on, busy); return on ? { mic: await talk.may() } : {}; },
    "ui.typed": () => ({ ms: Math.min(1e9, Math.round(performance.now() - pressed)) }), "ui.lift": ({ on, back, at }) => frame.lift(on, back, at), "ui.focus": () => frame.keyboard(), "ui.keep": () => pageSession.flushStorageData?.(),
    "preview.show": (a) => { if (a.page) { preview.hide(); return pages.show(a); } pages.hide(); return preview.show(a); }, "preview.place": (a) => (pages.on ? pages.place(a) : preview.place(a)), "preview.hide": () => { pages.hide(); preview.hide(); }, "preview.do": ({ what, page }) => ((page ?? pages.on) ? pages.do(what, page) : preview.do(what)), "preview.pages": () => ({ list: pages.list() }),
    "design.on": () => design.on(), "design.off": () => design.off(), "design.track": ({ ids }) => design.track(ids), "design.ask": (a) => design.ask(a), "design.component": (a) => design.component(a), "design.shot": (a) => design.shot(a),
    "ask.folder": async ({ title, many }) => {
      // a test names the folders in a file, a line each: the system's dialog shows his private folders
      if (!vs.packed && process.env.KURAL_TEST_FOLDERS) return { folders: fs.readFileSync(process.env.KURAL_TEST_FOLDERS, "utf8").split("\n").filter(Boolean).slice(0, many ? 50 : 1) };
      return { folders: (await dialog.showOpenDialog(win, { title, message: title /* a Mac shows no title on it */, properties: ["openDirectory", "createDirectory", ...(many ? ["multiSelections"] : [])] })).filePaths };
    },
    "app.info": () => ({ data: vs.data }),
    "app.open": async ({ what }) => { if (what === "mic" && mac) { await shell.openExternal("x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone"); return {}; } const p = { data: vs.data, log: path.join(vs.data, "host.log") }[what]; if (!p) return { ok: false, why: "what", t: "Kural can’t open that." }; const e = fs.existsSync(p) ? await Promise.race([shell.openPath(p), new Promise((r) => setTimeout(r, 1000, ""))]) : "It isn’t there."; /* Electron waits until that program ends */ return e ? { ok: false, why: "open", t: e } : {}; },
    "os.open": ({ url: u }) => (openUrl(u) ? {} : { ok: false, why: "url", t: "Only web addresses can be opened." }),
    "os.notify": ({ id, title, body, chat, project }) => { if (!notes.show({ id, title, body, click: () => { frame.front(); emit("notify.click", { ...(chat ? { chat } : {}), ...(project ? { project } : {}) }); } })) return { ok: false, why: "no", t: "This computer shows no notifications." }; },
    "os.clear": ({ id }) => notes.clear(id),
    "clip.write": ({ text }) => clipboard.writeText(text),
  };
  wc.ipc.handle("kural:call", async (_, name, args) => { const bad = check(FRAME, name, args); if (bad) { log(`refused: ${bad}`); return { ok: false, why: "message", t: bad }; } try { return { ok: true, ...(await calls[name](args)) }; } catch (e) { log(`${name}: ${e.stack}`); return { ok: false, why: "error", t: "That didn’t work." }; } });

  // The page may load again at any time: it gets a new line, the state of the window and of every workbench
  wc.on("did-start-navigation", (e) => { if (e.isMainFrame && !e.isSameDocument) { stopped = /\/stopped\.html$/.test(e.url || ""); pageUp = false; asks.lost(); frame.lift(false); talk.set(false); } });
  wc.ipc.on("kural:page", () => { if (stopped) return; pageUp = true; line(); tellWin(); if (hostState && !hostState.ok) emit("host.state", hostState); for (const p of projects.values()) if (p.state) state(p, p.state); for (const e of waiting.splice(0)) emit(...e); if (asked) emit("close.ask", asked.ask); });
  // It stopped, hung, or didn't load: it loads again, his drafts are in the host. A page that stops every time gets a growing wait, then the small page stands there
  let falls = 0, fell = -Infinity; const PAUSE = [500, 1000, 3000, 10000];
  const load = () => { if (wc.isDestroyed() || gone) return; fell = Date.now(); if (falls === PAUSE.length + 1) log("page: it stops again and again, that's enough"); wc.loadURL(falls > PAUSE.length ? "kural://app/stopped.html" : url).catch(() => {}); };
  const fallen = (why) => { log(`page: ${why}`); pageUp = false; if (gone) return; if (Date.now() - fell > 60000 && !stopped) falls = 0; const n = falls++; if (n > PAUSE.length && stopped) { const again = () => { clearTimeout(late); win.off("focus", again); load(); }, late = setTimeout(again, 20000); return void win.on("focus", again); } setTimeout(load, PAUSE[n] ?? 500); };      // (and when even that one stops: again when he comes back to the window, or a while later)
  wc.on("render-process-gone", (_, d) => { asks.lost(); fallen(d.reason); }); wc.on("did-fail-load", (_, code, text, u, main) => { if (main && code !== -3) fallen(`${text} ${u}`); });
  const stuck = hang(wc, "page", log);
  wc.removeAllListeners("will-navigate"); wc.on("will-navigate", (e) => { if (new URL(e.url).origin !== new URL(url).origin || new URL(e.url).protocol !== new URL(url).protocol) e.preventDefault(); });      // it may load itself again (VS Code stops that), and go nowhere else
  wc.setWindowOpenHandler(({ url: u }) => { openUrl(u); return { action: "deny" }; });
  wc.on("console-message", (e) => { if (e.level === "error") testUi ? log(`page: ${e.message}`) : wrong("page", e.message, `${String(e.sourceId || "").split("?")[0]}:${e.lineNumber}`); });      // also what nobody caught, and what Vue did

  // ---------- the end. Only questions at first, and whoever says "stay" to one of them finds everything as it was: the chats that work (his answer is
  // only remembered), then every workbench (unsaved text). Nothing has closed or stopped until all have said yes
  let closing = false, asked = null, away = null, soon = 0;             // away: the window is hidden until these chats are done
  const again = () => { const p = projects.get(onScreen); if (!p) V.hide(); else if (p.f && p.state === "ready") V.show(p.f); else starts(p); };       // what he looked at
  const stay = (list) => { host.stay(); for (const f of list) if (!f.dead) vs.stays(f.id); vs.stay(); };
  async function mayClose(list) {                                                     // false: he said Cancel, or something in Code still runs
    const yes = [], seen = setTimeout(() => away && frame.front(), 3000);             // hidden, and something in Code asks whether it may stop: he must see that
    try {
      for (const f of list) {
        if (vs.isDirty(f.id)) { frame.front(); if (onScreen !== f.project && pageUp) { emit("notify.click", { project: f.project }); emit("key", { name: "code" }); for (let i = 0; i < 40 && onScreen !== f.project; i++) await new Promise((r) => setTimeout(r, 50)); } await V.show(f); }      // the page goes to Code of that project first, and stays there after Cancel
        if (!f.dead && !(await hang.until(f, vs.ask(f.id), log))) { stay(yes); again(); if (!f.dead) frame.keyboard(f.view); return false; } yes.push(f);
      }
      return true;
    } finally { clearTimeout(seen); }
  }
  async function end() {
    if (closing) { if (asked) { frame.front(); emit("close.ask", asked.ask); } return; } closing = true;
    try {
      let how = "stop"; const { run, ask, unsaved } = host.working, chats = [...run, ...ask];
      if (pageUp && !(await hang.answers(wc))) { stuck.end("no answer, and he wants to close"); pageUp = false; for (let i = 0; i < 100 && !pageUp; i++) await new Promise((r) => setTimeout(r, 100)); }      // it hangs: a new one asks him
      if ((chats.length || unsaved) && pageUp) {       // a page that is down can't ask: then as with "stop", Continue is there afterwards
        frame.front(); how = await new Promise((done) => { asked = { ask: { chats, ...(unsaved ? { unsaved } : {}) }, done }; emit("close.ask", asked.ask); }); asked = null;
        if (how !== "stop" && how !== "finish") return stay([]);
      }
      ending = true; const all = [...V.all.values()], open = all.filter((f) => vs.isDirty(f.id)); if (!(await mayClose([...open, ...all.filter((f) => !open.includes(f))]))) return;
      if (how === "finish") { vs.stay(); const now = { ask: host.working.ask, chats }, hide = () => { away = now; win.hide(); working(); }; mac && win.isFullScreen() ? outOfFull(hide) : hide(); return; }      // the workbenches go on too, the chats need them; that they stay they hear when the window comes back
      for (const f of all) if (!f.dead && !(await close(f))) { stay(all); again(); return; }
      remember(); pageSession.flushStorageData?.(); /* words the page kept because the host hangs (core/unsent.js) */ await host.quit(); preview.close(); pages.close(); gone = true; eapp.quit(); setTimeout(() => !win.isDestroyed() && win.destroy(), 300);
    } finally { closing = false; if (!gone) ending = false; }
  }
  /** Hidden in full screen a Mac leaves an empty black one, so it leaves that first. Only then is he "away": on the way macOS says "show" by itself. */
  function outOfFull(hide) { let t = 0; const out = () => { clearTimeout(t); win.off("leave-full-screen", out); if (!gone && !asked && !win.isDestroyed()) hide(); }; win.on("leave-full-screen", out); t = setTimeout(out, 5000); win.setFullScreen(false); }
  // Hidden: a new card, only cards left, or a host that died bring the window back; when nothing works any more, Kural ends
  function working(died) {
    if (!away || away.back) return; clearTimeout(soon); const { run, ask } = host.working, card = ask.find((c) => !away.ask.includes(c)) || (!run.length && ask[0]);
    if (card || died) { const chat = card || away.chats[0]; away.back = true; setTimeout(() => { if (away) { frame.front(); emit("notify.click", { chat }); } }, died ? 0 : 300); }      // a card: the page sends its notification first, as it isn't focused
    else if (!run.length) soon = setTimeout(() => away && vs.quit(), 2000);
  }
  win.on("show", () => { if (!away) return; away = null; host.stay(); clearTimeout(soon); for (const f of V.all.values()) vs.stays(f.id); again(); });       // also: he started Kural again
  win.on("close", (e) => { if (gone) return; e.preventDefault(); vs.quitting() ? end() : vs.quit(); });     // the X: VS Code begins to quit, and that closes the window a second time
  if (last.max) win.maximize(); wc.loadURL(url).catch(() => {}); win.show();
  return api;
}
module.exports = { start };
