// The line to the host. In the app the window sends a MessagePort ("kural-host"), again after every restart of the host.
// In a browser: `?host=dev` talks to the real host inside the Vite server, anything else to the stand-in.
import { ask, portWire } from "../../../protocol/link.mjs";

/** What goes out must be plain: a part of the reactive store can't be posted (DataCloneError). Sound goes as it is. */
export const plain = (v) => { const { pcm, ...rest } = v || {}, p = JSON.parse(JSON.stringify(ArrayBuffer.isView(pcm) ? rest : v)); if (ArrayBuffer.isView(pcm)) p.pcm = pcm; return p; };
/** onUp() every time a (new) link stands, onDown() when it is lost. Returns call(name, args). */
export function createLink({ onEvent, onUp, onDown = () => {}, win = typeof window === "undefined" ? null : window, pick } = {}) {
  let call = null, waiting = [];
  function use(wire) {
    call?.close();
    // a clone of a large repository takes as long as it takes (git gives up on a dead line by itself); the rest has a minute
    const c = ask(wire, { onEvent });
    call = (name, args) => (name === "project.clone" ? c(name, args) : new Promise((done) => { const t = setTimeout(() => done({ ok: false, why: "slow", t: "Kural didn’t answer." }), 60000); c(name, args).then((v) => { clearTimeout(t); done(v); }); }));
    call.close = c.close;
    const l = waiting; waiting = []; l.forEach((f) => f());
    onUp();
  }
  function lost() { call?.close(); call = null; onDown(); }
  const api = (name, args = {}) => {
    args = plain(args);
    if (call) return call(name, args);
    return new Promise((done) => waiting.push(() => done(call(name, args))));
  };
  api.use = use; api.lost = lost;
  (pick || connect)(use, lost, win);
  return api;
}

function connect(use, lost, win) {
  const dev = new URLSearchParams(win.location.search).get("host") === "dev" && import.meta.hot;
  if (win.kural?.frame) {
    win.addEventListener("message", (e) => { if (e.data === "kural-host" && e.ports?.[0]) use(portWire(e.ports[0])); });
  } else if (dev) {
    const got = [];
    import.meta.hot.on("kural:down", (m) => got.forEach((f) => f(m)));
    import.meta.hot.on("kural:joined", () => use({ send: (m) => import.meta.hot.send("kural:up", m), on: (f) => { got.length = 0; got.push(f); } }));
    import.meta.hot.on("vite:ws:disconnect", lost);
    import.meta.hot.on("vite:ws:connect", () => import.meta.hot.send("kural:join", {}));
    import.meta.hot.send("kural:join", {});
  } else {
    // never used inside the app: a pretended host, so that the page can be built and looked at
    import("../../../protocol/standin/host.mjs").then(({ standin }) => {
      const speed = +new URLSearchParams(win.location.search).get("speed") || 1;
      win.addEventListener("message", (e) => { if (e.data === "kural-host" && e.ports?.[0]) use(portWire(e.ports[0])); });
      use(standin({ speed }));
    });
  }
}
