# Kural Remote Implementation Plan

Steps use checkbox (`- [ ]`) syntax for tracking. Each task ends with `npm test` passing.

**Goal:** Use Kural from your phone through a Telegram bot: say hi, see the project, start a request, check on it, answer
a question, and get a message when it is done or needs you. One chat in v1; several chats (topics) right after.

**Architecture:** The bot lives inside Kural's extension and long-polls Telegram over outbound HTTPS: no port, no
daemon. A gate lets only the paired Telegram account in, and requests need an authenticator code every 48 hours. A
request goes into an ordinary Auto chat tab marked as the phone's. The chat already raises "done / needs you" in one
place (`ChatView.notify`); Remote listens there, and every sentence it sends is a fixed message whose free text passed
a filter. Remote's keys and state sit in `~/.kural/remote/`, never in VS Code settings.

**Tech Stack:** Plain JavaScript, no build step, no npm dependencies at runtime. Node's `fetch` and `crypto`. Tests are
plain `node` scripts with `assert` (`test/*.test.js`, run by `npm test`), against a stand-in Telegram server.

**Spec:** `docs/superpowers/specs/2026-12-12-kural-remote-design.md` (the decisions, the gate's table, the filter's
rules and the messages are there; this plan doesn't repeat them).

## Global Constraints

- `extension/` stays plain JavaScript with no npm dependencies at runtime. Every file in `extension/lib/remote/` except
  `index.js` has no `require("vscode")`.
- The decisions in the spec are Adithya's: Auto, full reach, changes in the project, a 48-hour code. Don't narrow them.
- No emoji anywhere, including the bot's messages. Page icons are Codicons via `icon("name")`. Pages can't use
  `style="…"` attributes (CSP): set `el.style` in script.
- UI words: "Remote" and "Kural Remote". Kural is "Kural", never "Claude", except where it means Claude.
- **No `kural.remote.*` settings and no `context.secrets`.** State lives only in `~/.kural/remote/` (folder 0700, files
  0600, atomic writes) and changes only through Remote's page at the computer. A project's settings, an import or the
  keychain must not be able to switch it on or read it.
- **The bot token is never logged, never in an error message, never sent back to a page after it was saved.** Telegram's
  addresses contain the token: never log an address or a `fetch` error's own text.
- **Nothing is sent to Telegram except through `messages.say()`.** No other code builds a sentence for the phone.
- Every outgoing message: plain text (no `parse_mode`), `link_preview_options: { is_disabled: true }`,
  `protect_content: true`.
- Only `message` and `callback_query` updates are asked for. Nothing from Telegram is written to disk except the
  audit log's line.
- The phone can never answer a permission card. Cards wait at the computer.
- Tests never use the real home folder or the real Telegram: a temp `home`, `test/fake-telegram.js`.
- Remote runs only in a trusted workspace (`vscode.workspace.isTrusted`), and only in the window whose folder it was
  turned on for.
- `extension/lib/chat/guide.js` and `docs/wiki/` change in the same pull request; a block in `RELEASE_NOTES.md` under
  "## Not released yet" (1.3.0-beta.1 is tagged).
- Branch `kural-remote`, made from `main` once the Multi-agent pull request is merged (it rewrites parts of
  `lib/chat/index.js`); if it is still open, from `multi-agent-mode`. Never commit to `main`.

## Review Focus

1. A message from anyone but the paired ID gets no reply and causes nothing: also a button press, an edited or
   forwarded message, a group, a photo. (Task 4 table, Task 6.)
2. The token appears nowhere: Kural's log, a thrown error, the page's state, the audit log. (Task 5 and 9 tests search for it.)
3. A request can't run twice after a crash between receiving and acting, and one sent while Kural was off can't run
   late. (Task 6.)
4. Hostile text in every field of every message (a path, a link, a stack trace, a key, a code fence) never reaches
   `sendMessage`. (Task 1 runs every message kind with hostile data.)
5. A used code can't be used again; five wrong codes turn Remote off until the computer. (Tasks 2 and 6.)
6. Remote's files ask before the AI reads or changes them, in Auto too. (Task 8.)
7. With Remote off or never set up, Kural behaves exactly as before: no polling, no status bar item, no new prompt
   text in any chat. (Tasks 7 and 9.)

---

### Task 1: The filter and the messages

**Files:**
- Create: `extension/lib/remote/filter.js`, `extension/lib/remote/messages.js`
- Create: `test/remote-filter.test.js`

**Interfaces:**
- `filter.check(text, { max = 300 })` → `{ ok: true, text }` | `{ ok: false, why }`; `why` is one of `empty`, `code`,
  `diff`, `path`, `link`, `trace`, `secret`, `control`.
- `filter.line(markdown, max = 300)` → the same result for an answer's first sentence (uses `plainLine` from
  `extension/lib/chat/notify.js`, then `check`).
