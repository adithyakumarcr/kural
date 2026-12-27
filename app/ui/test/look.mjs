// Screenshots of every page, dark and light, 1440 and 900 wide, against the stand-in, in under a minute:
//   node ui/test/look.mjs [folder]      (from app/; default ../build/run/chat/look)
// Needs Playwright and a Chrome (KURAL_CHROME). Playwright is not a dependency of the app: the demo's is used.
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import path from "node:path";
import { createServer } from "vite";

const app = fileURLToPath(new URL("../..", import.meta.url)), out = path.resolve(process.argv[2] || path.join(app, "../build/run/chat/look"));
let playwright;
const beside = (p) => { try { return path.join(fs.realpathSync(path.join(app, "../build")), "..", p); } catch { return ""; } };   // build/ is a link to the main checkout
for (const from of [process.env.KURAL_PLAYWRIGHT, path.join(app, "package.json"), path.join(app, "../docs/2.0/demo/package.json"), beside("docs/2.0/demo/package.json")].filter(Boolean)) { try { playwright = createRequire(from)("playwright"); break; } catch {} }
if (!playwright) throw new Error("Playwright not found: KURAL_PLAYWRIGHT=<a package.json next to it>");
fs.mkdirSync(out, { recursive: true });
const server = await createServer({ configFile: path.join(app, "ui/vite.config.js"), server: { port: 0 }, logLevel: "error" });
await server.listen();
const url = server.resolvedUrls.local[0] + "?speed=40";
const browser = await playwright.chromium.launch({ executablePath: process.env.KURAL_CHROME || "/usr/bin/google-chrome" }), errors = [];

async function tour(width, height, theme) {
  const p = await browser.newPage({ viewport: { width, height } });
  p.setDefaultTimeout(4000);
  p.on("console", (m) => m.type() === "error" && errors.push(m.text()));
  p.on("pageerror", (e) => errors.push(String(e)));
  await p.goto(url); await p.waitForSelector(".scol");
  const shot = async (name) => { await p.waitForTimeout(250); await p.screenshot({ path: path.join(out, `${name}-${width}-${theme}.png`) }); };
  if (theme === "light") { await p.click("button[aria-label=Settings]"); await p.click(".flt >> text=Light"); await p.keyboard.press("Escape"); }
  await shot("chat");
  await p.click("button[aria-label=Projects]"); await shot("menuproject"); await p.keyboard.press("Escape");
  await p.click("button[title=Model]"); await shot("menumodel"); await p.keyboard.press("Escape");
  await p.keyboard.press("Control+p"); await p.keyboard.type("se"); await shot("search"); await p.keyboard.press("Escape");
  await p.keyboard.press("Control+Alt+n"); await shot("chatnew");
  await p.keyboard.press("Control+2"); await shot("code");
  await p.keyboard.press("Control+1"); await p.click("button[aria-label=Projects]"); await p.click("text=Manage project..."); await shot("project");
  await p.keyboard.press("Control+,"); await shot("look");
  await p.click(".nav >> text=AI"); await shot("ai");
  await p.click(".nav >> text=General"); await shot("general");
  await p.close();
}
try {
  for (const theme of ["dark", "light"]) for (const [w, h] of [[1440, 900], [900, 940]]) await tour(w, h, theme);
  console.log(`Screenshots in ${out}`);
  if (errors.length) { console.log([...new Set(errors)].join("\n")); process.exitCode = 1; }
} finally { await browser.close(); await server.close(); }
