# Voice Mode

Talk with Claude out loud, hands-free, in a chat. Click the **voice mode** button just left of the mic (or press
**Ctrl+Alt+Shift+V**, on a Mac **Cmd+Alt+Shift+V**). It works in a chat with a **Claude** model.

## Talking

- **Just talk, then pause.** Kural hears when you start and stop; you don't hold anything down. A thinking pause or an
  "um" doesn't cut you off: a model on your computer (Smart Turn) listens to whether you *sound* finished. When you
  sound finished it answers after about a third of a second of quiet; when you don't, it waits up to 2.4 seconds
  (`kural.voiceMode.turn.silenceMs`).
- **It answers out loud**, short and spoken, and you hear the first sentence while the rest is still being written.
  Long things (code, paths, links) are never read out: it says they're on your screen.
- **Interrupt it any time.** Its voice dips the moment you start talking, and it stops when you say real words. "Mm-hmm",
  "yeah", a cough or typing only dip it for a moment. It remembers only what you actually heard of its answer.
- **The bar above the box** always shows whether it's **Listening** (with a level bar for your microphone),
  **Thinking** or **Speaking**, what it heard and what it's saying.
- **End it** with the button again, **Esc** in the chat, or the key.

## Real work

When you ask for something that needs your project (reading or changing files, running commands, "why is the build
failing?"), voice mode hands it to the chat's own Claude as a message in the chat. It says it started, you can keep
talking (ask something else, ask what it's doing), and it tells you briefly when the job is done. The code and the
diffs are in the chat, with Undo and Files changed as usual. Say **"stop the job"** to stop it; it says what was already
changed. The bar shows the job and a **Stop job** button.

**Approvals.** Anything the chat would ask you about (running a command, a file outside the project) is asked by voice:
"Claude Code wants to run a command that uses npm. Go ahead?" Only a clear **yes** allows it; anything else counts as
no. The card in the chat still works, and the bar shows **Allow** / **Don't allow**. A job started by voice never runs
in Auto mode: it asks like Agent, since you may not be looking at the screen.

## Privacy and setup

Listening (Whisper, Silero, Smart Turn) and the voice (Supertonic, the same voice as [Listen](Chat#listen)) run on
your computer. Only the words go to Claude; your voice never leaves the computer, and nothing is recorded.

The first start asks to download what it needs, about 700 MB once (less if you already use Listen): a Python of its
own and its packages, checked against pinned hashes, plus the speech models, in Kural's own data folder. Nothing is
installed system-wide, and nothing downloads until you agree. Your system asks for the microphone the first time.

Headphones work best. With speakers, your browser engine's echo cancellation keeps Kural from hearing itself; if it
interrupts itself at high volume, lower it or use headphones.

## Settings

| Setting | What it does |
|---|---|
| `kural.voiceMode.enabled` | Show the button (nothing runs until you click it) |
| `kural.voiceMode.mode` | `conversation` (just talk) or `pushToTalk` (hold the button or Space in the bar) |
| `kural.voiceMode.inputDevice`, `outputDevice` | A microphone / speakers other than the system's default |
| `kural.voiceMode.stt.model` | `tiny.en` (fastest), `base.en` (default), `small.en` (most accurate, slower) |
| `kural.voiceMode.tts.speed` | How fast the voice speaks |
| `kural.voiceMode.turn.silenceMs` | The longest pause before it answers when you sounded unfinished |
| `kural.voiceMode.bargeIn.minSpeechMs` | How long you must talk over it before it stops |
| `kural.voiceMode.talker.model` | `haiku` (default, fastest) or `sonnet` |
| `kural.voiceMode.debug.logTranscripts` | Write what was said into Kural's log (off: only timings) |

**Kural: Voice Mode Diagnostics** writes the last turns' timings into Kural's log (how long each step took).

English only. Linux x64 first; Apple Silicon Macs and Windows x64 should work but haven't been tried yet.
