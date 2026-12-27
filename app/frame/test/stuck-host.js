// A stand-in for the host's process: it says it is ready and answers, until it is told to do something else ({be: "stuck" | "blocked <ms>" | "slowly <ms>"}).
const fs = require("fs"), send = (m) => process.send(m), block = (ms) => { const end = Date.now() + ms; while (Date.now() < end); };
process.on("SIGTERM", () => send({ asked: "to end" }));      // as the real one: caught in JavaScript, so a stuck one never hears it
let slowly = 0; process.on("message", (m) => {
  if (m.ping) send({ pong: m.ping, ...(process.env.BE_DEBUG ? { debug: true } : {}) }); const [what, ms] = String(m.be || "").split(" "); if (what === "stuck") for (;;); if (what === "blocked") block(+ms); if (what === "slowly") slowly = +ms;
  if (m.quit) setTimeout(() => { fs.writeFileSync(process.env.KURAL_DATA + "/last", "all of it"); send({ bye: true }); setTimeout(() => process.exit(0), 20); }, slowly);
}); process.on("disconnect", () => process.exit(0));
if (process.env.BE_SLOW) block(+process.env.BE_SLOW); send({ ready: true });
