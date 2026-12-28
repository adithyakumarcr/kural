# Kural 2.0: voice as the way to use the whole app
**Since the twelfth round (point 2 there) there is one way to talk: voice mode, a conversation.** No held key, no dictation, no reading aloud beside it. What this page says about those is history; the commands, the names and the safety rules stand.

For the designers and builders. The screens and the numbers v-… belong to an older design; `final-design.md` and the demo win. Engine read in branch `feature/voice-mode`. VS Code names checked in the 1.140 source. **Nothing here was run with a real microphone.** "Estimate" = my number, "measured" = from the branch's own reports.

**In one sentence:** the screen moves first (local, about half a second), the voice comes second (Haiku, about 2 seconds), work comes last (Claude Code, minutes), and no voice ever starts a robot.
## 1. How others do it, December 2026
| Tool | What it does | What we take / what fails |
|---|---|---|
| Talon + Cursorless | Every key and command by voice, own command language; coloured "hats" on words as targets [1][2] | Fast for files, lines, symbols. 2 to 3 weeks slower than typing at first [1]; an older report says 1 to 2 months, plus throat problems and many breaks [3]. Dense code is slower to say than to type [1] |
| Serenade | English sentences for code editing, open source [4] | Last push June 2024 [5]: a language nobody maintains is a dead end |
| GitHub Copilot Voice ("Hey GitHub") | "go to line 34", "run the program", "explain lines 3 to 10" [6]: very close to Adithya's idea | Preview ended April 2024, users sent to VS Code Speech without the same features [7]. Reason not published. The idea is not new; doing it well is |
| VS Code Speech | Hold a key to dictate, "Hey Code", 26 languages, runs offline, can read answers aloud [8] | Dictation and chat, not app control |
| VS Code 1.140 Voice Mode | In the source (`contrib/agentsVoice`): one key, held = push to talk, tap (under 500 ms) = stays on. Hosted backend, needs Copilot | The same key idea; proves it fits VS Code. Not usable for us (server, login) |
| Claude Code `/voice` | Hold or tap Space, words appear dimmed until final, German and 19 more; project and branch names given as hints. Audio goes to Anthropic; not with an API key [9] | Take: live words, name hints. It only fills the prompt; it does not speak back or steer the editor |
| Cursor (its docs now sit at Grok Build) | Voice chat hands work to the agent and speaks short updates; dictation is a separate button [10]. "Submit" keywords broke for users [11]; people ask for a wake word [12] | No file navigation documented. Spoken control words must be few and tested |
| Codex / ChatGPT Voice (GPT-Live) | Talks and listens at the same time, starts and follows tasks, sees the front window on Mac [13][14] | Users report lost tasks and missing "done" messages [15]; names like `approval_policy` get mangled [16] |
| Wispr Flow | Dictation into any app; reads names from the visible editor, "tag index.ts" [17] | Take: the names on screen are the best hint list. Its own help says a slow list can pick the wrong file |
| Apple Voice Control | "Show numbers", "show names", "show commands" [18] | Take: numbers for every choice, and "what can I say?" |

**What fails, and our answer**
| Problem | Evidence | Answer |
|---|---|---|
| Waiting | 1 to 2 s of lag breaks the flow [19] | Screen commands never go through an AI. The lines light up before the voice starts |
| Names | [16][17] | Match against the real list of files and symbols, show what was understood, ask with numbers |
| Office | Every engineer in one report named "feeling weird" as a hurdle [20]; offices get louder [21] | Two switches; type and still hear; the key is held, so nothing listens by accident |
| Tired voice | [3] | Short phrases, no repeats, everything also typable in the same line. Voice is offered, never required |
| Forgetting the words | Talon's learning curve [1] | About 40 natural phrases, no fixed grammar to learn, "what can I say?" shows them |
## 2. Who answers what
| Step | Where | Examples | Time |
|---|---|---|---|
| 1. **Kural itself**: small rules, names, numbers | On the computer, no AI, no internet | open, go to, scroll, next, back, keep, undo, stop, one/two/three, microphone off | 0.4 to 0.6 s |
| 2. **The talker** (Haiku by default, your Claude login) | Text goes to Claude; it gets the visible code, never a tool | explain, what does this do, "where …" when step 1 finds nothing | first sound about 2 s |
| 3. **Claude Code** in the open task | `<delegate>` as today | change, build, fix, run, commit | starts in 2 to 3 s, then as long as the work takes |

