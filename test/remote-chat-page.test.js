// Kural Remote in the chat page (media/chat.js, chat.css): the phone's chat tab has a phone icon (also in a column's
// head), a message from the phone says "From your phone", one it added while the chat worked says so too; a chat without
// them is drawn as before. Checked on the page's source, like test/listen-chat.test.js.
const assert = require("assert"), fs = require("fs"), path = require("path");
const read = (p) => fs.readFileSync(path.join(__dirname, "../extension", p), "utf8");
const page = read("media/chat.js"), css = read("media/chat.css"), host = read("lib/chat/index.js");

let failed = 0;
const check = (name, fn) => { try { fn(); console.log("ok  ", name); } catch (e) { failed++; console.error("FAIL", name, e.stack); } };

check("the tab and the column head: a phone icon only for the phone's chat", () => {
  assert.match(page, /t\.remote \? el\("span", \{ class: "tab-phone", title: "Requests from your phone \(Kural Remote\) go to this chat" \}, icon\("device-mobile"\)\) : null/);
  assert.match(page, /colHead\.replaceChildren\([^\n]*t\.remote \? el\("span", \{ class: "tab-phone" \}, icon\("device-mobile"\)\) : null/);
  assert.match(css, /\.tab-phone \{/);
  // (The host tells the page which tab it is.)
  assert.match(host, /remote: !!t\.remote,/);
});

check("a message from the phone: 'From your phone'; others unchanged", () => {
  assert.match(page, /m\.origin === "phone" \? el\("span", \{ class: "mode-tag phone" \}, icon\("device-mobile"\), " From your phone"\) : null/);
  // (Without it the line shows only when it did before: contexts or a mode other than Multi-agent.)
  assert.match(page, /\(m\.contexts \|\| \[\]\)\.length \|\| \(m\.mode && m\.mode !== "agent"\) \|\| m\.origin === "phone" \? el\("div", \{ class: "ctx-line" \}/);
  assert.match(css, /\.mode-tag\.phone \{/);
});

check("added from the phone while it worked: says so, else the old words", () => {
  assert.match(page, /b\.origin === "phone" \? " You added this from your phone" : " You added this while it worked"/);
});

check("no emoji in what the page shows for it", () => {
  for (const s of ["From your phone", "You added this from your phone"]) assert.ok(!/[\u{1F300}-\u{1FAFF}☀-➿]/u.test(s));
});

if (failed) { console.error(`${failed} failed`); process.exit(1); }
