# Voice mode — contract change requests

A track that finds the frozen contract wrong writes a request here (what, why, impact), works around it with an
adapter on its own side, and goes on. The Stage 3 agent decides each one and logs the outcome in DECISIONS.md.

| # | From | What | Why | Impact | Decision |
|---|---|---|---|---|---|
| 1 | Track C | `mic_ready`: add an optional `processing: "o?"` = the track's applied `{echoCancellation, noiseSuppression, autoGainControl, sampleRate}` | Whether the browser really applied echo cancellation decides whether Kural's own voice reaches the helper; today it is only visible on the page (`capture.settings()`), not in Kural's log | None for others (optional field). Until then capture.js sends `mic_ready {sampleRate, device}` only and exposes `settings()` for the page's UI/log | |