Rules: step 1 runs only when the **whole** sentence fits; "go to line 28 and make it faster" goes on to step 3 after the jump. A sentence step 1 only half understands is never half done. While numbers are on screen, only numbers, "none", "more" and "stop" are heard. Step 1 leaves nothing in the chat; steps 2 and 3 do.
## 3. What you can say (54 examples in 26 rows; any similar wording should work)
K = Kural itself, T = talker, C = Claude Code. ¹ command in VS Code, called with `commands.executeCommand`. ² Kural 1.x action.
| Say | On screen | Behind it | Who |
|---|---|---|---|
| "open preflow", "open the panel file" | File opens, name as a chip | `workspace.findFiles` index, `window.showTextDocument` | K |
| "go to line 28", "line 28 to 36" | Line in view and marked | `TextEditor.selection`, `revealRange(…, InCenterIfOutsideViewport)`, `setDecorations` | K |
| "go to where the gas valve opens" | Same | Words of the names in this file (`gas_valve`, `open`); no clear hit → T with the file | K, T |
| "go to update", "show the class Preflow" | Jumps to the symbol | `vscode.executeDocumentSymbolProvider`¹, `vscode.executeWorkspaceSymbolProvider`¹ | K |
| "scroll down", "up", "top", "end" | Scrolls | `editorScroll`¹, `revealRange` | K |
| "go back", "forward", "last change" | Previous place | `workbench.action.navigateBack`¹ / `navigateForward`¹ / `navigateToLastEditLocation`¹ | K |
| "next error", "previous error" | Jumps, says the error in short | `languages.getDiagnostics`, `editor.action.marker.nextInFiles`¹ | K |
| "close this", "next tab" | Tab closes, changes | `window.tabGroups.close`, `workbench.action.nextEditor`¹ | K |
| "find gas valve everywhere" | Numbered list above the line | Kural 1.x search with ripgrep² | K |
| "where is this called?", "where is it defined?" | Numbered list; "two" opens it | `vscode.executeReferenceProvider`¹, `vscode.executeDefinitionProvider`¹ | K |
| "one", "two", "none", "more" | Picks from the list | Kural | K |
| "open the Board", "open chat", "open Fix login" | Page or task opens | Kural 2.0 pages | K |
| "explain line 28 and the lines after it" | Lines light up as it speaks, notes stay | `<at 28>` marks in the answer, `setDecorations` with `after.contentText` | T |
| "what does this file do?", "why is this red?" | Answer aloud, text in the chat | Talker with visible code and the diagnostics | T |
| "show me the changes", "what changed today?" | Changes page; one sentence | Task's changes², Git | K, T |
| "change the maximum to three seconds" | Red and green lines, Keep / Undo | One file: quick edit² (`lib/edit`); more files: C with checkpoint² | C |
| "rename this to gas time" | Preview list, then diff | `vscode.executeDocumentRenameProvider`¹ → `WorkspaceEdit` → review, `workspace.applyEdit` | K |
| "add a test for zero", "fix this error" | Work in the chat | `<delegate>`² | C |
| "keep", "undo", "take back everything" | Diff settled; "everything" asks once | `kural.review.accept`² / `reject`², task undo² | K |
| "run the tests", "start the panel" | Command in the chat; asks the first time | Project's Check / Run command, terminal block | K, C |
| "commit this", "push it" | Message shown; "say yes, or press Enter" | Git extension API `commit`, `push`; message² | C, K |
| "split this between three agents" | Plan with cost; asks | Split² | C |
| "stop", "again", "slower", "shorter, please" | Voice stops at once, repeats, changes speed | Barge-in², player² | K |
| "stop the job" | Task stops, says what already changed | `<stop_job/>`², now also without the talker | K |
| "microphone off", "sound off", "stop listening" | Switch changes, stays so | Page capture and player² | K |
| "what can I say?" | v-phrases, the file's own words first | Kural | K |
## 4. Names: how "preflow" becomes `preflow.py`
1. **Index**, kept fresh by file events: files, folders, symbols of the open project, split into spoken words (`gas_valve` → "gas valve", `GasPreflow` → "gas preflow"), plus a sound key so "free flow" is near "preflow".
2. **Hint to Whisper:** faster-whisper 1.2.1 has `hotwords` (223 tokens at most, checked in its code), not used today. Fill it per turn: open file, tabs, symbols on screen, last 20 files.
3. **Score:** exact words > same sound > one letter off; plus open now, recent, same repo, changed by this task.
4. **Clear winner** (far ahead of number two): do it, show the chip. **Several:** at most 5 numbers. **None:** say so, ask once. Never a silent guess.
5. A choice is remembered per project ("free flow" → `GasPreflow.vue`) and can be deleted in Settings, Voice.

