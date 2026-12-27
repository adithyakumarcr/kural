# Voice mode — real-world test checklist (for Adithya)

What the automated tests can't judge: a real microphone and speakers, a real room, Bluetooth, how the voice sounds and
whether the pauses feel right. About 30 minutes. Before you start: build and install (`./install.sh`), open a project,
pick a **Claude** model in a chat (Opus for real work), and keep **Kural: Show Log** open in a second editor group: every
turn logs a latency line (`voice mode: turn N latency: …`). **Kural: Voice Mode Diagnostics** prints the last turns.

Mark each line **ok** / **not ok** and write what happened.

## 1. First start

| # | Do | Good looks like |
|---|---|---|
| 1.1 | Click the voice mode button (left of the mic) | A bar above the box asks to download (size shown, "your voice never leaves this computer"). Nothing downloads before you agree. |
| 1.2 | Download and start | A percentage, then "Starting", then **Listening** with a red mic and a level bar that moves when you talk. First time: about 1–3 minutes on a fast line. |
| 1.3 | Ubuntu: the system's privacy indicator | Shows the microphone in use only while voice mode is on. |
| 1.4 | Press the button again (or Esc in the chat, or Ctrl+Alt+Shift+V) | The bar goes, the microphone indicator goes off. |

## 2. Talking (headphones first)

| # | Do | Good looks like |
|---|---|---|
| 2.1 | Ask "What's a closure in JavaScript?" and stop | Your words appear while you talk; Kural starts answering about a second after you stop (CPU-only machines: up to ~2 s). The latency line says how long each part took. |
| 2.2 | Ask something with a long thinking pause: "I want to check the logs… (2 seconds) …for the build server" | One turn, not two. If it cuts you off: note how long your pause was. |
| 2.3 | Say "um" and "uh" mid-sentence | Not cut off. |
| 2.4 | Type on the keyboard while it's listening, then click the mouse a lot | Nothing happens (no turn, no "Thinking"). |
| 2.5 | Ask for a long answer ("explain how Git rebasing works") | The first sentence is heard while the rest is still being written; no gaps or clicks between sentences. |
| 2.6 | Ask something that needs a number, a file or a link ("how big is a 10 kN load in pounds", "what's in src/app.ts") | Numbers and units read naturally; file names said briefly; links and code never read out ("it's on your screen"). |
| 2.7 | Mumble or speak very quietly | It asks you to repeat, or ignores it; it doesn't make things up. |

## 3. Interrupting

| # | Do | Good looks like |
|---|---|---|
| 3.1 | While it talks, say "wait, stop" | It goes quiet almost at once (lower within a fraction of a second, silent shortly after), then answers what you said next. |
| 3.2 | Then ask "what did you just say?" | It only remembers what you actually heard, not the rest of the cut-off answer. |
| 3.3 | While it talks, say "mm-hmm" or "yeah" | Its voice dips for a moment and goes on. |
| 3.4 | While it talks, cough once | Same: a dip, then it goes on. |
| 3.5 | Interrupt while it's still "Thinking" (before any sound) | It drops that answer and treats what you said as part of the same question. |

## 4. Speakers instead of headphones (echo)

| # | Do | Good looks like |
|---|---|---|
| 4.1 | Laptop speakers, normal volume, ask a question | It does **not** interrupt itself (its own voice through the speakers shouldn't count as you). If it stops itself mid-answer: not ok, note the volume. |
| 4.2 | Speakers, interrupt it | Works as with headphones. |
| 4.3 | External USB speakers, louder | Same as 4.1. |

## 5. Bluetooth

| # | Do | Good looks like |
|---|---|---|
| 5.1 | Bluetooth headphones (output) | Plays fine; the start may lag a little. |
| 5.2 | Interrupt with Bluetooth output, then ask "what did you just say?" | It remembers about what you heard (Bluetooth adds delay; within a sentence is fine). |
| 5.3 | Bluetooth headset microphone | Listening works (quality may be lower: the headset switches to its phone mode). |

## 6. Real work through Claude Code

Use a throwaway project or branch.

| # | Do | Good looks like |
|---|---|---|
| 6.1 | "Add a comment at the top of the README saying hello" | Kural says it started (short), the chat shows the job as a message and Claude's work under it; the bar says "Claude Code: …". |
| 6.2 | While it works, ask "what's a README for?" | It answers normally while the job runs. |
| 6.3 | Ask "what are you doing?" mid-job | A short answer about the current step. |
| 6.4 | When the job finishes | One or two sentences about the result; code and diffs only on screen. |
| 6.5 | "Delete the file notes.txt" (make one first) | It asks by voice ("Claude Code wants to run a command to … Go ahead?") and the card shows in the chat. Say **no**: nothing is deleted. |
| 6.6 | Same again, say **yes** | It runs. |
| 6.7 | Same again, answer something unclear ("hmm, what?") | Counts as no. |
| 6.8 | Same again, click **Allow** on the card instead of speaking | Runs; Kural doesn't ask again. |
| 6.9 | Start a long job, then say "stop the job" | It stops and says what was already changed. |
| 6.10 | The chat in **Auto** mode, ask it to run a command | It still asks (voice jobs never run in Auto). |

## 7. Devices and the computer

| # | Do | Good looks like |
|---|---|---|
| 7.1 | Unplug the USB mic while listening | Voice mode turns off with "The microphone went away"; the text chat works. |
| 7.2 | Another app (a video call) using the mic, then start voice mode | It works, or a clear message; nothing hangs. |
| 7.3 | Laptop to sleep with voice mode on, wake it | Either still listening or off with a message; no stuck "Thinking". |
| 7.4 | Run a build while talking | Kural stays usable (typing in the editor isn't slowed down noticeably). |
| 7.5 | Settings: `kural.voiceMode.mode` = pushToTalk | "Hold to talk": nothing is heard until you hold the button or Space in the bar. |

## 8. Failures

| # | Do | Good looks like |
|---|---|---|
| 8.1 | Wi-Fi off, ask a question | A short spoken/visible "couldn't reach Claude"; listening keeps working. |
| 8.2 | Kill the helper: `pkill -f kural_voice` | "Voice restarted", listening again within seconds; the text chat is unaffected. |
| 8.3 | Turn voice mode off | `pgrep -af kural_voice` shows nothing. |

## 9. How it feels (your judgement)

- Is the voice pleasant? Is the speed right (`kural.voiceMode.tts.speed`)?
- Does it answer too soon (cutting you off) or too late? (`kural.voiceMode.turn.silenceMs` sets the longest wait.)
- Are the answers short enough for speech?
