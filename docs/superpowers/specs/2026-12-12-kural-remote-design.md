# Kural Remote: design

Adithya, 12 Dec 2026. Decided in a question round that day; nothing is built yet.
Plan: `docs/superpowers/plans/2026-12-12-kural-remote.md`.

## What it is

Kural Remote lets you use Kural from your phone through a Telegram bot. You say hi, see which project the computer has
open, start a request, check on it, answer a question the AI asks, and get a message when it is done or needs you.

One computer has one bot (this one: "Adithya's Home Server"). A second computer gets its own bot.

## Decisions

| Topic | Decision | Who |
|---|---|---|
| Where the bot runs | Inside Kural's extension. Outbound HTTPS long-polling to Telegram only. No local WebSocket server, no separate daemon, no open port. | proposed, accepted |
| Who may use it | One Telegram account, paired with a one-time code that is confirmed at the computer. Only its numeric ID, only in a private chat. | proposed, accepted |
| Unlock | A 6-digit code from an authenticator app, valid 48 hours. | Adithya |
| What a phone request may do | Everything an Auto chat may: commands run without asking, dangerous ones too. | Adithya |
| Reach | Everything his chats have: connectors, plugins, Kural's browser, linked devices, any of his AIs. | Adithya |
| Where changes land | In the project, with Files changed, Undo and Restore code. | Adithya |
| "Done" message | Time, files changed, commands run, plus one line the AI wrote if it passes the filter. | Adithya |
| Several chats | One chat first. Topics (one per chat) are the step right after v1. | Adithya |
| Setup pictures | QR pictures for the pairing link and the authenticator key, drawn by one small vendored MIT file pinned by its hash. The text stays beside them. | Adithya |
| Authenticator app | Any standard one. He uses Microsoft Authenticator. | Adithya |

He was shown a command sandbox, "risky commands wait", "no commands from the phone" and "project only" and turned them
down: it is his hobby computer and he wants real work done while he is away. Don't re-open these.

### Defaults (not asked one by one; change them by saying so)

| Topic | Default |
|---|---|
| Phone chat | Its own chat tab in Auto. `/new` starts a fresh one. |
| Model | The same choice a new chat at the computer gets. |
| Before a request starts | Nothing: it goes straight in (Adithya, 12 Dec 2026, after trying it: the Start question went away). |
| While locked | `hi`, `/status`, `/stop` and `/lock` work. Requests and answers need the code. |
| Unlock after a Kural restart | Kept until its 48 hours end. |
| Wrong codes | Five in a row turn Remote off until you turn it on at the computer. |
| `/lock` | Stops the running request, turns Remote off. Only the computer turns it on again. |
| Sounds | Done, a question, an error and "needs you at the computer" make a sound. Everything else is silent. |
| Awake | The computer stays awake while a chat works (new on Ubuntu). A box in Remote's section keeps it awake whenever Remote is on. |

## Not in v1

- Several chats at once (topics): next step, below.
- Other projects than the one the serving window has open.
- Approving a command or a file from the phone. Never: together with editing it is a remote shell.
- Voice messages, videos and other files from the phone. (Photos and documents came in after v1: below.)
- Sending code, diffs, paths or raw errors to the phone.

## How it works

```mermaid
flowchart LR
    Phone["Your phone (Telegram)"] <--> TG["Telegram's servers"]
    TG <-->|"outbound HTTPS, long-poll"| Remote["Kural Remote (inside Kural)"]
    Remote -->|"gate: paired ID, unlock code"| Chat["The phone's chat (Auto)"]
    Chat -->|"done, question, error, needs you"| Filter["Filter + fixed messages"]
    Filter --> Remote
```

One Kural window serves the bot: the one with the project folder you turned Remote on for. Telegram allows only one
reader per bot, so a lock file with a heartbeat decides, and no other window takes over by itself (a request would land
in another project). Kural closed, or that window closed: nothing answers, and messages older than 10 minutes are
dropped when it is back.