"Where is this called?" needs a language extension for that language; without one Kural searches the text and says "by text".
## 5. Start, stop, noise, language
| Topic | Decision |
|---|---|
| **One key does both** (recommended) | `Alt+K` (Mac `Option+K`). **Hold** = listens while held; let go = done. **Tap** (under half a second), or a click on the microphone = a conversation: it keeps listening, also while Kural speaks, and sends each sentence when he stops. Tap again, Esc or "stop listening" = off. Five quiet minutes end it too. Teach hold first |
| Why hold is the default | No wrong starts in an office; letting go says "finished", so no waiting for silence; fits the robot cell. Tap is for hands free and alone |
| Catch | An extension cannot see a key being released: `vscode.d.ts` has no key-up. VS Code can (`IKeybindingService.enableKeybindingHoldMode`), so this needs **one small patch** in Kural's workbench. Without it, hold works only inside Kural's own pages, as in 1.x |
| "Hey Kural" | Later and off by default. Needs a microphone that is always open, a small wake-word model and a week of false-alarm counting. Not in 2.0 |
| Esc | First press stops the voice. It never changes the switches |
| Sound | Goes to the headset if there is one. Headset unplugged (`devicechange` in the page) → silent, text only |
| Noise | Today: Silero, noise words dropped, cough and typing ignored (tests with recordings). Colleagues talking near you are **not** solved: hold mode and a headset microphone are the answer |
| Language | English today (`base.en`). German later: Smart Turn (96 % on German [22]) and the Supertonic 3 voice [23] know German; Whisper needs the bigger multilingual model, plus German rules. English code words inside German sentences are the hard part: measure first |
## 6. Speed
| Step | Measured (CPU, no graphics card) | Target for 2.0 |
|---|---|---|
| Words appear while you talk | One pass 285 ms, every 400 ms | Under 0.7 s behind you |
| You stop → text is final | 392 ms median, 474 ms worst; 455 to 760 ms on a busy computer | Tap 0.4 s, hold 0.3 s (estimate) |
| Final text → file open, line marked | New | Under 0.1 s, so **0.5 s in all** (0.6 s in tap mode) |
| You stop → Kural speaks | 1.33 to 1.82 s, median 1.55 s | Under 2 s heard; screen reacts in 0.5 s |
| You interrupt → quieter / silent | 1.x: 145 to 172 ms / about 720 ms. 2.0 over a loudspeaker: about 0.2 s to silence ([voice-loud.md](voice-loud.md)) | Same; "stop" must not go to Haiku |

