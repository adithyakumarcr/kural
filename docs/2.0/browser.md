# The AI uses the browser: the design (28 Dec 2026)

For the builders of twelfth-round.md, point 9. What is marked **(tried)** was proven on Linux with the Electron of this build (43.7.3, Chromium 150) and `frame/window.js`, on test pages of 127.0.0.1. Not tried: a Mac, Windows, Wayland, real websites, a real Claude or ChatGPT.

## 1. What the trial showed

| Question | Answer (tried) |
|---|---|
| A page works while its view is hidden, another view has the keyboard, the window is minimised or hidden | Yes, with all four: the view **is a child of the window** (`frame.add`), `backgroundThrottling: false`, `Emulation.setDeviceMetricsOverride`, `Emulation.setFocusEmulationEnabled`. Then 60 frames a second, timers on time, clicks and typing arrive, `isTrusted` is true. Without the size the page is 0 x 0; a view outside every window takes no click at all |
| It never takes the keyboard | 40 clicks and typings in a hidden page while a person typed 60 letters in Kural: none lost, none in the wrong place, no focus event |
| Pictures | Hidden: `wc.capturePage()` 10 to 20 ms, always the newest state, also minimised and while a dialog waits. (`Page.captureScreenshot` needs 0.6 to 2 s there.) Shown and made smaller: `Page.captureScreenshot` 70 to 80 ms in full size, but the page is drawn big for a moment and the person sees it jump. So `capturePage`, as small as it is there; the AI hears its size, and `at` counts in it. Only where the page is drawn at less than 45 % is the full one taken |
| Shown at once | `frame.show(view, {focus: false})`: 65 ms, the same page with everything in it |
| A person or the AI? | Keys: `before-input-event` comes only for real keys. Mouse: `before-mouse-event` comes for both, with x and y: a press that Kural did not announce itself is the person's |
| Size | A width of a phone and "1280 wide, drawn at half size" work hidden and shown. CDP's x and y count **after** the scale: page position x scale. The size survives another site and a crash |
| Dialogs | Kural's own listener for `-run-dialog` replaces Electron's box: nothing is shown, the page waits, the answer may come later. Only one may answer (not `Page.handleJavaScriptDialog` as well) |
| Leaving with unsaved text | `will-prevent-unload`: without a yes the page stays as it is |
| Windows, file fields, downloads | `setWindowOpenHandler` gets it; `Page.setInterceptFileChooserDialog` stops every file window, also the newer pickers; a download is held (`setSavePath`, `pause`) and goes on after a yes |
| **Printing** | `print()` opened the system's window with a real printer in it, from a hidden page. An injected script (`Page.addScriptToEvaluateOnNewDocument`) that replaces `print` and `execCommand("print")` stops it, in frames too |
| Frames of other sites, closed shadow roots | The outline shows them (a frame has a session of its own, `Target.setAutoAttach`), a click at the position in the main page arrives in both |
| Requests | `session.webRequest.onBeforeRequest` sees address, method, body and page, also of WebSockets and beacons, and **can hold one until Kural answers** (tried with 0.8 s; minutes not tried) |
| Forms | A form that is cancelled there leaves an empty error page: what was filled in is lost. Held with `Fetch` (type Document) and refused with an empty **204** the page stays with its text |
| Beside DevTools and Design | Both work at the same time, in either order |
| Memory | A small page: a process of its own with 16 MB; ten pages 12 processes, no measurable work while idle; 1.5 s after `close()` the number of processes is what it was before. Heavy sites: not measured |

Order that matters: load `about:blank` first, then attach and set up, then the address (without it `Page.enable` never answers).

## 2. One component

**A page is one thing, whoever uses it.** `frame/page/` has one class for "a page in a view": session, size, address, errors, pointing. The preview is a page whose hand is the person's; the AI's page is one whose hand is the AI's until the person touches it. There are separate views (the AI does not click in the page the person works in), at most one for each chat and each agent.
In the panel it is one place, too: the tab stays **Preview**. If the chat has a page of the AI, that one shows; the menu with the address offers both ("weld-panel", "Kural's page: wiki.example").

**Sessions.** The project's app (this computer) uses `persist:kural-preview`: the person is signed in there already. Everything else: one session in memory, `kural-web`, for all chats, gone when Kural closes. When a page goes from one kind to the other Kural makes a new view in the same place; a view never changes its session.
**Life.** It opens with the first `browser_open`. An agent's page closes with the agent. A chat's page closes ten minutes after its last answer when nobody sees it, with the chat, and when its project is closed; the address is kept, and the tool says that the page had to be opened anew. No limit on the number; when memory is short the next one waits, by the same rule as agents (point 5).