## On the phone

| You send | What happens |
|---|---|
| `hi`, `/start`, `/status` | The bot's name, "Kural is running", the project's folder name and branch, what the chat is doing, locked or unlocked. |
| `/unlock 123456` | Unlocks requests for 48 hours. The bot deletes your code message. |
| plain text, chat idle | Sent to the phone's chat at once: "Started." |
| plain text, chat working | Added to the running answer, as Enter does at the computer: "Added to the running request." |
| plain text, a question waiting | Your answer to that question. |
| a button under a question | Your pick. |
| `/new` | The next request starts a fresh chat. |
| `/stop` | Stops the running request. |
| `/lock` | Stops everything and turns Remote off until you are at the computer. |

The bot's messages are fixed sentences with a few checked fields (see "The filter"). No emoji.

```
You:  hi
Bot:  Adithya's Home Server
      Kural is running. Project: kural (branch main).
      Idle. Locked: send /unlock and your 6-digit code.

You:  /unlock 482913
Bot:  Unlocked for 48 hours.

You:  add retry logic to the websocket client
Bot:  Started. I'll message you when it's done or needs you.

Bot:  Question: retry forever, or give up after 5 tries?
      [Forever]  [5 tries]

Bot:  Done in 6 min. 2 files changed, 14 commands run.
      Added exponential backoff to the client's reconnect.
```

## In Kural

**Kural Settings, a "Remote" section** under the AI cards. Not set up: one line and a Set up button. Set up:

```
Remote (Telegram)                                       On   [Pause]
Bot          Adithya's Home Server  (@adithya_home_bot)
Paired with  Adithya on Telegram
Project      kural  (this window)
Unlock       authenticator code, every 48 hours · unlocked for 41 more hours
Requests     run in Auto: commands without asking, everything your chats have
[ ] Keep this computer awake while Remote is on
[Lock now]  [Show what was sent]  [Unpair]  [Remove bot]
```

**Setup**, one page, four steps, each checked before the next opens:

1. **Make the bot.** Telegram only lets you create a bot in BotFather. Kural opens BotFather, you send `/newbot` and
   paste the token. Kural checks it, sets the bot's name, description and command list, switches "can be added to
   groups" off and removes any webhook.
2. **Pair your phone.** Kural shows a code and a QR picture of the bot's link. You send `/pair 7319-4402` (or scan and
   tap Start). Kural shows who asked, with the numeric ID: "Is this you? [Yes, pair] [No]".
3. **Unlock code.** Kural shows a QR picture and the key for your authenticator app. You type one code to prove it works.
   Any authenticator app works, because it is the standard 6-digit, 30-second code: Microsoft Authenticator (Add
   account → Other account), Google Authenticator, Authy, 1Password. Adithya uses Microsoft Authenticator. Its "Approve"
   pop-up only exists for Microsoft sign-ins, so Kural always asks for the 6 digits.
4. **What it may do.** Kural shows Auto's own warning text and "Phone requests run like this, with nobody watching".
   You confirm. Then the bot sends "Adithya's Home Server is connected."

**Status bar:** a phone icon and "Remote" while it is on (amber when paused or when something is wrong). Hover: bot,
who is paired, locked or unlocked, last message. Click: Pause, Lock now, Show what was sent, Remote's settings.

**The phone's chat:** a normal chat tab with a phone icon; your phone messages carry a "From your phone" tag. You can
carry on in it at the computer.

**Command Palette:** "Kural: Set Up Remote", "Kural: Pause Remote", "Kural: Resume Remote", "Kural: Show What Remote Sent".

## What protects what

