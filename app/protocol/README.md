# The messages of Kural 2.0

Only the lead changes this folder. Need another message or field? Say so in your report; until then answer or show nothing for it, never a dead button.

| File | What |
|---|---|
| `messages.mjs` | Every message: page → host (`ACTIONS`), host → page (`EVENTS`), page ↔ frame, bridge ↔ host, and `STATE()`, the app state the host keeps |
| `chat.mjs` | What a chat is: a list of events. `apply(chat, event)` is used by the host and by the page, so both always have the same chat |
| `link.mjs` | `serve()` and `ask()` over a MessagePort, a socket, a process, or `pair()` in one page |
| `standin/host.mjs` | A pretended host for building pages in a normal browser |

## Who talks to whom

- **Page ↔ host**: a MessagePort. The frame makes it and gives it to the page as `window.postMessage("kural-host", "*", [port])` from the preload, again after every restart of the host. The page calls `app.hello`, then `chat.open` for the chat it shows.
- **Page ↔ frame**: `window.kural.frame.call(name, args)` and `window.kural.frame.on((name, args) => …)`. In a normal browser `window.kural` is missing; then the page uses the stand-in and hides nothing.
- **Bridge ↔ host**: one JSON object per line over a private socket. The host writes `<data>/bridge.json` = `{socket, token}` (0600), and the frame's data folder is known to the bridge from its own `globalStorageUri` (`<user data>/User/globalStorage/…` → `<user data>/kural/bridge.json`).
- **Frame ↔ host**: the frame starts the host with Electron's `utilityProcess.fork(app/host/main.js)` and the environment `KURAL_DATA` = `<user data>/kural`. Its `process.parentPort` gets `{port: "page"}` with a MessagePort for every page that connects, and `{quit: true}` before the end; the host answers `{bye: true}` when everything is on disk. The host never starts a second time on the same data folder (lock file).

## Rules

- A page may close, reload or crash at any time. Nothing that matters lives only in a page: drafts, queue, place and open questions are in the host.
- `chat.event` has a running number `n` per chat. A page that sees a gap asks `chat.open` again.
- An action that needs a decision answers `{ok: false, why: "ask", t, …}` and changes nothing. The page asks, then calls again with the answer (`force`, `files`).
- Permission questions are answered only by `chat.answer` from the page. The bridge can't.
- Paths are `<repo id>/<path>`. Only the host knows absolute folders.
- **The overlay is the page itself.** The page has a transparent background where the workbench or the preview stands. Normally these native views lie above it. While a menu, a list or Settings is open the page calls `ui.lift {on: true}`: the frame puts the page on top and gives it the keyboard. A click beside the menu lands in the page and closes it. Afterwards `ui.lift {on: false}`, and the workbench has the keyboard again.
