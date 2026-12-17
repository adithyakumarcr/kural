"""Listening latency, per recording and Whisper model, on this CPU (Track A's numbers for docs/voice/PROGRESS.md).

  build/voice-dev/venv/bin/python test/voice-mode/bench-listen.py [tiny.en base.en small.en] [--files=a.wav,b.wav]
      [--set=stt.threads=8 …]

Each recording is fed at the microphone's pace (32 ms frames in real time) to the helper's real-mode Listener (worker
and STT threads, as in Kural), so the delays are what a person would wait. Per recording:
  speech end   where the words stop (the VAD's last speech frame, audio time)
  final        speech end → final transcript ready (wall clock)
  turn_end     speech end → turn_end sent
  sttMs        VAD end → final transcript (the turn_end field; 0 = the speculative pass was already done)
  partial      Whisper pass time while speaking (median / max)
Prints a Markdown table, and the machine's load average (other work on the computer slows every number).
"""
import os
import statistics
import sys
import time

sys.path.insert(0, os.path.join(os.path.dirname(__file__), "py"))
import listen_util as U  # noqa: E402

FILES = ["question.wav", "pause.wav", "um.wav", "mmhmm.wav", "yes.wav", "no.wav", "refactor.wav", "followup.wav",
         "interrupt.wav", "typing.wav", "cough.wav"]


def bench(model, files, over):
    from kural_voice.listener import Listener

    rec = U.Recorder()
    t = time.monotonic()
    L = Listener(U.config(model, sync=False, **over), rec)
    load_ms = (time.monotonic() - t) * 1000
    passes = []
    run_job = L._run_job

    def timed(job):
        run_job(job)
        passes.append((job.kind, job.ms, job.done))

    L._run_job = timed
    rows = []
    try:
        for name in files:
            L.reset()
            L.drain()
            rec.events.clear()
            passes.clear()
            pcm = U.read(name)
            t0 = time.monotonic()
            base = L.audio_ms  # the listener's audio clock when this recording starts
            U.feed(L, rec, pcm, realtime=True)
            time.sleep(0.6)
            L.drain(30)
            ends = [(f, w) for (ty, f, _a, w) in rec.events if ty == "turn_end"]
            offs = [f for (ty, f, _a, _w) in rec.events if ty == "vad" and not f["speaking"]]
            partial_ms = [ms for (kind, ms, _d) in passes if kind == "partial"]
            row = {"file": name, "turns": len(ends), "dropped": len(rec.of("utterance_dropped")), "vad": len(rec.of("vad")),
                   "partials": len(rec.of("transcript_partial")), "partial_med": statistics.median(partial_ms) if partial_ms else None,
                   "partial_max": max(partial_ms) if partial_ms else None, "text": ends[0][0]["text"] if ends else ""}
            if ends:
                f, w = ends[0]
                # speech end of the utterance that ended first: the last vad-off before its turn_end
                off = [o for o in offs if o["utt"] == f["utt"]][-1]
                speech_end_wall = t0 + (off["atMs"] - base) / 1000.0
                finals = [d for (kind, _ms, d) in passes if kind == "final" and d <= w + 0.001]
                row.update(reason=f["reason"], sttMs=f["sttMs"], prob=f.get("prob"), silence=f["silenceMs"],
                           turn_end=(w - speech_end_wall) * 1000,
                           final=((finals[-1] if finals else w) - speech_end_wall) * 1000,
                           final_pass=[ms for (kind, ms, _d) in passes if kind == "final"][-1:] or [None])
            rows.append(row)
    finally:
        L.close()
    return load_ms, rows


def fmt(v, digits=0):
    return "-" if v is None else f"{v:.{digits}f}"


def main():
    args = [a for a in sys.argv[1:] if not a.startswith("--")]
    models = args or ["tiny.en", "base.en", "small.en"]
    files, over = FILES, {}
    for a in sys.argv[1:]:
        if a.startswith("--files="):
            files = a.split("=", 1)[1].split(",")
        elif a.startswith("--set="):  # --set=stt.earlyFinalMs=64 (a config value; numbers as numbers)
            key, value = a.split("=", 1)[1].split("=", 1)
            section, name = key.split(".", 1)
            over.setdefault(section, {})[name] = float(value) if value.replace(".", "", 1).isdigit() else value
    if over:
        print(f"config: {over}")
    print(f"load average before: {os.getloadavg()[0]:.1f} / {os.cpu_count()} threads")
    for model in models:
        why = U.missing(model)
        if why:
            print(f"\n{model}: skipped ({why})")
            continue
        load_ms, rows = bench(model, files, over)
        print(f"\n### {model} (load {load_ms:.0f} ms, load average {os.getloadavg()[0]:.1f})\n")
        print("| recording | turns | reason | speech end → final | speech end → turn_end | sttMs | final pass | partial pass med/max | partials | text |")
        print("|---|---|---|---|---|---|---|---|---|---|")
        for r in rows:
            fp = r.get("final_pass", [None])[0]
            print(f"| {r['file']} | {r['turns']}{' +%d dropped' % r['dropped'] if r['dropped'] else ''} | {r.get('reason', '-')} | "
                  f"{fmt(r.get('final'))} | {fmt(r.get('turn_end'))} | {fmt(r.get('sttMs'))} | {fmt(fp)} | "
                  f"{fmt(r['partial_med'])} / {fmt(r['partial_max'])} | {r['partials']} | {r['text'][:48]} |")
        te = [r["turn_end"] for r in rows if "turn_end" in r and r.get("reason") == "smart"]
        fi = [r["final"] for r in rows if "final" in r]
        pm = [r["partial_med"] for r in rows if r["partial_med"]]
        if te:
            print(f"\n{model}: speech end → turn_end (smart) median {statistics.median(te):.0f} ms, max {max(te):.0f}; "
                  f"speech end → final median {statistics.median(fi):.0f} ms, max {max(fi):.0f}; "
                  f"partial pass median {statistics.median(pm):.0f} ms")
    print(f"\nload average after: {os.getloadavg()[0]:.1f}")


if __name__ == "__main__":
    main()