| Threat | Control |
|---|---|
| A stranger finds the bot and messages it | Dropped without a reply. Before pairing only a correct `/pair` code counts, and it still needs your click at the computer. |
| Someone gets into your Telegram account | They still need the authenticator code. A code works once, five wrong ones turn Remote off. Within an unlocked 48 hours they have what you have. |
| Your phone is taken while unlocked | `/lock` from any device of yours, or Pause at the computer. |
| A request sent earlier runs late, or twice | Messages older than 10 minutes (Telegram's clock) are dropped. An update's number is saved before it is acted on. |
| A pocket send | Nothing stops it (Adithya chose no Start question): /stop, and /undo for its changes. |
| An old button | One-time button IDs that expire. The sender is checked on buttons too. They die when the card is answered at the computer. |
| Code, paths, secrets, raw errors reach Telegram | Fixed messages. Free text passes the filter or is replaced by a fixed sentence. Command text and error text are never sent. |
| A link in a message makes Telegram fetch a stranger's address | Any web address fails the filter. Link previews are off on every message. Plain text, no formatting mode. |
| The bot token leaks | It can't make Kural act (only Telegram's own updates from your ID count). It lets someone read and answer as the bot: Kural checks for a webhook or a second reader and says "make a new token". |
| The AI reads or changes Remote's keys | Remote's folder asks before any AI read or write, in every mode, Auto too (best effort for commands). |
| A project's settings or an imported settings file switches Remote on | Remote has no VS Code settings. Its state is only in its own folder, changed only on its page. |

### What nothing here protects against

With Auto and full reach, a phone request can do anything your user account can. If a web page, a ticket or a file
tricks the AI while nobody is watching, the pairing and the code don't help: that is Auto's own risk, with only a
one-line summary on the phone. The full record (every command, "What I did") is in the chat at the computer. Kural's
own rules stay: the AI never publishes, posts or sends anything in Kural's browser, a change to Gemini's approval gate
asks, and cards that still ask wait at the computer.

Telegram bot chats are not end-to-end encrypted: Telegram's servers can read what you type and what the bot sends.

## The gate: who may do what

| State | A stranger | You, locked | You, unlocked |
|---|---|---|---|
| Not paired, no pairing open | dropped | dropped | n/a |
| Pairing open (10 minutes, 5 tries) | only a correct code is noticed | same | n/a |
| On | dropped | `hi`, `/status`, `/stop`, `/lock`, `/unlock` | everything |
| Paused or off | not polled | not polled | not polled |

Counted as "you": `from.id` and `chat.id` equal the paired ID, the chat is private, the sender is not a bot. Never the
username. Dropped whoever sends them: edited messages, forwarded messages, messages sent through another bot, anything
that is not plain text (photos, files, voice, stickers, locations, contacts). Nothing from Telegram is saved to disk
except the audit log's line.

## The filter

Every sentence the bot sends is a fixed template. A field is either Kural's own number or word (a duration, a count, a
fixed "last step" such as "running a command"), a name (project, branch, bot: letters, digits, spaces and `._'()-`, at
most 60 characters, else a neutral word), or free text the AI wrote (the done line, a question, an option).

Free text is sent only if nothing below matches; otherwise the fixed fallback goes out and the log says why:

- a code fence, an indented code block, a diff header (`@@`, `+++`, `---`)
- a path: POSIX (`/home/…`, `/var/…`, `~/…`, `./…`), Windows (`C:\…`), `file://`
- a web address or a bare domain with a path, `www.`, `t.me/`
- a stack frame: Node (`at x (file:line:col)`), Python (`Traceback`, `File "…", line N`), Rust (`panicked at`), Java
- key-like text: `sk-`, `ghp_`, `github_pat_`, `AKIA`, `xox?-`, `-----BEGIN`, a JWT, 32+ hex or 40+ base64 characters
- control characters and text-direction marks

Length: the done line 300 characters, a question 300, an option 60, a whole message 800.

The filter guards against accidents. It is not a wall: someone who writes the prompt can ask for a secret in plain words.

## Where things are kept

