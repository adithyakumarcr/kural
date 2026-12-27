// `?host=dev` in a browser: the real host (app/host) runs inside the Vite server, and the page talks to it over Vite's own socket.
// Only for building; the built page has none of this.
import { createRequire } from "node:module";

export function devHost() {
  let host, starting;
  const wires = new Map();                                // browser tab -> { listeners, leave }
  const start = () => (starting ||= createRequire(import.meta.url)("../host/dev.js").createDev().then((h) => (host = h)));
  return {
    name: "kural-dev-host",
    apply: "serve",
    configureServer(server) {
      const drop = (client) => { wires.get(client)?.leave?.(); wires.delete(client); };
      server.ws.on("kural:join", async (_, client) => {
        drop(client);
        const w = { on: [], leave: null }; wires.set(client, w);
        try {
          await start(); if (wires.get(client) !== w) return;
          w.leave = host.connect({ send: (m) => client.send("kural:down", m), on: (f) => w.on.push(f) });
          client.socket?.once("close", () => drop(client));
          client.send("kural:joined", {});
        } catch (e) { server.config.logger.error(`dev host: ${e.stack}`); client.send("kural:failed", { t: e.message }); }
      });
      server.ws.on("kural:up", (m, client) => wires.get(client)?.on.forEach((f) => f(m)));
      server.httpServer?.once("close", () => host?.close());
    },
  };
}
