# Voice mode — who owns which files

A track changes only its own files. The contract (frozen after Stage 1) changes only through
`CONTRACT-CHANGES.md` → the Stage 3 agent. Paths are relative to the repository root.

## Contract (Stage 1, frozen)

- `extension/lib/voice-mode/protocol.js` — every message, `PROTOCOL_VERSION`, `validate`, `make`, `fromPage`
- `extension/lib/voice-mode/framing.js`, `extension/lib/voice-mode/helper/kural_voice/framing.py` — stdio frames
- `extension/lib/voice-mode/machine.js` — the pure state machine
- `extension/lib/voice-mode/interfaces.js` — the parts' methods and events
- `extension/lib/voice-mode/helper-client.js` — Kural's side of the helper
- `extension/lib/voice-mode/helper/kural_voice/{__init__,__main__,protocol,engines}.py` — the helper's main loop,
  its message lists, the `Listener`/`Speaker` interfaces and their stand-ins
- `extension/lib/voice-mode/e2e-control.js` — the test-only control socket
- `test/voice-mode/{fakes,python}.js`, `test/voice-mode/fake-claude-voice.js`
- `test/voice-mode-{protocol,machine,contract}.test.js`
- `test/fixtures/voice-mode/*.wav`, `scripts/voice-mode/make-fixtures.js`, `scripts/voice-mode/dev-env.sh`

## Track A — Listening

- `extension/lib/voice-mode/helper/kural_voice/{listener,vad,stt,turn}.py`
- `extension/lib/voice-mode/listen-files.js` — the listening models' download pins (names, URLs, sizes, SHA-256)
- `test/voice-mode/py/test_listen*.py`, `test/voice-mode-listen.test.js`, `test/voice-mode/bench-listen.py`
- may append packages to `extension/lib/voice-mode/helper/requirements.txt` (say so in PROGRESS.md)

## Track B — Speaking

- `extension/lib/voice-mode/{talker,chunker,normalize}.js`, `extension/lib/voice-mode/talker-prompt.md`
- `extension/lib/voice-mode/helper/kural_voice/{tts,supertonic}.py`
- `extension/media/voice-mode/player.js`
- `test/voice-mode-{talker,chunker,normalize,player}.test.js`, `test/voice-mode/py/test_tts*.py`,
  `test/voice-mode/bench-speak.py`

## Track C — Barge-in reflex

- `extension/lib/voice-mode/{barge,history}.js`
- `extension/media/voice-mode/capture.js`
- `test/voice-mode-{barge,history,capture}.test.js`

## Stage 3 — Integration (one agent)

- `extension/lib/voice-mode/{index,conductor,bridge,env,settings}.js`, the rest of `extension/lib/voice-mode/`
- `extension/media/voice-mode/ui.js` (the button, indicator, captions; wires capture + player to the chat page)
- `extension/lib/chat/index.js`, `extension/media/chat.js`, `extension/media/chat.css`, `extension/package.json`,
  `extension/lib/chat/guide.js`, `docs/wiki/`, `RELEASE_NOTES.md`
- `test/voice-mode/e2e/`, `.github/workflows/`
- `docs/voice/*.md` (tracks append to PROGRESS.md and CONTRACT-CHANGES.md only)
