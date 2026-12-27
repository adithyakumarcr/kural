// Is the page a good overlay? Against the plain app in lift/ (see lift.sh). node lift.mjs <port> <display>
import { attach, x, sleep, watch, near } from "./tools.mjs";
const [port, display] = process.argv.slice(2), X = x(display), page = await attach(port, (t) => t.url.endsWith("page.html")), A = await attach(port, (t) => t.url.includes("n=A")), B = await attach(port, (t) => t.url.includes("n=B"));
const ok = (n, v, m = "") => { console.log(`${v ? "ok  " : "BAD "} ${n} ${m}`); if (!v) process.exitCode = 1; }, blue = [0x1f, 0x3a, 0x5f], violet = [0x4a, 0x2f, 0x5f], yellow = [0xe8, 0xc0, 0x4a], bar = [0x26, 0x34, 0x3a];
X.click(700, 300); await sleep(300); await A.js("t.value='';clicks=0"); await A.js("t.focus()"); X.type("abc"); await sleep(200); ok("typing goes to the workbench", (await A.js("t.value")) === "abc");
let stop = watch(display, [[1000, 700], [600, 300], [600, 20]]); await sleep(500); const t = [];
for (let i = 0; i < 20; i++) { t.push(await page.js("new Promise(r=>{const a=performance.now();set(true);requestAnimationFrame(()=>requestAnimationFrame(()=>r(performance.now()-a)))})")); await sleep(90); await page.js("set(false)"); await sleep(90); }
let f = await stop(); ok("workbench stays visible while the page goes up and down 20 times", f.every((p) => near(p[0], blue)), `${f.length} pictures, ${f.filter((p) => !near(p[0], blue)).length} wrong`);
ok("title bar never flickers", f.every((p) => near(p[2], bar))); ok("the menu is drawn over the workbench", f.filter((p) => near(p[1], yellow)).length > 20, `${f.filter((p) => near(p[1], yellow)).length} pictures`); ok("nothing but menu or workbench there", f.every((p) => near(p[1], yellow) || near(p[1], blue)), `${f.filter((p) => !near(p[1], yellow) && !near(p[1], blue)).length} pictures ${f.map((p) => p[1]).filter((c) => !near(c, yellow) && !near(c, blue)).slice(0, 3)}`);
await page.js("i.value='';clicks=0;beside=0;set(true)"); await sleep(150); X.type("menu"); await sleep(200); ok("typing goes to the menu", (await page.js("i.value")) === "menu" && (await A.js("t.value")) === "abc");
X.shot(process.env.SHOT || "/dev/null"); await A.js("clicks=0"); X.click(500, 200); await sleep(150); ok("a click in the menu stays in the page", (await A.js("clicks")) === 0 && (await page.js("clicks")) === 1);
X.click(1000, 700); await sleep(200); ok("a click beside closes it and doesn't reach the workbench", (await page.js("beside")) === 1 && (await A.js("clicks")) === 0 && !(await page.js("document.body.classList.contains('on')")));
X.type("d"); await sleep(200); ok("afterwards the workbench has the keyboard", (await A.js("t.value")) === "abcd", await A.js("t.value"));
X.click(1000, 700); await sleep(100); ok("and the mouse", (await A.js("clicks")) === 1);
X.click(100, 90); await page.js("c.focus();c.value=''"); X.type("chat"); await sleep(150); ok("the chat box beside it takes the keyboard by a click", (await page.js("c.value")) === "chat");
stop = watch(display, [[1000, 700], [600, 20]]); await sleep(500); const s = []; for (let i = 0; i < 20; i++) { s.push(await page.js("kural.sw()")); await sleep(80); } f = await stop();
ok("20 switches without a blank picture", f.every((p) => near(p[0], blue) || near(p[0], violet)), `${f.length} pictures, wrong: ${JSON.stringify(f.map((p) => p[0]).filter((c) => !near(c, blue) && !near(c, violet)).slice(0, 4))}`);
s.sort((a, b) => a - b); console.log(`     switch: median ${s[10].toFixed(1)} ms, max ${s.at(-1).toFixed(1)} ms; menu up: median ${t.sort((a, b) => a - b)[10].toFixed(1)} ms`); for (const c of [page, A, B]) c.close();
