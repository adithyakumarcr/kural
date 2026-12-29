# Kural 2.0: talking over Kural, and doing everything by voice
Eighth round, points 15 and 16. All numbers come from this computer, with recorded and generated speech and a **simulated** desk: loudspeaker, delay, walls, microphone. Nobody has tried it with a real loudspeaker and a real microphone yet.

## Why interrupting didn't work
1. While Kural spoke, nothing listened. The microphone was open only while the key was held, or for one sentence after a click, so nothing could interrupt.
2. Opening it is not enough. Without echo cancellation the listener takes Kural's own voice for speech in 65 to 100 % of the time.
3. The browser's own echo cancellation knows what Kural plays, but takes his words out with it: the first 1 to 2.5 seconds of his sentence were lost.
4. Found only in the running program: with separate sound contexts for microphone and loudspeaker, the delay between the two jumped by some samples after each answer, and Kural heard itself.

## What it does now
- A tap on the key or a click on the microphone starts a conversation. The microphone stays open, raw, also while Kural speaks. Holding the key works as before.
- The page sends microphone and loudspeaker together, from one sound context. `helper/kural_voice/echo.py` learns the way from one to the other and takes out only Kural's voice. It needs about the first second of Kural's voice for that, once after the start of the program. What he says in that time is kept, cleaned with what was learned, and heard then. (Before, it was lost: often the first thing Kural says is a question, and his "Yes" went nowhere.)
- First sign of speech: quieter. Speech: pause, in the middle of a word. Words: the answer is cut, and he is heard from his first word. A cough, typing, "mm-hmm" or Kural's own words: it goes on where it was.
- A microphone set so loud that it cuts the sound off can't be cleaned. Then he must be nearly as loud as Kural, and one or two unknown words over its voice are never taken for a sentence. Before that rule Kural answered itself.

## Measured in the running program
From his first sound to 300 ms of silence. The columns are how loud he speaks (1 = the recording as it is). His sentence: "Wait, stop, tell me about the tests instead."

| Loudspeaker | 1 | 0.5 | 0.25 |
|---|---|---|---|
| normal | 190 ms | 195 ms | 240 ms |
| 8 dB louder | 210 ms, once 1155 ms | 215 ms | 200 ms |
| 14 dB louder, the microphone cuts off | 530 ms | 1870 ms, the first words lost | not tried |

Each is one try, not an average. All words were kept in the first two rows. At each of the three levels Kural read a whole answer (18 to 19 s) without stopping for its own voice. A cough and typing made a pause of about half a second, then it went on. "Stop" alone: silent after 365 ms.

The listener alone, with mixed sound (`loud.py`, nine tries a row; his level is compared with Kural's in the microphone; time to the pause, without the way through the sound system):

| His level | Pause after, median / worst | Not noticed | Same words as without Kural |
|---|---|---|---|
| +6 dB | 69 / 153 ms | 0 of 9 | 7 of 9 |
| 0 dB | 77 to 80 / 185 ms | 0 of 9 | 7 to 8 of 9 |
| -6 dB | 77 to 80 / 194 ms | 0 of 9 | 7 to 8 of 9 |
| -12 dB | 101 to 105 / 217 ms | 1 of 9 | 2 to 4 of 9 |

False alarms, the listener alone: Kural's own voice made a short pause in 2 of 4 readings, a cough in 7 of 8, typing in 5 of 8. In most of these Whisper even wrote words down; `ear.js` drops them because Whisper itself is unsure of them, or because they are Kural's own words.

Run it again: `python app/host/voice/test/loud.py` (environment of `build/voice-dev/env.sh`).

## Why opening a file didn't work
- Only close names in fixed wordings were found. "Docker build yaml", "the deploy script", "the default config", "main from the api folder" went to the chat or found nothing. The old code did what was said for 61 of the 105 sentences below when they were typed, and for 27 of the 36 about files and lines.
- Whisper gets a list of names to expect and ends short commands like that list, with a comma. After a click on the microphone the listener took the comma for an unfinished sentence and waited 2.4 seconds instead of about half a second.
- The list held only names of the open file, not those of the project's files.

## The path of a sentence
Pending question, number of a list, card, then: known command (words, no AI) → a name on the screen or in a menu → Claude's quick model, which may only answer with an entry of that list or a file that exists → the chat. New buttons and menu entries are in the list by themselves; there is no second list to keep. Deleting, committing and running ask for a spoken yes. A card for a machine is not in the list and is refused: it needs the key.

- **A question** stands until it is answered, 30 seconds. Then it goes, and Kural says so. Half a word leaves it there ("I heard: …"), another command or a message takes it away. A bare yes or no is never sent: with no question open he reads that; when Claude has just asked something, it waits in the box.
- **A permission card**: one clear yes is enough when it is the only card, he can see all of it, it has stood there for 1.5 seconds, the engine finds nothing special in it (it offers "Always") and the command neither deletes, sends away nor changes the computer (`RISK` in `act.js`). Otherwise Kural reads it back first. A no closes the card, also after that.
- **Close, cancel, go back** take away what lies over the page first: search, menu, question, window.
- **Run the tests**: asked first, then Claude runs the project's own command (`tests.js`). Not in a terminal: nothing there would stop a test that reaches a machine.
- **Delete a file**: into the system's bin, after a yes.
- **One word** that is no command is shown, not sent.

## How soon it answers
What happens between his last sound and Kural's first (`node app/host/voice/test/latency.js` measures every part, on a quiet computer):
1. With the first 32 ms of silence Whisper hears the whole sentence and, beside it, Smart Turn whether it sounds finished. A sentence is shown to Whisper with 2.5 s of silence behind it, not 16 s in all: half the time, the same words.
2. Both say "that was all": the model is asked at once. The turn itself ends after 300 ms. When he goes on, that answer is thrown away: never said, never remembered, nothing done. One he pauses in the middle of costs one more request; ten questions without a pause cost ten.
3. Smart Turn in two minds: 1.5 s. It says "not finished", or the words end with "the": 2.4 s.
4. The first sentence is two to five words. "Yes.", "No," "It depends." and a few more are made ahead while nobody talks (`OPENERS`).
5. The voice's two big models are made smaller once on his computer (`smaller.py`, 3 s at the first start, 105 MB): half the time. A computer where that is slower or comes out differently keeps the originals.

Claude Code asked its model twice more for every question, for the title of a terminal nobody sees. That is switched off for all quick questions (`pool.js`).

## The sentences
`app/host/voice/test/table.js`: sentences with what must happen. Typed, all are right (`table.test.js`). The 105 of the eighth round, spoken by two generated voices and heard by the real recognition: 197 of 210 (179 before the comma was understood); "main from the appy folder", wrong twice there, is right since. The quick model was replaced by its right answer in this run. Eight sentences with Claude's real quick model: 7 right; "I want to see the file with the docker image" opened docker-compose.yml instead of the workflow file.

What still goes wrong is mostly the hearing: "dot js" becomes "dies", "dot py" becomes "die", "fork" becomes "four", the first word of a very short sentence is lost ("Undo all" → "All").
