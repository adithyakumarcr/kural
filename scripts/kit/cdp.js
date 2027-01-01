// node cdp.js <port> page|code hit|eval "<js or /regex/>"   page: Kural's own page, code: the editor's
const [port, which, what, arg] = process.argv.slice(2);
setTimeout(() => { console.error('no answer from the app'); process.exit(1); }, 15000).unref();
(async () => {
  const l = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json(), isCode = (t) => /workbench(-dev)?\.html/.test(t.url), pages = l.filter((t) => t.type === "page" || t.type === "webview" || t.type === "other");
  const c = pages.filter((t) => t.webSocketDebuggerUrl && !/^devtools/.test(t.url) && (which === "code" ? isCode(t) : !isCode(t))); c.sort((a, b) => /^kural:/.test(b.url) - /^kural:/.test(a.url)); /* a hidden empty page never answers: Kural first */ let done = false;
  for (const t of c) {
    const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r, b) => { ws.onopen = r; ws.onerror = b; }); let n = 0; const open = new Map(); ws.onmessage = (m) => { const d = JSON.parse(m.data); open.get(d.id)?.(d.result || d.error); };
    const run = (e) => new Promise((r) => { setTimeout(() => r({}), 4000).unref(); open.set(++n, r); ws.send(JSON.stringify({ id: n, method: "Runtime.evaluate", params: { expression: e, awaitPromise: true, returnByValue: true } })); });
    if (which === "page" && (await run("!!document.querySelector('#app')")).result?.value !== true) { ws.close(); continue; }
    if (what === "hit") {
      const js = `(() => { const re = ${arg}, seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== "hidden"; }, l = [...document.querySelectorAll("button,a,[role=button],[role=menuitem],[role=tab],[role=radio],[role=checkbox],input,textarea,select,[contenteditable]")].filter(seen);
        const e = l.find((x) => re.test((x.innerText || "").trim())) || l.find((x) => re.test(x.getAttribute("aria-label") || x.title || x.placeholder || "")); if (!e) return null; const r = e.getBoundingClientRect(); let z = 1; if (!("currentCSSZoom" in e)) for (let n = e; n; n = n.parentElement) z *= +getComputedStyle(n).zoom || 1; return [Math.round((r.x + r.width / 2) * z), Math.round((r.y + r.height / 2) * z)].join(" "); })()`;
      const v = (await run(js)).result?.value; ws.close(); if (v) { console.log(v); done = true; break; } continue;
    }
    const r = await run(arg); console.log(typeof r.result?.value === "string" ? r.result.value : JSON.stringify(r.result?.value ?? r.exceptionDetails?.exception?.description ?? r.result?.description)); ws.close(); done = true; if (which === "page") break;
  }
  process.exit(done ? 0 : 1);
})().catch((e) => { console.error(e.message || "no app"); process.exit(1); });