## 3. Three tools

They stand in the server `kural` that a chat has already (`ai/mcp.js`) and in ChatGPT's list (`chatgpt/tools.js`), from one file. About 560 tokens for all three; 1.x had 14 tools.

- `browser_open {url?, go?: back|reload|close, width?: full|tablet|phone}`: without an address the project's app. If it does not run: the same question as for its command in Bash, then Kural starts it.
- `browser_look {find?, picture?, wait?}`: the outline as text, each part with a number; errors and failed requests since the last look. A picture only when asked for. `wait`: until a text is there, 15 s at most.
- `browser_act {fill?: [{part, value}], then at most one of: click, key, scroll, file: {part, path}, answer: ok|cancel, at: [x, y] or [x, y, x, y]}`: a whole form in one call, one action that counts. It returns only what changed in the outline. `at` is for drawings and maps: a click, or with four numbers a drag.

A number belongs to one element as long as the page lives and never to another. A list (`select`), a date and a colour are set by value, never by a click: their small windows could open on the person's screen.
There is no tool that runs JavaScript. An address other than http and https is refused (`javascript:`, `file:`, `data:`, `mailto:`).
**Sizes.** Outline 12,000 letters, then "more: use find or scroll"; a text 300, an entry 200; a result of `act` 4,000; the last 10 errors of 300 each; a picture 1024 wide, JPEG. `fill` 40 parts, 10,000 letters each.
**In the prompt** (one sentence, both AIs): after changing a page of the project look at it with the browser, use what you changed, read its errors, then say it is done. The project's app needs no other words.

## 4. What the person sees

**Panel** (Preview.vue): the page, above it the bar that is there (address, reload, width). Below the bar one calm line while the AI has it:

