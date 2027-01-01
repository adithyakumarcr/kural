# bash only:  AREA=<a name of your own> . scripts/kit/kit.sh        (README.md beside it)
KIT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"; TREE="${TREE:-$(cd "$KIT/../.." && pwd)}"; mkdir -p "$TREE/build"; B="$(readlink -f "$TREE/build")"; : "${AREA:?a name of your own}"
# a screen and a port of its own, from the name (:300 to :899)
N=${N:-$((300 + $(printf %s "$AREA" | cksum | cut -d' ' -f1) % 600))}; PORT=$((44000+N)); NAME=kit-$AREA; RUN=$B/run/kit; SAMPLE=$B/run/$NAME-sample; SHOTS=$B/shots/$NAME; D=$B/run/$NAME/data/kural; mkdir -p "$SHOTS" "$RUN"
for n in "$B"/node-v*/bin; do [ -x "$n/node" ] && PATH="$n:$PATH"; done; export PATH DISPLAY=:$N; unset WAYLAND_DISPLAY DBUS_SESSION_BUS_ADDRESS XAUTHORITY
# never your own accounts: stand-ins for Claude and ChatGPT. KURAL_CLAUDE= (empty) takes the real Claude.
export KURAL_CLAUDE="${KURAL_CLAUDE-$TREE/app/host/claude/test/fake-claude.js}" FAKE_DIR="${FAKE_DIR:-$RUN/fake-$AREA}"; [ -n "$KURAL_CLAUDE" ] || unset KURAL_CLAUDE; mkdir -p "$FAKE_DIR"
export KURAL_TEST_CODEX="${KURAL_TEST_CODEX:-$TREE/app/host/ai/test/fake-codex.js}" FAKE_AI="${FAKE_AI:-$RUN/ai-$AREA}"; mkdir -p "$FAKE_AI/codex"
mine(){ local p; p=$(cat "$RUN/$AREA.$1" 2>/dev/null) && [ -n "$p" ] && ps -o args= -p "$p" 2>/dev/null | grep -q "$2" && echo "$p"; }
screen(){ [ -n "$(mine xvfb Xvfb)" ] && return; setsid Xvfb :$N -screen 0 ${SCREEN:-1600x1000}x24 -nolisten tcp >/dev/null 2>&1 & echo $! > "$RUN/$AREA.xvfb"; sleep 1; setsid openbox >/dev/null 2>&1 & echo $! > "$RUN/$AREA.openbox"; sleep .5; }
screen_off(){ bye; local p; for w in "openbox openbox" "xvfb Xvfb"; do p=$(mine $w) && kill $p; done; echo "screen closed"; }
sample(){ [ -d "$SAMPLE" ] && return; "$TREE/scripts/app/sample.sh" "$SAMPLE" >/dev/null; python3 -c "import sys,math;from PIL import Image,ImageDraw;i=Image.new('RGB',(900,420),'white');ImageDraw.Draw(i).line([(x,210-90*math.sin(x/40)) for x in range(900)],'#2a6',4);i.save(sys.argv[1])" "$SAMPLE/weld-cell/weld-module/stitch.png"; }
# the finished program instead of the source: KURAL_BIN=<its folder> HOW=--app
app(){ setsid "$TREE/scripts/app/dev.sh" --name $NAME --display :$N --port $PORT ${HOW:-} "$@" > "$RUN/$AREA.log" 2>&1 & local i; for i in $(seq 60); do sleep .5; page "!!document.querySelector('#app button')" 2>/dev/null | grep -q true && { sleep 1; echo up; return; }; done; echo "did not start: $RUN/$AREA.log"; tail -5 "$RUN/$AREA.log"; }
pids(){ pgrep -f -- "--user-data-dir=$B/run/$NAME/data"; }
bye(){ [ -n "$(pids)" ] || return 0; xdotool key ctrl+q; local i; for i in $(seq 16); do sleep .5; [ -z "$(pids)" ] && { echo closed; return; }; done; pids | xargs -r kill; sleep 1; echo "closed by force"; }
win(){ xdotool search --onlyvisible --name . 2>/dev/null | while read w; do eval "$(xdotool getwindowgeometry --shell $w)"; [ "$WIDTH" -gt 500 ] && echo "$X $Y $WIDTH $HEIGHT $w"; done | tail -1; }
page(){ node "$KIT/cdp.js" $PORT page eval "$1"; }; code(){ node "$KIT/cdp.js" $PORT code eval "$1"; }
hit(){ local at; at=$(node "$KIT/cdp.js" $PORT page hit "$1") || { echo "no button $1"; return 1; }; set -- $at ${2:-1}; at="$(win)"; local X=${at%% *}; at=${at#* }; local Y=${at%% *}; local z; z=$(page "devicePixelRatio"); set -- $(python3 -c "print(round($X+4*($X<80)+$1*$z),round($Y+$2*$z))") ${3:-1}; click $1 $2 $3; }      # at what is on the page now, with a real click
click(){ xdotool mousemove $1 $2; sleep .08; xdotool click ${3:-1}; sleep ${W:-.4}; }                     # X Y of the screen (as in the pictures) [button]
drag(){ xdotool mousemove $1 $2 mousedown 1; sleep .1; local i; for i in 1 2 3 4 5 6 7 8; do xdotool mousemove $(($1+($3-$1)*i/8)) $(($2+($4-$2)*i/8)); sleep .05; done; [ -n "${HOLD:-}" ] || xdotool mouseup 1; sleep .4; }   # X1 Y1 X2 Y2
key(){ xdotool key "$@"; sleep ${W:-.4}; }; type_(){ xdotool type --delay 12 -- "$1"; sleep .3; }; say(){ type_ "$1"; key Return; sleep ${2:-2}; }
shot(){ scrot -o "$SHOTS/$1.png"; [ -n "$2" ] && python3 -c "import sys;from PIL import Image;b=[int(x) for x in sys.argv[2].split(',')];im=Image.open(sys.argv[1]).crop(b);z=float(sys.argv[3]);im.resize((int(im.width*z),int(im.height*z))).save(sys.argv[1])" "$SHOTS/$1.png" "$2" "${3:-1}"; echo "$SHOTS/$1.png"; }      # name [x0,y0,x1,y1 [zoom]]
sheet(){ local o=$1; shift; python3 - "$SHOTS" "$o" "$@" <<'P'
import sys; from PIL import Image; d,o,*n=sys.argv[1:]; l=[Image.open(f"{d}/{x}.png") for x in n]; w=max(i.width for i in l); h=max(i.height for i in l); c=2 if len(l)>1 else 1; r=-(-len(l)//c); s=Image.new("RGB",(c*(w+8),r*(h+8)),"#666")
for k,i in enumerate(l): s.paste(i,(4+k%c*(w+8),4+k//c*(h+8)))
s.save(f"{d}/{o}.png"); print(f"{d}/{o}.png")
P
}