**The reports are about a quarter second too kind.** They count from the moment Silero *reports* silence, and that comes 250 ms after your last word (`_vad_end` in `listener.py`, `onVad` in `conductor.js`). What you feel is about 1.6 to 2.1 s. A graphics card would not help much: Haiku's first word alone takes 0.5 to 1.9 s.
## 7. Safety
| Rule | How |
|---|---|
| Opening, reading, explaining: no question | Step 1 writes or starts nothing without a question, except keep and undo |
| Changes: always a diff; commands, commits, deletes: ask | "Yes" counts only after the question was spoken; unclear = no (exists in `machine.js`). A voice job never runs in Auto (exists, D15) |
| **Broken today, fix before 1.3 ships** | In the voice branch a spoken "yes" allows a command on a linked device: `bridge.js` treats `DeviceCommand` like any other card. I ran it with a stand-in chat: Kural asks only "Claude Code wants to use DeviceCommand. Go ahead?" (no device, no command) and "yes" lets it run |
| **Machine (robot): voice only prepares** | Checked in the device code, not in the prompt: a "Machine" call needs a real key or click event on its own card. Spoken "yes" is refused aloud. Typed text does not count. The card never takes the keyboard while you type, so a stray Enter sends nothing |
| Robot state on the card | Shown with its age; older than 10 s, or arc on or moving → no Enter key offered |
| **Kural is not a safety system** | Emergency stop, guards and the controller's own interlocks stay the only protection. Never offer "say stop" for a robot. "Stop" by voice stops Kural, not the arm; say this in Settings |
| Others in the room, a video, a call | Hold mode; in tap mode risky questions need the key. No speaker recognition, so do not claim it |
| Privacy | Sound stays on the computer and is never saved. Steps 2 and 3 send **text and visible code** to Claude. Files marked secret are never attached |
## 8. What exists, what is new
| Exists, tested (10 of 10 scenarios, plus real Claude) | New work | Size (guess) |
|---|---|---|
| Listening, turn end, voice, interrupting, memory of what was heard | Rules and number words (step 1), before the talker | Medium, easy to test |
| Haiku talker, `<delegate>`, `<stop_job/>` | Give it the visible code and line numbers. Today its prompt says it cannot read files, and it once refused to look | Small |
| Jobs in the chat, spoken approvals, Undo | Name index, sound key, `hotwords`, numbered list | Medium |
| Player reports which piece is playing | `<at 28>` marks → light the line in step with the voice | Small to medium |
| Hold or talk inside the chat page | The one key in the whole window (patch); voice moved from the chat to the Kural line | Medium, the riskiest part |
| Dictate, Listen | Two switches, typed question with spoken answer, headset rule | Small |
| – | Machine rule in the device code (see 7) | Small, **first, already for 1.3** |

**Order:** Machine rule → open / go to / stop → numbers → explain with lit lines → change → the rest. 1.3 ships voice as it is plus the device fix; app control belongs to 2.0.
## 9. Honest risks
| Risk | What to do before building more |
|---|---|
| Never tried with a real microphone, room, Bluetooth, Mac or Windows | Adithya does the 30-minute checklist (`docs/voice/manual-test-checklist.md`) |
| Accent and code words: nobody measured how often names are heard right | He reads 100 commands from his real repos aloud. Pass: 90 right the first time, 0 wrong actions without asking. If `base.en` fails, `small.en` is too slow on CPU (1.27 s) |
| It is slower than the keyboard for people who type well | Do not sell it as faster. Good for: hands busy, reading with your ears, long requests |
| Colleagues will not talk at their desks | v-mute may be used more than talking: build it with the same care |
| Haiku explains wrongly in a sure voice | It must point to lines; "are you sure?" sends the question to Opus |
| Memory: talker about 410 MB, Whisper 345 to 567 MB, voice on top | Start on first use, stop after some idle minutes |
| Haiku uses the Claude plan; an API key user pays per question | Step 1 keeps most short commands free |
## Sources
[1] polyterative.github.io/blog/voice-coding-with-talon · [2] aschneiderman.github.io/talon-notes/pages/writing/cursorless.html · [3] nature.com/articles/d41586-018-05588-x (2018) · [4] github.com/serenadeai/serenade · [5] everydev.ai/tools/serenade · [6] visualstudiomagazine.com/Articles/2022/11/15/copilot-voice.aspx · [7] visualstudiomagazine.com/Articles/2024/03/04/copilot-voice.aspx · [8] code.visualstudio.com/docs/configure/accessibility/voice · [9] code.claude.com/docs/en/voice-dictation · [10] docs.grok.com/build/agents-window/agent/voice-chat.md · [11] forum.cursor.com/t/165822 · [12] forum.cursor.com/t/173906 · [13] venturebeat.com, "Agentic coding goes hands-free", 23 July 2026 · [14] learn.chatgpt.com/docs/features/voice · [15] community.openai.com/t/1392248 · [16] codex.danielvaughan.com/2026/08/04 (blog) · [17] docs.wisprflow.ai/articles/6434410694 · [18] support.apple.com/guide/mac-help/mh40719 · [19] dictaflow.io/blog/voice-coding-tools-2026-clunky.html (a vendor's blog) · [20] leaddev.com/technical-direction/engineers-are-coding-out-loud · [21] allwork.space/2026/05 (on a Wall Street Journal report) · [22] daily.co/blog/announcing-smart-turn-v3-with-cpu-inference-in-just-12ms · [23] marktechpost.com/2026/05/15 (Supertonic 3)
