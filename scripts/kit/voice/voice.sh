# Talking to a running copy: bash only,  AREA=<yours> . scripts/kit/voice/voice.sh   A sound server of its own (scripts/app/silent.sh) with a loudspeaker "nowhere" and a microphone "mic" that is fed by  says "words".
# Needs scripts/voice-mode/dev-env.sh once (the voices and Whisper). Never your loudspeaker or microphone.  screen; sample; vapp --fresh -- $weld; ...; bye; screen_off
K="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; export KURAL_CLAUDE="${KURAL_CLAUDE-$K/claude.js}"; . "$K/../kit.sh"; X=$B/run/x-$AREA; Q=$B/run/kit/says-$AREA; weld=$SAMPLE/weld-cell/weld-module; mkdir -p "$Q" "$RUN/home-$AREA"
export KURAL_VOICE_MODELS="${KURAL_VOICE_MODELS:-$B/voice-dev/models}" KURAL_VOICE_PYTHON="${KURAL_VOICE_PYTHON:-$B/voice-dev/venv/bin/python}" OMP_NUM_THREADS=3 MKL_NUM_THREADS=3 OPENBLAS_NUM_THREADS=1 HOME="$RUN/home-$AREA"
in_() { XDG_RUNTIME_DIR=$X "$@"; }
vapp() { KURAL_STAY=1 setsid nice "$TREE/scripts/app/silent.sh" $X "$TREE/scripts/app/dev.sh" --name $NAME --display :$N --port $PORT ${HOW:-} "$@" > $RUN/$AREA.log 2>&1 & local i t; for t in 1 2 3; do for i in $(seq 24); do sleep .5; page "!!document.querySelector('#app button')" 2>/dev/null | grep -q true && { sleep 1; mics; watch_; echo up; return; }; done; page "location.reload()" >/dev/null 2>&1; done; echo "did not start"; }
node_() { in_ pw-cli create-node adapter "{ factory.name=support.null-audio-sink node.name=$1 node.description=\"$2\" media.class=$3 audio.position=[$4] object.linger=true monitor.channel-volumes=false priority.session=$5 }" >/dev/null; }
mics() { node_ feed Feed Audio/Sink "FL FR" 1; [ -n "$NOMIC" ] || mic mic "Desk microphone"; in_ pw-metadata 0 default.configured.audio.sink '{"name":"nowhere"}' Spa:String:JSON >/dev/null; }
mic() { node_ $1 "$2" Audio/Source/Virtual "MONO" 1000; sleep .5; [ -n "$MUTE" ] || in_ pw-link feed:monitor_FL $1:input_MONO; }
unmic() { local id; id=$(in_ pw-cli ls Node | awk -v n="node.name = \"$1\"" '/^\tid/{id=$2} index($0,n){print id}' | tr -d ,); [ -n "$id" ] && in_ pw-cli destroy $id; }
says_up() { pgrep -f "voice/says.py .*$Q" >/dev/null || { setsid nice $KURAL_VOICE_PYTHON $K/says.py $KURAL_VOICE_MODELS $Q >$Q/log 2>&1 & sleep 1; }; }
wavof() { local l="${V:-M1}|${SP:-1}|$1"; local f=$Q/$(printf '%s' "$l" | md5sum | cut -c1-32).wav; if [ ! -f $f ]; then says_up; printf '%s\n' "$l" > $Q/q; local i; for i in $(seq 200); do [ -f $f ] && break; sleep .1; done; fi; echo $f; }
pre() { local t; for t in "$@"; do wavof "$t" >/dev/null; done; }
says() { local f; f=$(wavof "$1"); mark "ME: $1"; in_ pw-play --target feed $f; mark "ME done"; [ -n "$2" ] && sleep $2; return 0; }
play() { mark "PLAY $1"; in_ pw-play --target feed "$1"; mark "PLAY done"; }
mark() { page "window.__v?.push([Date.now(),'me',$(python3 -c 'import json,sys;print(json.dumps(sys.argv[1]))' "$1")]),0" >/dev/null; }
# what is seen of the conversation, with its time: the button's word, the line above the box, the small message, the list
watch_() { page "(()=>{ if(window.__w) return 0; window.__v=[]; let was={}; const q=(s)=>[...document.querySelectorAll(s)].filter(e=>e.checkVisibility()).map(e=>e.innerText.replace(/\s+/g,' ').trim()).join(' | '); window.__w=setInterval(()=>{ const now={btn:q('.vm .w'),line:q('${LINE:-.kline,.nt,.ql}').slice(0,300),toast:q('.toast').slice(0,200)}; for(const k in now) if(now[k]!==(was[k]||'')) __v.push([Date.now(),k,now[k]]); was=now; },40); return 1})()" >/dev/null; }
seen_() { page "(()=>{const l=__v; window.__v=[]; const t0=l[0]?.[0]; return l.map(([t,k,v])=>((t-t0)/1000).toFixed(2)+' '+k+': '+v).join('\n')})()" | sed 's/^"//;s/"$//;s/\\n/\n/g'; }
rec() { in_ pw-record --target nowhere -P stream.capture.sink=true --format s16 --channels 1 --rate 16000 $Q/out.wav >/dev/null 2>&1 & RECP=$!; }
rec_off() { kill -TERM $RECP; wait $RECP 2>/dev/null; sleep .3; }
hears() { $KURAL_VOICE_PYTHON - "$1" $KURAL_VOICE_MODELS/whisper <<'E'
import sys,wave,numpy as np; from faster_whisper import WhisperModel; w=wave.open(sys.argv[1]); x=np.frombuffer(w.readframes(1<<30),"<i2").astype("f4")/32768      # (16 kHz, one channel, as rec makes it)
s,_=WhisperModel(sys.argv[2],device="cpu",compute_type="int8").transcribe(x,language="en"); [print(f"{x.start:.1f}-{x.end:.1f} {x.text}") for x in s]
E
}
txt() { page "document.body.innerText" | sed 's/\\n/\n/g'; }
talk() { echo "$1" > $FAKE_DIR/talk.json; }; choose() { echo "$1" > $FAKE_DIR/choose.json; }
flag() { echo "${2:-}" > "${FAKE_DIR:?}/${1:?}"; }; unflag() { rm -f "${FAKE_DIR:?}/${1:?}"; }      # offline, limit, out
# a quiet room instead of a dead microphone: noise at -65 dB, for hours
room() { [ -f $Q/room.wav ] || $KURAL_VOICE_PYTHON -c "
import numpy as np,wave,sys; w=wave.open(sys.argv[1],'wb'); w.setnchannels(1); w.setsampwidth(2); w.setframerate(16000); w.writeframes((np.random.default_rng(1).normal(0,18,16000*3600)).astype('<i2').tobytes())" $Q/room.wav; (XDG_RUNTIME_DIR=$X setsid pw-play --target feed $Q/room.wav >/dev/null 2>&1 &); }
rec2() { in_ pw-record --target feed -P stream.capture.sink=true --format s16 --channels 1 --rate 16000 $Q/in.wav >/dev/null 2>&1 & RECI=$!; rec; sleep .4; }
rec2_off() { kill -TERM $RECI; rec_off; }
# who made a sound when: two lines, 10 letters a second
who() { $KURAL_VOICE_PYTHON - $Q/in.wav $Q/out.wav <<'E2'
import sys,wave,numpy as np
for n,f in (("me ",sys.argv[1]),("kural",sys.argv[2])):
    w=wave.open(f); x=np.frombuffer(w.readframes(1<<30),"<i2").astype(float); k=1600; e=[np.abs(x[i:i+k]).max() for i in range(0,len(x)-k,k)]; s="".join("#" if v>600 else "." for v in e); r=[]; on=None
    for i,c in enumerate(s+"."):
        if c=="#" and on is None: on=i
        elif c=="." and on is not None and "#" not in s[i:i+3]: r.append(f"{on/10:.1f}-{i/10:.1f}"); on=None
    print(n," ".join(r))
E2
}
# one spoken command -> what Kural answered with (line), and what stands in front
one() { seen_ >/dev/null; says "$1" ${2:-4.5} >/dev/null; printf '%-34s -> %s\n' "$1" "$(seen_ | grep -E 'line:|toast' | sed 's/^[0-9.]* line: *//' | grep -v '^$' | paste -sd'~' | cut -c1-260)"; }
# where he is: page, status bar of the editor
at_() { page "(document.querySelector('.seg [aria-selected=true],.seg .on')?.innerText||'')+' | '+(document.querySelector('[role=dialog] h1,[role=dialog] h2,.set h1')?.innerText||'')"; }
one2 () 
{ 
    seen_ > /dev/null;
    says "$1" ${2:-4} > /dev/null;
    printf '%-30s -> %s\n' "$1" "$(seen_ | grep -vE 'btn' | grep -E 'done|line:|toast' | paste -sd'~' | cut -c1-260)"
}
