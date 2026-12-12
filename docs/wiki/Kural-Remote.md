# Kural Remote

Use Kural from your phone through a Telegram bot of your own: say hi, see which project the computer has open, start a
request, answer the questions the AI asks, and get a message when it's done or needs you.

One computer has one bot. A second computer gets a bot of its own; on your phone each is its own Telegram chat.

> [!WARNING]
> Requests from your phone run in **Auto**: commands without asking, connectors, Kural's browser and your linked
> devices, with nobody watching. A web page, a ticket or a file that tricks the AI is not stopped by the pairing or the
> unlock code. Use it on a computer and projects where that's fine.

## Set it up (at the computer)

Open **Kural Settings → Remote → Set up** (or Command Palette: **Kural: Set Up Remote**). Open the project folder you
want to use from your phone first, and trust it: requests work in that project.

1. **Make the bot.** In Telegram, open **@BotFather** (Kural has a button for it) and send `/newbot`. Give it any name
   and a username that ends in `bot`. BotFather answers with a token: a long line with a colon in it. Paste it into
   Kural with the name you want to see in your chat list (for example "Adithya's Home Server") and press **Check the
   token**. Kural names the bot, sets its commands and turns off what it doesn't need: groups, inline mode, guest
   queries, talking to other bots. If Telegram doesn't let it turn groups off, Kural says so: in BotFather send
   `/setjoingroups`, pick the bot, then **Disable**.
2. **Pair your phone.** Press **Show a pairing code**. On your phone, scan the QR picture and tap **Start**, or send
   `/pair` and the code to your bot. The code works once, for 10 minutes. Kural then asks you at the computer who sent
   it (name and Telegram ID): say yes only if it was you.
3. **Unlock code.** Press **Show the key**. In **Microsoft Authenticator**: **+** (Add account) → **Other account**,
   then scan the QR picture (or type the key). Any authenticator app works: Google Authenticator, Authy, 1Password.
   Type the 6-digit code it shows to check it. Kural shows the key only now.
4. **What it may do.** Read it, then **Turn on Kural Remote**. The bot sends "… is connected".

Turn on Telegram's own **Two-Step Verification** (Telegram → Settings → Privacy and Security): Kural can't check it,
and it protects the account your bot listens to.

## On your phone

| You send | What happens |
|---|---|
| `hi` or `/status` | The bot's name, the project and its branch, what the chat is doing, locked or unlocked |
| `/unlock 123456` | Your authenticator code: requests work for 48 hours. The bot deletes your message. Five wrong codes in a row turn Remote off. |
| a request in plain words | It goes to the chat at once: "Started." While the chat works, it's added to the running answer. |
| a photo or a document | Attached to the request, with its caption as the words (see below) |
| a reply while a question waits | Your answer to that question |
| `/model` | The chat's model, and the others as buttons (Auto too): tap one to switch |
| `/chats` | The other chats open in this window as buttons: tap one and the phone talks to it from then on |
| `/undo` | "Undo the last answer's changes to 3 files?" with **Undo** and **Keep** |
| `/new` | The next request starts a new chat |
| `/stop` | Stops the running request |
| `/lock` | Stops it and turns Remote off until you turn it on again at the computer |

`hi`, `/status`, `/stop`, `/lock` and `/unlock` work while it's locked. Requests, files, answers, `/model`, `/chats`,
`/undo` and `/new` need the unlock code.

### Photos and documents

Send a screenshot, a photo, a PDF, or a text or code file (`.txt`, `.md`, `.json`, `.js`, `.py`…), up to 20 MB each
(Telegram's limit for bots). The caption is your request; without one, the AI just has a look. Several photos sent
together go as one request. They're attached like **+ → Add files** at the computer, so the chat shows them.

Kural checks that each file really is what it says (a picture's or PDF's first bytes, text that is valid text); a file
that isn't, or another kind (a zip, a program, a video), is left out and the bot says so. Telegram can read what you
send it.

### Switching chats and models

`/chats` lists the chats open in this Kural window. The one you pick keeps its own mode and model: if it's in
**Multi-agent**, its commands wait for your OK at the computer; a new chat from the phone is in **Auto**. The phone icon
moves to the chat the phone talks to. `/model` changes that chat's model, as the model menu would.

The bot tells you:

- **Done**: how long it took, files changed, commands run, and one sentence about what it did. Makes a sound.
- **A question**: the AI's question with a button per option (one question, up to six options). A bigger one: "A
  question is waiting in Kural."
- **Waiting at the computer**: an approval Kural still asks for (Kural Remote's own keys, a change to Gemini's approval
  gate), a plan, a login.
- **Stopped**, or **Stopped with an error** (only what kind: not the error itself).

Progress messages are silent; done, questions, errors and "Remote is off" make a sound.

## In Kural

- The phone's requests go into one chat tab of their own, with a phone icon. Your messages from the phone say "From
  your phone". You can carry on in that chat at the computer. Files changed, Undo and Restore code work as usual.
- The status bar shows a phone icon and **Remote** while it's set up (amber when it's off). Click it: **Pause** or
  **Turn on**, **Lock now** (your phone needs the code again), **Show what was sent**, Remote's settings.
- **Show what was sent** lists every message in and out, and where the filter replaced a sentence, with the reason.

## What the bot never sends

Code, file paths, web addresses, stack traces, error text, and anything that looks like a key or token. When the AI's
sentence has any of these, the bot sends a fixed sentence instead ("Details are in Kural."). Messages have no link
previews and can't be forwarded. This guards against accidents: someone who writes the request can still ask the AI
to spell a secret out in words.

Telegram can read what you and the bot write: bot chats aren't end-to-end encrypted.

## What protects what

| If… | Then |
|---|---|
| a stranger finds your bot | They get no answer, whatever they send. Kural counts them on its page. |
| someone gets into your Telegram account | They still need your authenticator code. Five wrong codes turn Remote off. |
| your phone is taken while unlocked | Send `/lock` from another device, or **Pause** at the computer. Then **Unpair**. |
| a message arrives late (Kural was closed) | Messages older than 10 minutes aren't acted on: send it again. |
| you turn Remote on again after a pause | Anything you sent while it was off is skipped, never run. |
| the bot's token leaks | It can't make Kural act. If someone else reads the bot's messages, Kural turns Remote off and says to make a new token in BotFather (`/revoke`). |
| the AI tries to read Remote's keys | Kural asks you first, in every mode, Auto too. |

The token, the pairing and the unlock secret are kept in `~/.kural/remote` (only you can open it), not in VS Code's
settings: a project's settings or an imported settings file can't switch Remote on.

## Good to know

- **Kural must be running, and the computer awake.** Tick **Keep this computer awake while Remote is on** (Mac and
  Ubuntu) or set the computer not to sleep.
- **One window serves the bot**: the one with the project folder you turned Remote on in. Another Kural window doesn't
  take it over.
- **One chat at a time** for now. Several chats from the phone (Telegram topics) come next.

## Remove it

**Kural Settings → Remote → Remove** deletes the token, pairing, unlock secret and log from this computer. Then in
BotFather send `/deletebot` and pick the bot, and remove its entry from your authenticator app.