`~/.kural/remote/` (folder 0700, files 0600), shared by every Kural profile because the bot belongs to the computer:

- `config.json`: the bot token, the bot's ID and names, the paired account, the unlock secret, the project folder, your choices.
- `state.json`: the last update number, unlocked-until, wrong-code count, the running request, pending buttons.
- `serving.json`: which window serves (pid, folder, heartbeat).
- `audit.log`: one line per message in and out, and what the filter replaced (the reason, not the text).

`~/.kural` is already wiped by "Remove Kural's Data". The bot itself lives on at Telegram until you delete it in BotFather.

## Things that break easily

- **One reader per bot.** Two readers get "409 Conflict". A short one after a window reload is normal: only one that
  lasts a minute is reported.
- **Pending messages after a pause.** On Resume everything waiting at Telegram is skipped, so nothing sent during the
  pause runs.
- **The desktop notification's early return.** `ChatView.notify` returns when you are looking at the chat. The phone's
  event has to be raised before that check.
- **The files count.** `finishReply` notifies before `finishTurn` fills `reply.changes`.
- **Stop and queue.** A stopped answer and an answer with a queued message send no "done": Remote reports "Stopped" itself.
- **Questions.** A card can carry four questions and multi-select. v1 relays one single-choice question with up to six
  options; anything else is "A question is waiting in Kural."
- **Sleep.** An idle computer that suspends can't be reached. Keep-awake is new on Ubuntu and must be tried on GNOME.
- **Bot API 10.5** (22 Nov 2026) is three weeks old: `setMySettings` and the changed `getMe` answer are read defensively,
  with BotFather's own switch as the fallback.

## After v1: files, model, chats, undo (Adithya, 12 Dec 2026)

After the basics worked on his phone: no Start question; photos and documents; /model, /chats and /undo.

- **Files** (`lib/remote/files.js`): a photo (the biggest size under 20 MB) or a document whose name or type says
  picture, PDF, or text/code. The gate takes them like a request (unlocked, fresh, from you; a caption is never a
  command). The service downloads each (`getFile` + the file address; ≤ 20 MB), checks the bytes (`sniff`: picture and
  PDF magic, text = UTF-8 without NUL), names it safely (`safeName`) and sends them with the caption through
  `chat.remoteSend(text, {files})` → `attachments.addData`. An album (one `media_group_id`) waits 1.5 s for the rest and
  goes as one request (≤ 10). Anything refused: "Left out N files: …".
- **/model**: the ready models (not Tab-only), Auto first when the Model Router is there; a pick = the model menu's
  switch for the phone's chat (`chat.remoteSetModel`).
- **/chats**: the chats open in this window (not other workspaces'); a pick moves `tab.remote` (the phone icon) there.
  It keeps its own mode and model (a Multi-agent chat's commands wait at the computer, and the phone is told). The
  chat's instructions say whether its requests come from the phone (`instructionsOf.remote`: the next message tells
  both chats what changed).
- **/undo**: the phone's chat's last answer with pending changes; Undo / Keep buttons; refused while it works
  (`chat.remoteUndo` = Undo all on its Files changed card).

## Next: several chats (topics)

Telegram has topics inside a private chat with a bot (Bot API 9.3), the bot can create them (9.4) and switch topic
mode on itself (10.5). Each topic becomes one Kural chat; General keeps `hi`, `/status`, `/new`, `/unlock`, `/lock`.
v1 prepares for it: every record and every outgoing message carries the chat's ID, and the message functions take an
optional thread. To decide then: a cap on chats running at once (four), and a warning when a second request starts
while another chat is changing the same project.

## To check live (not provable in tests)

- A real bot: the setup calls, pairing, unlock, a request, a question, done, `/lock`.
- `setMySettings` on the real API.
- A restart of Kural in the middle of a request.
- Two windows, and the same token on a second computer.
- Keep-awake on Ubuntu with GNOME (`systemd-inhibit`).