| State | Line | Button |
|---|---|---|
| works | "Clicks Save", "Fills in 4 fields", "Reads the page", with the running slash | Stop (the chat's own) |
| waits for a yes | "Waits for your answer in the chat" | the card is in the chat |
| the person clicked or typed in it | "You have the page. Kural waits." | Go on |
| a password, code or card number is needed | "Type your password. Kural doesn't see it." | Go on |
| done | the page's title, quiet; the page stays as it is and is the person's | |
| did not load, crashed | the reason in plain words, an empty panel is never left | Try again |

- **It opens by itself** once in a chat, when the person looks at this chat, nothing else is at the right and the window is not narrow. If they close it, it stays closed in this chat. In another chat or project nothing opens and nothing moves; the tab's sign says that the chat works, as always.
- **A pointer** (Kural's teal, 18 px) glides to where the AI clicks, a ring at the click, 200 ms; with "reduce motion" it only stands there. It lives in Kural's world of the page, takes no clicks and is not in pictures. Hidden pages have none and lose no time by it.
- **Size.** "Full" for the AI's page is 1280 wide while it is hidden. Beside the chat it is as wide as the panel, at least 1024, and then drawn smaller: they see exactly what the AI sees, and can read it. When the size is another than in the AI's last picture, a point in that picture is refused.
- **The bar** has what the preview has: Reload, Design (the project's app only, never a website), Width, and "1 error in the page, Fix it". They rest while Kural works. When the app of the page doesn't run, the button starts it and the page comes by itself. Where no page is (it still comes, or failed) Kural's own ground stands, not a white room.
- **Design** is the one way to point, in the app and on Kural's page, with the same button and Ctrl/Cmd+Shift+D. What waits belongs to the app: it is there on both. When Kural begins to work in the page, Design ends: what was tried goes (Kural sees the page as it is), notes, drawings and half a line stay, and their number stands on the button. Nothing comes back by itself. Pressing Design while Kural works takes the page, as a click in it does; "Go on" or a message gives it back. While something waits in the app, a page Kural opens doesn't take its place: the chat's line and the menu lead there. The frame decides what gets Design (`mine` in `preview.js` and `page/index.js`), and ends it when the page leads to a website.
- **The person takes over** with a press or a key in the page (moving and scrolling is only looking). The running step ends, the next one waits, open. "Go on" or their next message gives it back, and the tool says: the user used the page, look again.

**Chat**: one line for each piece of work (from the first call until the AI writes text or changes files): "Looked at weld-panel, 6 steps" with up to 4 small pictures (after opening, after a click that changed much, the last). A click on the line shows the steps in words; on a picture, the picture. States: works, waits, done, stopped, failed with the reason. New item `{k: "page", t, site, url, state, steps: [t], pics: [path], ms}`; at most 60 steps and 12 pictures, in the chat's own folder, gone with the chat. What was typed is never in it, only "Fills in Name, Street".
**An agent's** line stands in its own chat, its page is seen there; its questions come to the lead's card as today.
**Keyboard and screen reader**: the state line is `role="status"`; Stop and Go on are ordinary buttons. **Voice**: nothing new, a sentence is a message.

## 5. Asking

Kural finds out **before** the call what it would do: the host asks the frame for the facts (`about`: site, kind of address, label, role, what is around it, unsaved text), gives them to `permission-policy.js`, and that decides (new file `policy/browser.js`, called beside `onOther`). A yes is for exactly these facts: at the click the frame looks again, and if element, words or address are different, nothing is clicked ("The page changed, look again").

| Call | Project's app | Website | In the network |
|---|---|---|---|
| open, look, scroll, back | free | once per site and chat; Auto: free | section 6 |
| fill, choose, a plain click | Agent, Auto: free. Plan: refused | the same, after the site's yes | section 6 |
| submit, discard | free | each time, Auto too | each time |
| leave with unsaved text | free | each time; Auto: free | each time |
| pay, delete, accept terms, sign out | each time; Auto: free | each time, Auto too | each time |
| publish, post, share, send | refused | refused | refused |
| a file from this computer | in the project or attached: free | each time, with name and site; never a secret file | each time |
| password, code, card number | refused: the person types | the same | the same |
| a download | each time; saved in Downloads, never opened | the same | the same |

- "Always in this chat" exists only on the site's card, for websites. A site is the host with its port; signing in at another host asks for that one.
- Free in their own app although the wish says "each time" for submit and discard: otherwise the AI could not try a form without ten questions. Pay and delete stay.
- Permissions (camera, place, notifications, full screen, clipboard reading) are refused while the AI has the page. A new window opens in the same page. Printing does nothing. Another program is never started. A certificate that is wrong is shown as an error, never passed.

**Never publish**, in three places: (1) the words of `extension/lib/browser/guard.js` (13 languages) and about 20 more languages on the element, on everything clickable around it, on Enter in a box for messages and on the page's own questions; a button without words beside something being written is refused as well. (2) The page's requests while the AI has the hand: any method but GET, HEAD, OPTIONS whose path or GraphQL name says it (publish, share, send, tweet, repost; create or add with post, comment, reply, message, story; Instagram's `configure`) is stopped, unless it says draft, and the AI and the person are told. On a website a like, a follow, a new comment (`POST …/comments`) and `status: published` count, too. Every other request may go: search, saving a draft, counting. Kural can't know every site, so (1) counts most. (3) A form that sends itself (a POST that loads a page) without a yes is held and asked about.
From the moment the person takes the page, all three are off: their own click on Share works at once. After the answer has ended they stay on until the person touches the page; nobody is asked then, it is refused.

## 6. Machines

Kinds of address, by `hosts.js where()`: **here** (this computer), **near** (private address, bare name, .local, .lan, .corp …), **far**. A name that looks public is looked up first (`session.resolveHost`); if it leads into the network it is near.

**A page that is near.** The first card is held (as for a robot today): "Open 192.168.1.50? Something may move there." It has a second button, "It is only a website": then it counts as a website in this chat (a wiki, a ticket system), but the words below still ask with the held key. Without that, each opening, click, fill, key and drag is a held yes of its own, in Auto too. Looking, scrolling and pictures of a page that is open are free.

**The project's app** counts as a **machine page** when one of these is true: its title, address or outline has a strong word; it asks for something near; it uses rosbridge (port 9090, roslib); the chat works on a computer that can move something.
- *Strong words*: robot, weld, arc, jog, joint, TCP, gripper, servo, torque, spindle, motor, axis, conveyor, valve, pump, heater, laser, brake, PLC, drive, actuator, e-stop; schweissen, verfahren, Greifer, Achse, Antrieb, Roboter, Freigabe, Förderband. A button with one asks everywhere, also in an app that is no machine page.
- *Weak words*: start, run, go, move, home, open, close, on, off, enable, reset, write, load, execute, set, stop; starten, fahren, einschalten, senden. They ask on a machine page. (Stop too: a stop can open a brake.)
- On a machine page only these go without a question: links and tabs, opening and closing a part, typing into a text field. Everything else (a button without known words, a switch, a slider, a number field, arrow keys, Space, Enter, a drag, a point in a drawing) asks: **Kural can't tell**.

**Requests, while the AI has the hand** (`gate.js`, held until the answer, refused after Stop):
1. A website to here or near: refused. No page of the web gets into this network through the AI.
2. The project's app to a near address: the first request to each host is held and asked (held key). The yes covers reading (GET) and the connection itself as long as the page is open. Anything that writes there needs the yes of the click it comes from: it counts for 5 s, for this page, and once.
3. The project's app to its own server with something that writes and a strong word in path or body: the same. On a machine page a weak word is enough ("POST /api/start").
4. Reading that starts something ("GET /jog?x=1", "/robot/start", also as a picture): the same. Small boards and old panels do that.
5. The end of a movement ("/jog/stop") never waits after a start that went. When the button is let go while its start still waits for the answer, the start is refused.
6. At most four things wait at once; the rest is refused.
What was sent through an open WebSocket can't be held; so a click on a page that has one is judged by "machine page", before it.
The card says what the page is, what is clicked and to where: "Click Jog X+ on weld-panel? It may move a machine." One yes, one click. Kural is not a safety system, and the card never says that something is safe.

## 7. Pages are strangers

All that comes from a page (outline, errors, dialog text, title, file names) goes to the AI inside `<kural_added name="page wiki.example">`, which the prompt explains already; such tags in the page's text are broken up. Words of the page on Kural's card and in the line are short (80 letters), one line, in quotes, never as Kural's own. Kural reads the page only in its own world, never with functions of the page. Hidden text is left out of the outline. A site with a yes is still a stranger.

## 8. Where it goes

| File | What |
|---|---|
| `frame/page/page.js` | one page: view, session, size, address, hand, dialogs, windows, downloads, print |
| `frame/page/drive.js` | CDP: act, wait, picture, announced presses. From 1.x `page.js`, `keys.js` |
| `frame/page/outline.js` | the outline, frames of other sites, what changed. From 1.x `snapshot.js` |
| `frame/page/gate.js` | requests and forms, looking up names |
| `frame/page/inside.js` | Kural's scripts in the page: facts of an element, pointer |
| `frame/page/index.js` | pages by chat; the line to the host (a MessagePort `{port: "browser"}` beside `{port: "page"}`) |
| `frame/preview.js` | unchanged: the project's app, as the person uses it. The AI's page is a view of its own, `frame/main.js` sends each call to the right one |
| `host/browser/index.js` | the area: a chat's page, its sites, the item and pictures, waiting for the person, start of the app |
| `host/browser/in-chat.js` | the browser of one chat: before a call, the questions, the item, the pictures, whose turn it is |
| `host/browser/words.js`, `protocol/pages.mjs` | all words: steps, cards, answers for the AI; why a page didn't come |
| `host/browser/tools.js` | the three tools, for both AIs |
| `host/claude/policy/browser.js`, `clicks.js` | the table above; the words (publish, commit, draft, machine). From 1.x `guard.js`. The frame reads `clicks.js`, too |
| `ui/src/views/chat/Preview.vue`, `PageWork.vue`, `core/browse.js` | the panel's line; the line in the chat; its state |

Blocks of their own in shared files: `messages.mjs` (`preview.show` gets `page?`, `preview.state` gets `page?`, `now?`, `hand?`; `preview.do` gets `goon`), `chat.mjs` (item `page`), `chat.js` (facts before `judge`, four lines), `ai/mcp.js`, `chatgpt/tools.js`, `prompt.js` (one sentence), `steps.js` (words of the card).
Between host and frame: `open, about, look, act, close` with an answer, and `state, hand, held, gone` as events. If the host starts anew, the frame closes the AI's pages. Without a frame (tests, `dev.js`) the area gets a stand-in, and without it the chat has no browser tools.

## 9. Tests

1. `policy/browser`: the table of section 5 for Plan, Agent and Auto; the machine rule: here, near, far, names that lead near, strong, weak and unknown words. 1.x `test/browser-guard.test.js` moves over whole.
2. `gate`: what goes, what is held, what is refused; a yes counts once and for 5 s; a refused form keeps its text.
3. `outline`: numbers stay, limits, broken-up tags, what changed.
4. `host/browser` with a stand-in frame: facts changed after the yes, Stop, the person takes over, Go on, next message, agent's end, host starts anew.
5. In real Electron on Xvfb (`frame/test/page.sh`, as `lift.sh`): hidden, minimised, another project in front while a person types; shown within 200 ms; a person's press against the AI's; dialog, file, download, **print**; frame of another site, closed shadow root; phone width and 150 % zoom; DevTools and pointing beside it; no process left after closing.
6. `ui`: the states of section 4, narrow and wide, keyboard only.
7. By hand in a copy with the stand-ins of both AIs: change a page, look, repair; fill in a form of a made-up site; a made-up machine at a made-up name.

**Order**: words and policy, page and drive, host and tools, panel and line, gate and machines, ChatGPT and agents, tests in Electron. The gate and the policy come before the first tool is switched on.

## 10. What trying it showed (28 Dec 2026)

- **The keyboard**: Chromium gives a view the keyboard when it loads a page. The AI's pages are made with `focusOnNavigation: false`, or the person's next words went into the page.
- **Pictures**: one taken while the view gets its place shows the page small in a corner. Size, showing and pictures now wait for each other (`Drive.alone`).
- **The pointer** covers the whole page with `pointer-events: none`; CDP's `ignorePointerEventsNone: true` means the opposite of what it sounds like and found it on top of every button. Found by the real Claude, which looked for another browser then.
- **Real Claude (Haiku 5.5)**, three runs: "Repair the button and check it" (it read, repaired, asked to start the app, typed, pressed, read "3 tools"); "Fill in the order form and order it" on a made-up website: filled in, not sent, and it said so. The person's own press on Send went through at once.
- A page of this computer with a word such as "weld" in its title asks before each press Kural can't judge. That is section 6 as written; the owner may find it too much in their own app.

## 11. The attack (28 Dec 2026)

Somebody who didn't write it tried to get round the rules, in the rule itself and in real Electron (`frame/test/page/attack.js`, pages in `traps.js`: `frame/test/page.sh words places keys gates machine secrets stuck rights apart`). What got through, and is repaired:

- **Words**: hidden letters, wide, bold and Cyrillic look-alikes, "P u b l i s h", "Publish draft", "Save and publish", "Slide to send", 20 languages, likes and follows, arrows and rockets instead of words, a name for the AI that differs from what is written on the button, "Published" as a switch or a choice.
- **Place**: words in a card that is a link, Post far from its box or beside an editor in a frame.
- **Time**: a label that changes, or a button that moves under the pointer, between the look and the press; a field that hands the keyboard to Send. Kural looks once more with the pointer already there, and before each key.
- **Keys**: Space and Enter on such a button; Control+V (it would paste the person's clipboard). Kural's own Control keys were also taken for the person's.
- **Requests**: a form into a frame, publishing 0.7 s after the answer ended, starts by GET, a website whose own name leads into the network, the app leading to a website inside the app's session.
- **Secrets**: codes, cards and passwords in more languages or drawn as dots; what the person typed there is left out of the outline and covered in pictures. A value from the project's `.env` never goes into a website's address or field.
- **Endless pages**: a dialog in a loop, questions of a page nobody sees, 60,000 parts, a flood of errors, a script that never ends. Stop works within half a second in each.

Held from the start: file, data, blob, javascript and other programs' addresses, 127.1, [::1], 0.0.0.0, `localhost.evil`, permissions, printing, new windows, the token without a yes, Ask and Plan.

## 12. Used like the owner (28 December 2026)

A running copy with real mouse and keys, Claude and ChatGPT as stand-ins. Repaired: the page jumped at every picture; its text was too small to read; after Kural's work the panel had no element, width or errors; "You have the page" stood there three times; the small picture showed the page in a corner; a white room or an empty picture for a page that failed; a picture's title was the name of its file; after closing the project the AI heard "The user pressed Stop" (its chat goes on, and may open no page then); "back" after a failed first page led to nothing; the lit button of Select an element stayed after Esc.

Tried and right: the app not running, taking the page and Go on, a press while it types, Stop, panel, chat, project and window closed while it works, another project in front, three agents and a chat with pages, 900 px, zoom, light and dark, phone width, cards by keyboard, a long title, a slow page, a page and an app that fail, the ordinary preview. `page.sh picture` with `KURAL_TEST_SCALE=1.5` or `2` is a Windows or Mac screen: pictures and points are right there.

## 13. Open

- **Words are words**: a button in a language Kural has no words for is only asked about beside something written; one with a harmless name ("Continue") that publishes goes through, unless its request says so.
- What a page sends through an open WebSocket is not seen (section 6).
- All chats share one website session, in memory only: signed in for one, signed in for all until Kural closes.
- On a Mac and Windows: hidden pages, `print`, the first yes of macOS to the local network. Look at these first when a copy runs there.
- A service worker's requests have no page: they are judged by their session. Not tried.
- The project's app has a Send button: the AI may not press it either, as the rule says "in every mode". The owner should say if an app on this computer is an exception.
- `-run-dialog` is not a documented event of Electron: the test in 9.5 tells when an update takes it away.
