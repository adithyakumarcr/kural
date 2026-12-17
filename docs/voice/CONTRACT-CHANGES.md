# Voice mode — contract change requests

A track that finds the frozen contract wrong writes a request here (what, why, impact), works around it with an
adapter on its own side, and goes on. The Stage 3 agent decides each one and logs the outcome in DECISIONS.md.

| # | From | What | Why | Impact | Decision |
|---|---|---|---|---|---|
| A1 | Track A | `pause.wav` and the default `turn.silenceMs` (2400) disagree: the fixture's mid-sentence pause is **2.85 s** of silence by the VAD (last speech frame 2.59 s, next 5.44 s: the 2.2 s of JFK cut + 1.0 s of inserted silence + JFK's own pause), not 2.2 s. Either remake `pause.wav` with ~0.35 s inserted (a real 2.2 s pause), or default `kural.voiceMode.turn.silenceMs` to 3000. | Smart Turn calls the pause unfinished (p 0.24 on the utterance's own audio), so the turn waits for `silenceMs`; 2400 < 2850, so E3 splits it into two turns with the defaults. With `silenceMs` 3000 it is one turn (tested: `test_pause_one_turn_with_longer_silence`). | E3 (end to end) fails with today's fixture and default. 3000 makes a turn that Smart Turn calls unfinished end 0.6 s later; turns it calls finished (most) are unchanged (`quickMs`). The Python test with the defaults is kept as `expectedFailure` and turns into a failure ("unexpected success") once either is changed, as a reminder to drop the mark. | |