- `filter.name(text)` → the name, or `null` (letters, digits, spaces and `._'()-`, 1 to 60 characters).
- `messages.say(kind, data)` → `{ text, sound, buttons }`; `buttons` is `[{ label, key }]` or absent. `messages.KINDS`
  lists every kind. Kinds: `hello`, `locked`, `unlocked`, `badCode`, `turnedOff`, `confirmStart`, `confirmAdd`,
  `started`, `added`, `cancelled`, `done`, `question`, `questionInKural`, `needsYou`, `error`, `stopped`,
  `stoppedAtComputer`, `restarted`, `stale`, `expired`, `answeredAtComputer`, `unknown`, `notReady`, `newChat`,
  `paired`, `connected`.
- `messages.step(toolName)` → the fixed words for a "last step" ("reading files", "changing files", "running a
  command", "searching the web", "using the browser", "working on a device", "using a connector", "working").

- [ ] **Step 1:** Write the tests first. For `check`: a Node, a Python, a Rust and a Java stack trace; POSIX, Windows,
  `~/` and `file://` paths; a fenced and an indented code block; a diff hunk; `https://…`, a bare `evil.example/x`,
  `www.`, `t.me/…`; each key pattern in the spec; a control character and a text-direction mark; plain sentences in
  English and German that must pass (with a colon, a version number such as 1.3.0, a file name without a path).
- [ ] **Step 2:** Write `filter.js` until they pass. A sentence that names a file without a folder ("updated
  client.js") passes; a path does not.
- [ ] **Step 3:** Tests for `say`: every kind in `KINDS` with normal data gives the exact sentence in the spec; every
  kind with hostile data in every field gives a text that `check` accepts whole and that is at most 800 characters;
  `done` with a rejected line ends with "Details are in Kural."; `question` with a rejected question or more than six
  options becomes `questionInKural`.
- [ ] **Step 4:** Write `messages.js`. Durations as "40 s", "6 min", "2 h 10 min". `sound` is true only for `done`,
  `question`, `questionInKural`, `needsYou`, `error`, `turnedOff`.

### Task 2: The unlock code

**Files:**
- Create: `extension/lib/remote/totp.js`, `test/remote-totp.test.js`

**Interfaces:**
- `newSecret()` → 32 base32 characters (20 random bytes).
- `codeAt(secret, ms)` → 6 digits. `verify(secret, code, { ms, lastStep = 0, window = 1 })` → the time step it matched,
  or `null`; a step not greater than `lastStep` is `null` (no reuse).
- `uri({ secret, account, issuer = "Kural Remote" })` → `otpauth://totp/…`.

- [ ] **Step 1:** Tests with RFC 6238's SHA-1 vectors (secret `12345678901234567890`): 59 s → `287082`, 1111111109 →
  `081804`, 1111111111 → `050471`, 1234567890 → `005924`, 2000000000 → `279037`, 20000000000 → `353130`. Then: one step
  early and late pass, two steps don't; the same code twice fails the second time; `12 34 56` and `123-456` are read as
  digits; anything that isn't six digits is `null`.
- [ ] **Step 2:** Write `totp.js` (HMAC-SHA1 from `crypto`, base32 by hand). Compare codes with `crypto.timingSafeEqual`.
  Keep SHA-1, 6 digits and 30 seconds: the one combination every authenticator app handles (Adithya uses Microsoft
  Authenticator, as an "Other account"). Don't "upgrade" it to SHA-256 or 8 digits.

### Task 3: Remote's own storage

**Files:**
- Create: `extension/lib/remote/store.js`, `extension/lib/remote/protect.js`, `test/remote-store.test.js`

**Interfaces:**
- `new Store({ home, now })`. `dir` = `<home>/.kural/remote`.
- `load()` → `{ config, state }` (empty objects when there is nothing); throws `Store.Corrupt` for a file that isn't
  JSON. A corrupt file is never overwritten: Remote stays off and says so.
- `saveConfig(patch)`, `saveState(patch)`: temp file + rename, 0600, through `lib/private-file.js`.
- `fingerprint()` → sha256 over the bot's ID, the paired ID and the unlock secret, as they are on disk now.
- `audit({ dir, kind, text, why })` appends one JSON line with the time; at 1 MB the file becomes `audit.1.log`.
  `auditText()` → both files as text for the viewer.
- `claim({ pid, folder })` → `true` if this window serves now. `beat()` every 10 s. `release()`. Another window's claim
  is taken over only when its heartbeat is older than 30 s and its pid is gone.
- `remove()` deletes the folder.
- `protect.touches(file)`, `protect.walksInto(dir)`, `protect.named(command)`: is this file inside Remote's folder,
  does this folder contain it, does this command name it (`~`, `$HOME` and the real path; best effort).

- [ ] **Step 1:** Tests in a temp home: modes 0700 and 0600 (also after an older 0644 file); a half-written temp file
  never replaces the real one; `Corrupt` leaves the file as it was; the fingerprint changes when the paired ID changes
  on disk; `claim` by two stores (the second fails, takes over after a stale heartbeat with a dead pid, never from a
  live pid); the audit log rotates; `protect` with a path through a symlink and with `~` and `$HOME` in a command.
- [ ] **Step 2:** Write `store.js` and `protect.js`.

### Task 4: The gate

**Files:**
- Create: `extension/lib/remote/gate.js`, `test/remote-gate.test.js`

**Interfaces:**
- `decide(update, s, { serverNow })` → one action, a pure function. `s`: `{ phase: "off" | "on", paired, pairing:
  { code, until, tries } | null, unlockedUntil, busy, question, buttons: Map<key, { kind, until, used }> }`.
- Actions: `{ act: "drop", why }`, `{ act: "pairAsk", from }`, `{ act: "pairMiss" }`, `{ act: "lock" }`,
  `{ act: "unlock", code, messageId }`, `{ act: "status" }`, `{ act: "stop" }`, `{ act: "new" }`,
  `{ act: "confirm", how: "start" | "add", text }`, `{ act: "answer", text }`, `{ act: "press", key, callbackId }`,
  `{ act: "say", kind, callbackId }`.

The test file is the specification, as `test/permissions.test.js` is for permissions. One row per case:

- [ ] **Step 1:** Who: a stranger (every kind of update) → `drop`. Paired ID in a group, as a bot, with `from.id` not
  equal to `chat.id`, an edited message, a forwarded one, one sent through another bot, a photo with a caption, a
  sticker, a contact → `drop`. A username equal to the paired one but another ID → `drop`.
- [ ] **Step 2:** Pairing: no pairing open → `/pair` is `drop`; open → a wrong code is `pairMiss`, the right one
  (`/pair 7319-4402`, `/pair 73194402`, `/start 73194402`) is `pairAsk` with the sender; after five misses or after
  `until` → `drop`; already paired → `drop` for everyone else.
- [ ] **Step 3:** Age: a message whose `date` is more than 600 s before `serverNow` → `say stale`, except `/lock`,
  which always locks.
- [ ] **Step 4:** Locked: `hi`, `/start`, `/status` → `status`; `/stop` → `stop`; `/lock` → `lock`; `/unlock 123456`
  → `unlock`; plain text, `/new` and a button press → `say locked`.
- [ ] **Step 5:** Unlocked: plain text → `confirm start` when idle, `confirm add` when busy, `answer` when a question
  waits; text over 4,000 characters → `say unknown`; an unknown `/command` → `say unknown`; a press with a known,
  unused, unexpired key → `press`; with any other key → `say expired`.
- [ ] **Step 6:** Write `gate.js` until the table passes.

### Task 5: The Telegram client and a stand-in Telegram

**Files:**
- Create: `extension/lib/remote/telegram.js`, `test/fake-telegram.js`, `test/remote-telegram.test.js`

**Interfaces:**
- `new Telegram({ token, base = "https://api.telegram.org", log })`. `validToken(text)` → boolean (digits, a colon,
  then 30 or more letters, digits, `_` or `-`).
- `call(method, params, { timeoutMs = 15000, signal })` → Telegram's `result`, or throws `TelegramError { code,
  description, retryAfter }`. Its message names the method and the code, never the address.
- `poll({ offset, signal, onBatch })`: `getUpdates { offset, timeout: 50, allowed_updates: ["message",
  "callback_query"] }` in a loop; `onBatch(updates, serverNow)`, where `serverNow` comes from the response's `Date` header.
- `base` may be changed by the environment variable `KURAL_TELEGRAM_API` only when it points at `127.0.0.1` or
  `localhost` (trying Kural against the stand-in); anything else is ignored and logged.
- `test/fake-telegram.js`: an HTTP server on 127.0.0.1 with `getMe`, `getUpdates` (long-poll, `offset` confirms),
  `sendMessage`, `editMessageText`, `editMessageReplyMarkup`, `deleteMessage`, `answerCallbackQuery`, `setMyName`,
  `setMyDescription`, `setMyShortDescription`, `setMyCommands`, `setMySettings`, `deleteWebhook`, `getWebhookInfo`;
  `push(update)`, `sent` (what the bot sent), `fail(method, code, body)`, `setDate(ms)`.

- [ ] **Step 1:** Tests: a call's result; a 401, a 409 and a 429 with `retry_after` become `TelegramError`; no thrown
  message or log line contains the token (search for it); a response over 1 MB is refused; a hung request ends at its
  timeout; `poll` waits `retry_after` after a 429, backs off 1 s to 60 s on network errors, stops at once on `signal`.
- [ ] **Step 2:** Write `fake-telegram.js`, then `telegram.js`.

### Task 6: The Remote service

**Files:**
- Create: `extension/lib/remote/service.js`, `test/remote-service.test.js`

**Interfaces:**
- `new RemoteService({ store, telegram, host, now, log })`. `host` is the chat's side (Task 7): `ready()`,
  `project()` → `{ name, branch }`, `status()` → `{ state, since, tool, model }`, `send(text)`, `fresh()`,
  `answer(pid, text | index)`, `stop()`.
- At the computer: `setToken(token, name)`, `openPairing()` → `{ code, link, until }`, `answerPairing(yes)`,
  `enroll()` → `{ secret, uri }`, `confirmEnroll(code)`, `consent()`, `pause(why)`, `resume()`, `lockNow()`, `unpair()`,
  `remove()`, `setAwake(on)`, `view()` (what the page shows: never the token or the secret), `onChange(fn)`.
- From the chat: `event(kind, info)`; kinds `done`, `question`, `permission`, `plan`, `error`, `login`, `stopped`, `answered`.
- `start()` / `stop()`: claim the window, check for a webhook, poll.

- [ ] **Step 1:** `setToken`: `getMe`, then `setMyName`, both descriptions, `setMyCommands` (status, new, stop, unlock,
  lock), `deleteWebhook`, and `setMySettings` to switch "can be added to groups" off. Read `setMySettings`' parameters
  from Telegram's API page when building. If that call fails, read `getMe`'s answer defensively (`can_join_groups`)
  and have `view()` say the BotFather step. A token that fails `validToken` or `getMe` is not saved.
- [ ] **Step 2:** Pairing tests and code: a code of 8 digits from `crypto.randomInt`, 10 minutes, five tries in all;
  the bot says nothing until `answerPairing(true)`; then `paired` is saved and the bot sends `paired`. One paired
  account only: pairing again replaces it and clears the unlock.
- [ ] **Step 3:** Unlock: `/unlock` with a right code sets `unlockedUntil` to now + 48 h, saves the step, deletes your
  message (`deleteMessage`) and sends `unlocked`; a wrong one counts and sends `badCode`; the fifth pauses with
  `turnedOff`. A right code resets the count.
- [ ] **Step 4:** Order of work for each update: save `offset = update_id + 1` first, check `store.fingerprint()`
  against the one in memory (changed outside the pairing flow → pause, a warning at the computer, nothing sent), then
  `gate.decide`, then act. Test: a crash right after the save doesn't run the request again; a tampered `config.json`
  pauses.
- [ ] **Step 5:** Requests: `confirm` sends `confirmStart` / `confirmAdd` with two one-time buttons (16 random bytes
  each, 10 minutes, the text kept in memory only); a press on Start calls `host.send`; `host.ready()` false → `notReady`;
  a used or expired key → `expired`; after a press the buttons are removed (`editMessageReplyMarkup`).
- [ ] **Step 6:** Events to messages: `done` → `done` with the line from `filter.line`; `question` → `question` with a
  button per option when it is one single-choice question, else `questionInKural`; `permission` and `plan` → `needsYou`
  (at most one per 10 minutes); `error` → a category only (`login`, `limit`, `other`); `stopped` → `stoppedAtComputer`
  unless `/stop` came from the phone; `answered` → the question's buttons are removed and it reads `answeredAtComputer`.
- [ ] **Step 7:** `lock`: `host.stop()`, send `turnedOff`, pause, clear the unlock. `pause` stops polling altogether.
  `resume` first skips everything waiting at Telegram (`getUpdates` with `offset: -1`, then past it), so nothing sent
  during the pause runs.
- [ ] **Step 8:** Trouble: 401 → pause, "the token was refused"; a webhook at start or a 409 that lasts 60 s → pause,
  "someone else is using this bot's token: make a new one in BotFather"; a 409 shorter than that (a window reload) →
  retry quietly. At most 20 messages in 10 minutes go out; more are dropped and logged.
- [ ] **Step 9:** Restart: `state.running` is set on `started` and cleared on `done` / `error` / `stopped`. `start()`
  with it still set and the chat idle sends `restarted` once.
- [ ] **Step 10:** Every message in and out, and every replacement by the filter (its reason), goes to `store.audit`.
  A stranger's message is logged as a count, without its text or ID.

**Stop here for Adithya:** the whole flow runs against the stand-in Telegram in tests. Nothing touches Kural's UI yet.

### Task 7: The chat's side

**Files:**
- Modify: `extension/lib/chat/index.js`, `extension/lib/chat/prompts.js`
- Create: `test/remote-chat.test.js`

**Interfaces (new methods on `ChatView`, used only by `lib/remote/index.js`):**
- `remoteTab({ create = false, fresh = false })` → the newest tab with `tab.remote`, or a new one: `newTab(false)`,
  then `remote = true`, `mode = "auto"`, title "From your phone". No Auto warning dialog here: setup shows it (Task 9).
- `remoteSend(text)` → `{ ok }` | `{ error: "notReady" | "untrusted" }`; calls `send(tab, [{ t: "text", v: text }], [],
  [], null, null, [], "phone")`.
- `remoteStatus()` → `{ state: tab.status, since: reply.t0, tool: <name of the last block with k "tool">, model }`.
- `remoteAnswer(pid, answers)` → `false` when that card is gone; else resolves `r.perms` as the page's `case "answer"` does.
- `stopTab(tab)`: the body of `case "stop"` (`index.js:2983`), which then calls it.
- `chat.remote` = `{ event(tab, kind, info) }`, set by Remote. `remoteEvent(tab, kind, info)` does nothing unless
  `tab.remote` and `chat.remote` are set.

- [ ] **Step 1:** Tests on a `ChatView` built like `test/queue.test.js`'s fixture: `remoteTab` makes one Auto tab and
  finds it again; `fresh` makes a second; a tab closed at the computer is replaced; `remoteSend` while idle starts a
  turn whose user message has `origin: "phone"`; while running it queues (`queueSend`) and the steer block has it too.
- [ ] **Step 2:** `notify()` (`index.js:2810`) calls `remoteEvent` as its first line, before `notifyDecision` (which
  returns when you are looking at the chat). Test: the event comes with the window focused and the chat on screen, and
  the desktop notification's own behaviour is unchanged (`test/notify.test.js` still passes).
- [ ] **Step 3:** `finishReply`: move `this.finishTurn(tab, r)` above the notification block (`index.js:2504`) so
  `reply.changes` is there; the `done` event carries `{ text, ms, changes, commands }` (`commands` = tool blocks named
  `Bash`). Add `remoteEvent(tab, "stopped")` for `reply.error === "stopped"`. Run the existing chat tests: the order
  change must not alter them.
- [ ] **Step 4:** `askUser` (`index.js:2725`) passes `pid` and `questions` with the question event. After the awaits in
  `onPermission`, `askUser` and `askPlan`, `remoteEvent(tab, "answered", { pid })`.
- [ ] **Step 5:** `summary(t)` (`index.js:632`) adds `remote: !!t.remote`. `send` and `queueSend` take `origin` and put
  it on the user message (`index.js:1834`) and the steer block (`index.js:1584`).
- [ ] **Step 6:** `prompts.js` gets `REMOTE_NOTE` (the first sentence of each answer goes to the user's phone: one plain
  sentence, no code, paths, web addresses or secrets; a question as one question with short options). `startProc`
  adds it to `appendSystemPrompt` only for a tab with `remote`. Test: no other chat's prompt changes.

### Task 8: Remote's keys are off limits to the AI

**Files:**
- Modify: `extension/lib/chat/permission-policy.js`, `extension/lib/chat/index.js`
- Modify: `test/permissions.test.js`

`isGateFile` (`lib/ai/agy-gate-host.js:44`) already makes a write anywhere under `~/.kural` ask, in Auto too. Missing:
reads, commands, and the right words on the card.

- [ ] **Step 1:** Rows in `test/permissions.test.js`, in every mode including Auto: `Read` of
  `~/.kural/remote/config.json` → ask; `Grep` / `Glob` on `~/.kural` or `~` (they walk into it) → ask; `Bash` with
  `cat ~/.kural/remote/config.json` or `$HOME/.kural/remote` → ask; `Write` there → ask with Remote's reason; a file
  beside it (`~/.kural/agy-gate/…`) keeps today's answer; none of them offers "Allow all".
- [ ] **Step 2:** `decide()` takes `secret` (the functions from `lib/remote/protect.js`) and checks it before the Auto
  shortcut (`permission-policy.js:88`), returning `{ ask: true, secret: true, risky: { why: "It touches Kural Remote's
  keys (the bot's token and your unlock secret)." } }`.
- [ ] **Step 3:** `onPermission` passes `secret`; the card's block gets `secret: true` and no `allowLabel`;
  `modeChangedMidAnswer` skips it as it skips `private` (`index.js:2696`).
- [ ] **Step 4:** Note the known gap in `CLAUDE.md`: ChatGPT (Codex) runs its simple read-only commands without asking
  Kural, as with private folders.

### Task 9: In Kural: wiring, the Settings section, setup, the status bar

**Files:**
- Create: `extension/lib/remote/index.js`, `test/remote-page.test.js`
- Modify: `extension/extension.js`, `extension/lib/settings-page.js`, `extension/media/settings.js`,
  `extension/media/settings.css`, `extension/package.json`

**Interfaces:**
- `registerRemote(context, { chat, page, log })` → the `RemoteService`. Called in `extension.js` after
  `account.page.register()`, inside the same try/catch list style as Fix and Rules: a failure must not stop Kural.
- Commands: `kural.remote.setup`, `kural.remote.pause`, `kural.remote.resume`, `kural.remote.lock`,
  `kural.remote.showLog`, and `kural.remote.menu` (the status bar's click, not in the palette).
- `SettingsPage.state()` adds `remote: this.remote ? this.remote.view() : null`; `onMessage` hands every `remote…`
  message to `this.remote.onPage(m)`.

- [ ] **Step 1:** `index.js`: the `host` object from the chat's new methods; `project()` from `ws.root()`'s folder name
  and the Git extension's `HEAD.name` (as `lib/scm/commit.js` reaches the Git API), both through `filter.name`. Start
  the service only when the workspace is trusted and `ws.root()` is the folder in `config.json`. `context.subscriptions`
  stop it and release the claim.
- [ ] **Step 2:** The status bar item (`$(device-mobile) Remote`), only when Remote is set up: normal while on, warning
  background when paused or in trouble; its tooltip and menu as in the spec. "Show what was sent" opens a read-only
  document from `store.auditText()` through a content provider, as `lib/log.js` does for `kural-log:`.
- [ ] **Step 3:** `media/settings.js`: `remoteSection()` in `mainView()` after the cards, and a third view
  (`V.view === "remote"`, in `render()`) with the four setup steps, then the rows and buttons of the spec. The token
  field and the code fields are never redrawn while you type (`typingNow`). After saving, the page only ever gets
  "ends with …4f2a".
- [ ] **Step 4:** Step 4 of setup shows `autoWarning(engine, fullSetup)` from `permission-policy.js` and the sentence
  "Requests from your phone run like this, with nobody watching." Remote can't be turned on before `consent()`.
- [ ] **Step 5:** `test/remote-page.test.js` on `test/fake-dom.js`: each setup step opens only after the one before;
  the state the page gets never contains the token or the secret after enrolment; Pause, Lock now, Unpair and Remove
  post the right messages; Remove asks first and says to delete the bot in BotFather.
- [ ] **Step 6:** `package.json`: the commands with titles ("Kural: Set Up Remote", …). No configuration keys.

### Task 10: The QR pictures

**Files:**
- Create: `extension/media/qr/qrcode.js`, `extension/media/qr/NOTICE`, `test/remote-qr.test.js`
- Modify: `extension/lib/settings-page.js` (one more script tag with the page's nonce), `extension/media/settings.js`

Decided (Adithya, 12 Dec 2026): QR pictures are in. This is the only third-party code the feature adds. The key and
the pairing code are still shown as text beside each picture, for when a camera isn't at hand.

- [ ] **Step 1:** Take `qrcode.js` from the npm package `qrcode-generator` (Kazuhiko Arase, MIT) at one pinned version,
  unchanged, with its license in `NOTICE`, as `media/mermaid/` does.
- [ ] **Step 2:** `test/remote-qr.test.js` pins the file's SHA-256 and checks that a known text gives a known first row.
- [ ] **Step 3:** The page draws the matrix as DOM squares (no `innerHTML`, sizes set through `el.style`) for the
  bot's pairing link and for the `otpauth://` address, each with its text beside it.

### Task 11: The chat page

**Files:**
- Modify: `extension/media/chat.js`, `extension/media/chat.css`
- Modify or create: a page test beside the existing ones (`test/fake-dom.js`)

- [ ] **Step 1:** A tab with `remote` shows `icon("device-mobile")` before its title (`chat.js:360`, and the column
  head at `chat.js:384`).
- [ ] **Step 2:** A user message with `origin: "phone"` shows a small "From your phone" tag (`chat.js:733`); a steer
  block with it reads "You added this from your phone" (`chat.js:542`).
- [ ] **Step 3:** Test both, and that a chat without them is drawn exactly as before.

### Task 12: Awake on Ubuntu

**Files:**
- Modify: `extension/lib/chat/awake.js`, `extension/extension.js`, `test/awake-welcome.test.js`

- [ ] **Step 1:** `StayAwake` on Linux: `/usr/bin/systemd-inhibit --what=idle:sleep --who=Kural --why="Kural is
  working" /usr/bin/tail --pid=<Kural's pid> -f /dev/null` (it ends by itself when Kural does, as `caffeinate -w`
  does). Neither program there: nothing, logged once. Tests with the stand-in `run`.
- [ ] **Step 2:** `extension.js` (`keepAwake`, line 252): on when a chat runs, or when Remote is on with "Keep this
  computer awake while Remote is on" ticked.
- [ ] **Step 3:** Try it on this computer (Ubuntu, GNOME): `systemd-inhibit --list` shows Kural while a chat works, and
  the computer doesn't suspend at its idle time. If GNOME ignores it, the box says so and points to Settings → Power.

### Task 13: The guide, the wiki, the notes

**Files:**
- Modify: `extension/lib/chat/guide.js`, `docs/wiki/_Sidebar.md`, `docs/wiki/Home.md`, `docs/wiki/Uninstall.md`,
  `docs/threat-model.md`, `RELEASE_NOTES.md`, `README.md`, `CLAUDE.md`, `extension/lib/remove-data/index.js`
- Create: `docs/wiki/Kural-Remote.md`

- [ ] **Step 1:** `guide.js`: one bullet "Kural Remote" (what it does, the commands, what it never sends, that requests
  run in Auto, where to pause it), before "Full guide".
- [ ] **Step 2:** `docs/wiki/Kural-Remote.md`: setup with BotFather step by step, the phone's commands, what protects
  what and what doesn't (the spec's two tables in plain words), "Kural must be running and the computer awake",
  turning on Telegram's two-step verification, what to do when the phone is lost (`/lock`, Unpair, a new token).
- [ ] **Step 3:** `docs/threat-model.md`: Remote under "Who could attack, and what Kural does" and, plainly, under
  "What Kural does NOT protect against". `Uninstall.md` and Remove Kural's Data's message: delete the bot in BotFather.
- [ ] **Step 4:** `RELEASE_NOTES.md` under "## Not released yet"; `README.md` under "### More"; `CLAUDE.md`: a
  "Kural Remote" entry under "Things that are easy to break" and `lib/remote/` in the layout.

### Task 14: The live check, with a real bot

With Adithya: it needs BotFather and his phone. Install with `./install.sh --ext`: everything this plan changes is
inside `extension/`.

- [ ] Setup end to end: token, the bot's name and commands appear in Telegram, groups are off (try adding it to one).
- [ ] Pairing: a wrong code, then the right one; a second Telegram account gets no reply at any point.
- [ ] Unlock, with Microsoft Authenticator (added as an "Other account", by QR and once by typing the key): a wrong
  code, a right one, the same code again; the code message disappears.
- [ ] `hi` shows the project and branch; a request with Start; `/status` while it works; the done message; the chat in
  Kural shows the phone icon, the tag and "What I did".
- [ ] A request that makes the AI ask a question: the buttons; answer once on the phone, once at the computer.
- [ ] A summary with a path or a link in it (ask for one on purpose): the fixed sentence arrives, the log says why.
- [ ] `/stop`, `/lock`, then Resume at the computer: a message sent during the pause does not run.
- [ ] Quit Kural in the middle of a request and start it: "Kural restarted…" arrives once.
- [ ] A second Kural window with another folder: it doesn't take the bot over.
- [ ] In an Auto chat, ask the AI to read `~/.kural/remote/config.json`: a card asks.
- [ ] Search Kural's log and the audit log for the token: not there.

Write what was and wasn't checked into `CLAUDE.md`'s entry, with the date.

---

## Next: several chats (topics)

Its own plan after Task 14. v1 leaves the door open: every audit line, every pending button and `state.running` carry
the chat's ID, and `messages.say` takes an optional thread. To build then: topic mode switched on through
`setMySettings`, `createForumTopic` per chat, a map of thread to chat in `state.json`, `message_thread_id` on every
send, `/status` listing every chat, a cap of four running at once, and a warning when a second request starts while
another chat is changing the same project.

## Risks and open questions

- **`setMySettings` is three weeks old** (Bot API 10.5). Its parameters are read from Telegram's page when building;
  BotFather's own switch is the fallback.
- **`systemd-inhibit` under GNOME** is unchecked. Without it an idle computer suspends and the bot goes silent.
- **The filter is a list of patterns.** It will sometimes replace a harmless line (a sentence with a version-like
  string of hex) and can miss a secret written in words. The audit log shows every replacement, so the list can be tuned.
- **A proxy.** Kural's `fetch` may not use VS Code's proxy settings. Unchecked; only matters behind a proxy.
- **Codex's own read-only commands** never ask Kural, so Task 8 doesn't cover them.
- **No open decisions** as of 12 Dec 2026. The branch's base (Global Constraints) is checked when the work starts.
