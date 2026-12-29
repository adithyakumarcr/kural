"""The last step of scripts/app/build.sh: makes a freshly built VSCodium into Kural 2 (names, mark, app/, bridge/).
   package.py <repository> <app folder, on a Mac the .app>. Which system it is for shows in the folder itself.
   Behaviour is changed in patches/kural, never here."""
import base64, hashlib, json, os, plistlib, re, shutil, subprocess, sys

root, out = sys.argv[1:3]
C = os.path.join(out, "Contents"); MAC, WIN = os.path.isdir(C), os.path.isfile(os.path.join(out, "VSCodium.exe"))
app = os.path.join(C, "Resources", "app") if MAC else os.path.join(out, "resources", "app")
NAME, TITLE, REPO = "kural-2", "Kural 2", "https://github.com/adithyakumarcr/kural"
# The program itself is called as in 1.x (Kural.app with Contents/MacOS/Kural, Kural.exe): Kural 2 takes its place, and 1.x's
# updater and setup look for these names. The data has names of its own: that is what TITLE and NAME are in product.json.
PROGRAM = "Kural"
def load(p):
    with open(p, encoding="utf-8") as f: return json.load(f)
def save(p, d, **k):
    with open(p, "w", encoding="utf-8", newline="\n") as f: json.dump(d, f, ensure_ascii=False, **k)

# 1. Names. Every folder and address of its own: Kural 2 must share nothing with the installed Kural (1.x) or VSCodium
pp = os.path.join(app, "product.json"); product = load(pp)
names = dict(nameShort=TITLE, nameLong=TITLE, applicationName=NAME, dataFolderName=f".{NAME}", sharedDataFolderName=f".{NAME}-shared", urlProtocol=NAME, linuxIconName=NAME, linuxDesktopName=NAME,
             serverApplicationName=f"{NAME}-server", serverDataFolderName=f".{NAME}-server", tunnelApplicationName=f"{NAME}-tunnel", darwinBundleIdentifier="com.kural", win32MutexName=NAME, win32DirName=TITLE, win32NameVersion=TITLE,
             win32RegValueName="Kural2", win32AppUserModelId="Kural.Kural2", win32ShellNameShort=TITLE, reportIssueUrl=f"{REPO}/issues/new", licenseUrl=f"{REPO}/blob/main/LICENSE")
old = {k: product[k] for k in names if k in product}; product.update(names)
GONE = ("updateUrl", "downloadUrl", "releaseNotesUrl", "twitterUrl", "requestFeatureUrl", "tipsAndTricksUrl", "introductoryVideosUrl", "voiceWsUrl",
        "tunnelApplicationConfig")      # without it VS Code has no Remote Tunnels: they need an account of Microsoft or GitHub
for k in GONE: product.pop(k, None)
# VS Code looks for Copilot's GitHub login at every start, and that reads the system's key store: a provider that doesn't exist
for kind in ("default", "enterprise"):
    if isinstance(product.get("defaultChatAgent", {}).get("provider", {}).get(kind), dict): product["defaultChatAgent"]["provider"][kind]["id"] = "kural-no-default-account"
# Help > About
def git(*a): return subprocess.run(["git", "-C", root, *a], capture_output=True, text=True).stdout.strip()
product["kural"] = {"version": load(os.path.join(root, "app", "package.json"))["version"], "commit": git("rev-parse", "--short", "HEAD") + (" with changes" if git("status", "--porcelain", "-uno") else "")}
bridge = load(os.path.join(root, "bridge", "package.json"))
product.setdefault("extensionEnabledApiProposals", {})[f'{bridge["publisher"]}.{bridge["name"]}'] = bridge.get("enabledApiProposals", [])
product["kuralSource"] = {**product.get("kuralSource", {}), "patches": sorted(f[:-6] for f in os.listdir(os.path.join(root, "patches", "kural")) if f.endswith(".patch"))}

# The build has written a copy of the product into some programs (the command line's one uses it)
def names_in(text):
    for k, v in old.items(): text = text.replace(f'{k}:{json.dumps(v)}', f'{k}:{json.dumps(names[k])}')
    for k in GONE: text = re.sub(rf',{k}:"[^"]*"', "", text)
    return text
for folder, _, files in os.walk(os.path.join(app, "out")):
    for f in files:
        p = os.path.join(folder, f)
        if not f.endswith(".js"): continue
        with open(p, encoding="utf-8", newline="") as h: text = h.read()
        if f'applicationName:{json.dumps(old["applicationName"])}' not in text: continue
        with open(p, "w", encoding="utf-8", newline="") as h: h.write(names_in(text))
# 2C6: no tab for comments in the panel
with open(os.path.join(app, "out", "vs", "workbench", "workbench.desktop.main.css"), "a", encoding="utf-8") as f: f.write('\n.part.panel .composite-bar .action-item:has([aria-label^="Comments"]){display:none!important}\n')
# bridge/save.js: what an open editor knows of its file on disk, set for one named file (VS Code's own way, "revert",
# takes the editor in front, whichever that is by then). null: the file is newer than anything it knows, so it won't write
wb = os.path.join(app, "out", "vs", "workbench", "workbench.desktop.main.js")
with open(wb, encoding="utf-8", newline="") as h: text = h.read()
W = r"[A-Za-z0-9_$]+"
cmd = re.search(rf'({W})\.registerCommand\("_workbench\.colorizeTextMateTokens",async\(({W}),({W})\)=>\{{let {W}=\2\.get\(({W})\),{W}=\3\?\(await {W}\.files\.resolve', text)
uri = re.search(rf'registerCommand\("_workbench\.changes",.{{0,120}}?resource:({W})\.revive\(', text)
end = text.rfind("export{")
if not (cmd and uri and end > 0 and "lastResolvedFileStat" in text): sys.exit("package.py: the editor's text files aren't where they were (_kural.disk)")
reg, files, URI = cmd.group(1), cmd.group(4), uri.group(1)
# Three more, found by shape like the one above. A save that a clash refuses asks Kural's question (bridge/save.js), not
# VS Code's "content is newer" (that one only when the bridge can't ask), also for text that came back after a crash; Ctrl+L in the Explorer needs to know what is chosen there; Ctrl+P also lists the files
# beside the repositories (bridge/beside.js hands them over)
ids = {n: re.search(rf'({W})={W}\("{n}"\)', text) for n in ("explorerService", "commandService")}
save_error = re.compile(rf'onSaveError\(({W}),({W}),({W})\)\{{(?=let {W}=\1,{W}=\2\.resource,)')
quick = re.compile(rf'_reason:"openFileHandler",extraFileResources:(this\.instantiationService\.invokeFunction\({W}\)),')
if not (all(ids.values()) and len(save_error.findall(text)) == 1 and len(quick.findall(text)) == 1): sys.exit("package.py: VS Code's save errors, Explorer or file search aren't where they were")
explorer, commands = ids["explorerService"].group(1), ids["commandService"].group(1)
text = save_error.sub(lambda m: "onSaveError({0},{1},{2},own){{if(!own&&({1}?.lastResolvedFileStat?.etag===\"kural-clash\"||{0}?.fileOperationResult===3&&{1}.resource.scheme===\"file\")){{this.instantiationService.invokeFunction(k=>k.get(%s)).executeCommand(\"kuralBridge.clashSave\",{1}.resource.toString(),{2}?.reason).catch(()=>this.onSaveError({0},{1},{2},!0));return}}".format(*m.groups()) % commands, text)
# Closing (the window: the tracker of VS Code's safety copies; one tab: its group) goes on by itself when a save was refused and he answered Kural's
# question with one of the texts; a question that stands already when he closes is the one that counts. Without an answer of the bridge within 2 s it is as always.
# Text that came into another file meanwhile breaks it off. And a closing that is broken off: VS Code hears of no save while it closes, so the
# copy of a file that was saved then stayed, and came back over newer work at a later start. All that was unsaved before is looked at again
for name, own, js in (
    ("confirmBeforeShutdown", "_kuralConfirm", 'async confirmBeforeShutdown(l){const i=this.editorService.instantiationService,had=new Set(this.workingCopyService.modifiedWorkingCopies),on=await kuralClash(i,l,!1),left=()=>l.filter(x=>x.isModified()),e=left();if(e.some(x=>on.includes(`${x.resource}`))||e.length&&await this._kuralConfirm(e)&&(!(await kuralClash(i,e,!0)).length||left().length)||this.workingCopyService.modifiedWorkingCopies.some(x=>!had.has(x)))return!0;return this.noVeto(l)}'),
    ("onFinalBeforeShutdown", "_kuralFinal", 'async onFinalBeforeShutdown(r){const now=()=>this.workingCopyService.modifiedWorkingCopies,l=now();let no=!0;try{no=await this._kuralFinal(r)}finally{if(no)for(const x of new Set([...l,...now()]))x.isModified()?this.scheduleBackup(x):this.discardBackup(x)}return no}'),
    ("doHandleCloseConfirmation", "_kuralClose", 'async doHandleCloseConfirmation(e,o){const no=await this._kuralClose(e,o);return no&&e.isDirty()&&(await kuralClash(this.instantiationService,[e.primary??e],!0)).length?e.isDirty():no}')):
    if text.count(f"async {name}(") != 1 or not all(f"{x}(" in text for x in ("noVeto", "scheduleBackup", "discardBackup")): sys.exit(f"package.py: VS Code's closing isn't what it was ({name})")
    text = text.replace(f"async {name}(", f"{js}async {own}(")
text = quick.sub(lambda m: f'_reason:"openFileHandler",extraFileResources:[...{m.group(1)}??[],...globalThis.kuralBeside??[]],', text)
# A file that changed on disk comes into an open editor as ONE piece from the first changed line to the last, and the cursor lands behind
# it. Taken in place by place (the same comparison of lines as in bridge/save.js) it stays in its line. 600 and
# 1000: this runs where he types, a file that was written anew comes as one piece. ops1 is ops of merge.js without its memory of what was found
whole = re.compile(rf'static _computeEdits\((?={W},{W}\)\{{let {W}={W}\.getLineCount\(\))')
with open(os.path.join(root, "app", "host", "changes", "merge.js"), encoding="utf-8") as h: merge = h.read()
parts = [re.search(p, merge, re.M | re.S) for p in (r"^const lines = .*?;$", r"^function ops1\(.*?^}$", r"^const fine = .*?;$", r"^function ends\(.*?^}$")]
if not (all(parts) and len(whole.findall(text)) == 1): sys.exit("package.py: VS Code's way to take in a changed file, or merge.js, isn't what it was")
text = whole.sub("static _computeEdits(m,b){return kuralPlaces(m,this._kuralWhole(m,b))}static _kuralWhole(", text)
end = text.rfind("export{")
text = text[:end] + 'const kuralClash=async(i,l,saved)=>{try{const run=(...a)=>i.invokeFunction(k=>k.get(%s)).executeCommand("kuralBridge.clashOver",l.map(x=>`${x.resource}`),saved,...a),on=await Promise.race([run(),new Promise(r=>setTimeout(r,2e3))]);return on?.length?await run(!0):[]}catch{return[]}};' % commands + "const kuralPlaces=(()=>{const MOST=600;" + "\n".join(m.group(0) for m in parts) + """
return(m,all)=>all.flatMap(whole=>{const{range:r,text}=whole,a=lines(m.getValueInRange(r)),l=fine(ops1(a,lines(text)));if(l.length>1000)return whole;
const at=(n,t)=>{const l=(t.match(/\\n/g)||[]).length,c=t.length-t.lastIndexOf("\\n")-1;return[n+l,c+(l||n>r.startLineNumber?1:r.startColumn)]};
return l.map(o=>{const x=a.slice(o.s,o.e).join(""),y=o.l.join(""),[i,j]=ends(x,y),[s,c]=at(r.startLineNumber+o.s,x.slice(0,i)),[e,d]=at(r.startLineNumber+o.s,x.slice(0,x.length-j));
return{range:{startLineNumber:s,startColumn:c,endLineNumber:e,endColumn:d},text:y.slice(i,y.length-j),forceMoveMarkers:!0}})})})();
""" + text[end:]
end = text.rfind("export{")
with open(wb, "w", encoding="utf-8", newline="") as h: h.write(text[:end] + f'{reg}.registerCommand("_kural.selected",s=>s.get({explorer}).getContext(!0).map(x=>x.resource.toString()));{reg}.registerCommand("_kural.beside",(s,l)=>{{globalThis.kuralBeside=l.map(u=>{URI}.revive(u))}});' + f'{reg}.registerCommand("_kural.disk",async(s,u,v)=>{{let m=s.get({files}).files.get({URI}.revive(u)),o=m&&m.lastResolvedFileStat;if(!o)return!1;if(v===!0)return m.resolve().then(()=>!0);m.lastResolvedFileStat={{...o,...v?{{mtime:v.mtime,size:v.size,etag:"kural-seen"}}:{{mtime:0,etag:"kural-clash"}}}};return!0}});' + text[end:])
for f in list(product.get("checksums", {})):                      # VS Code calls itself broken when one of these files doesn't fit
    with open(os.path.join(app, "out", f), "rb") as h: product["checksums"][f] = base64.b64encode(hashlib.sha256(h.read()).digest()).decode().rstrip("=")
save(pp, product, indent=1)
pk = os.path.join(app, "package.json"); d = load(pk); d["name"], d["desktopName"], d["author"] = TITLE, f"{NAME}.desktop", {"name": "Adithya Chinnakkonda"}; save(pk, d, indent=1)
WORD = re.compile(r"(?<![\w./-])VSCodium(?![\w/-]|\.\w)")          # on its own, never in an address
# the banner of a folder he doesn't trust, in Kural's words ("workspace" is nothing he knows)
READS = re.compile(r"^Restricted Mode is intended for safe code browsing\. Trust this (folder|window|workspace) to enable all features\.")
nls = os.path.join(app, "out", "nls.messages.json"); texts = load(nls); save(nls, [WORD.sub(TITLE, READS.sub("Kural only reads the folders of this project that you haven't trusted.", t).replace("GitHub Copilot CLI, ", "")) if isinstance(t, str) else t for t in texts], separators=(",", ":"))
for folder in os.listdir(os.path.join(app, "extensions")):          # the built-in extensions' setting descriptions name VSCodium too
    p = os.path.join(app, "extensions", folder, "package.nls.json")
    if os.path.isfile(p):
        texts = load(p)          # the strings, not the file's text: there a new line before the word reads as a letter
        for k, v in texts.items():
            if isinstance(v, str): texts[k] = WORD.sub(TITLE, v)
            elif isinstance(v, dict) and isinstance(v.get("message"), str): v["message"] = WORD.sub(TITLE, v["message"])
        save(p, texts, indent=1)

def words(p, change, to=None):                                    # line ends stay as they are: a shell script with CRLF doesn't run
    with open(p, encoding="utf-8", newline="") as f: text = f.read()
    os.remove(p); p = to or p
    with open(p, "w", encoding="utf-8", newline="") as f: f.write(change(text))
    return p
BIN = os.path.join(app if MAC else out, "bin")
if MAC:
    # Electron looks for its four helpers under the app's CFBundleName: all names change together, or it stops at launch
    os.rename(os.path.join(C, "MacOS", "VSCodium"), os.path.join(C, "MacOS", PROGRAM))
    def plist(p, change):
        with open(p, "rb") as f: d = plistlib.load(f)
        change(d)
        with open(p, "wb") as f: plistlib.dump(d, f)
    for s in ("", " (GPU)", " (Plugin)", " (Renderer)"):
        n = f"{PROGRAM} Helper{s}"; h = os.path.join(C, "Frameworks", f"{n}.app"); os.rename(os.path.join(C, "Frameworks", f"VSCodium Helper{s}.app"), h)
        os.rename(os.path.join(h, "Contents", "MacOS", f"VSCodium Helper{s}"), os.path.join(h, "Contents", "MacOS", n))
        plist(os.path.join(h, "Contents", "Info.plist"), lambda d: d.update(CFBundleName=n, CFBundleDisplayName=n, CFBundleExecutable=n, CFBundleIdentifier=d["CFBundleIdentifier"].replace("com.vscodium", "com.kural")))
    def main(d):
        d.update(CFBundleName=PROGRAM, CFBundleDisplayName=PROGRAM, CFBundleExecutable=PROGRAM, CFBundleIdentifier="com.kural", CFBundleIconFile="Kural.icns",
                 CFBundleShortVersionString=product["kural"]["version"], NSHumanReadableCopyright="Adithya Chinnakkonda",
                 CFBundleURLTypes=[{"CFBundleTypeRole": "Viewer", "CFBundleURLName": PROGRAM, "CFBundleURLSchemes": [NAME]}])
        for k in ("CFBundleIconName", "CFBundleHelpBookName", "CFBundleHelpBookFolder"): d.pop(k, None)
        for x in d.get("CFBundleDocumentTypes", []): x["CFBundleTypeName"] = x["CFBundleTypeName"].replace("VSCodium", PROGRAM).replace("VS Code", PROGRAM)
        # without a text macOS ends the app when something in it (a program in the terminal, an extension) asks for the device
        d.update(NSMicrophoneUsageDescription="Kural listens only while you talk to it.", NSCameraUsageDescription="Kural itself never uses the camera. A program or extension you started in it asks for it.",
                 NSAudioCaptureUsageDescription="Kural itself never records the sound of the computer. A program you started in it asks for it.",
                 NSAppleEventsUsageDescription="A program you started in Kural wants to control another app.",
                 NSLocalNetworkUsageDescription="Kural reaches the computers you linked, and the servers of your projects, in your network.")
        for k, v in d.items():
            if k.endswith("UsageDescription"): d[k] = v.replace("Visual Studio Code", PROGRAM).replace("VSCodium", PROGRAM)
    plist(os.path.join(C, "Info.plist"), main)
elif WIN:
    os.rename(os.path.join(out, "VSCodium.exe"), os.path.join(out, f"{PROGRAM}.exe"))
    words(os.path.join(out, "VSCodium.VisualElementsManifest.xml"), lambda s: s.replace("VSCodium", PROGRAM), os.path.join(out, f"{PROGRAM}.VisualElementsManifest.xml"))
    # made with the Electron and the files from before; one that doesn't fit is never used, it would only take room
    shutil.rmtree(os.path.join(app, "node-compile-cache"), ignore_errors=True)
    for f in ("codium-tunnel.exe",):
        if os.path.isfile(os.path.join(BIN, f)): os.remove(os.path.join(BIN, f))
else: os.rename(os.path.join(out, "codium"), os.path.join(out, NAME))
# The command: under its own name (VS Code looks for the product's applicationName) and as `kural`, the one he types
own = PROGRAM if MAC or WIN else TITLE
def told(s):                                                      # `kural --version` and `--help` begin with Kural's own version. Only here: product.json's `version` is VS Code's, which extensions are measured by
    first, end, rest = s.partition("\n"); line = f"Kural {product['kural']['version']}"; cr = "\r" if first.endswith("\r") else ""
    if first.startswith("#!"): return f'{first}\ncase "$1" in -v|--version|-h|--help) echo "{line}";; esac\n{rest}'
    if first.strip().lower() == "@echo off": return first + end + "".join(f'if "%~1"=="{a}" echo {line}{cr}\n' for a in ("-v", "--version", "-h", "--help")) + rest
    print("package.py: the command doesn't say Kural's version: its first line is not what it was", file=sys.stderr); return s
if WIN: shutil.copy(words(os.path.join(BIN, "codium.cmd"), lambda s: told(s.replace("VSCodium.exe", f"{PROGRAM}.exe")), os.path.join(BIN, f"{NAME}.cmd")), os.path.join(BIN, "kural.cmd"))
cli = words(os.path.join(BIN, "codium"), lambda s: told(re.sub(r"\bcodium\b", NAME, s).replace(".vscodium-server", f".{NAME}-server").replace("VSCodium", own)), os.path.join(BIN, NAME)); os.chmod(cli, 0o755)
if WIN: shutil.copy(cli, os.path.join(BIN, "kural"))
if MAC: os.symlink(NAME, os.path.join(BIN, "kural"))

# 2. The mark: the two K of slashes (app/ui/src/parts/icons.js)
MARK = json.loads(re.search(r"export const MARK = (\{.*?\});", open(os.path.join(root, "app", "ui", "src", "parts", "icons.js"), encoding="utf-8").read()).group(1))
def svg(a, b, size=16, back="", pad=0.0, op=1): return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{size}" height="{size}" viewBox="{-pad} {-pad} {16 + 2 * pad} {16 + 2 * pad}">{back}<g opacity="{op}">' + "".join(f'<path d="{p}" fill="{b if k else a}"/>' for p, k in MARK["p"]) + "</g></svg>")
def put(name, text):
    for folder, _, files in os.walk(os.path.join(app, "out")):
        if name in files:
            with open(os.path.join(folder, name), "w", encoding="utf-8") as f: f.write(text)
for name, colour, op in (("dark", "#ffffff", .09), ("light", "#000000", .08), ("hcDark", "#ffffff", .3), ("hcLight", "#000000", .3)): put(f"letterpress-{name}.svg", svg(colour, colour, 260, op=op))
put("code-icon.svg", svg("#E6E9EA", "#47CFD6", 1024, '<rect x="-6" y="-6" width="28" height="28" rx="6.2" fill="#0E1112"/>', 6))
PICS = os.path.join(root, "assets", "kural-2")                    # drawn once by scripts/app/make-icon.py
if MAC:
    old_icon = os.path.join(C, "Resources", "VSCodium.icns")
    if os.path.isfile(old_icon): os.remove(old_icon)
    shutil.copy(os.path.join(PICS, "kural.icns"), os.path.join(C, "Resources", "Kural.icns"))
elif WIN:                                                         # (the icon inside Kural.exe: scripts/app/make-win.sh)
    w = os.path.join(app, "resources", "win32"); shutil.copy(os.path.join(PICS, "kural.ico"), os.path.join(w, "code.ico"))
    for s in (70, 150): shutil.copy(os.path.join(PICS, f"tile-{s}.png"), os.path.join(w, f"code_{s}x{s}.png"))
else: shutil.copy(os.path.join(PICS, "kural.png"), os.path.join(app, "resources", "linux", "code.png"))

# 3. Kural's own parts, without their tests and stand-ins
skip = shutil.ignore_patterns("test", "standin", "node_modules", "dev.js", "plain.html", "README.md", "make-themes.mjs", "*.map")
to = os.path.join(app, "kural", "app"); os.makedirs(to)
for part in ("frame", "host", "protocol"): shutil.copytree(os.path.join(root, "app", part), os.path.join(to, part), ignore=skip)
shutil.copytree(os.path.join(root, "app", "ui", "dist"), os.path.join(to, "ui", "dist")); shutil.copy(os.path.join(root, "app", "package.json"), to)
for f in ("LICENSE", "THIRD_PARTY_NOTICES.md"): shutil.copy(os.path.join(root, f), os.path.join(app, "kural"))
shutil.copytree(os.path.join(root, "bridge"), os.path.join(app, "extensions", bridge["name"]), ignore=skip)
# The licences of what is bundled into the page (Vue, the fonts, the icons): their texts must come with every copy
bundled = load(os.path.join(root, "app", "package.json"))["dependencies"]; os.makedirs(os.path.join(app, "kural", "licenses"))
for n in bundled: shutil.copy(os.path.join(root, "app", "node_modules", *n.split("/"), "LICENSE"), os.path.join(app, "kural", "licenses", n.split("/")[-1] + ".txt"))
for n in ("icons", "code"): shutil.copy(os.path.join(root, "extension", "media", "codicons", f"LICENSE-{n}"), os.path.join(app, "kural", "licenses", f"codicons-{n}.txt"))
# The dependency 1.x replaces by a reviewed newer one, here too
sys.path.insert(0, os.path.join(root, "scripts")); from runtime_dependencies import install as newer; newer(app)
for folder, _, files in os.walk(app):                             # maps for looking at the compiled code: a third of the size
    for f in files:
        if f.endswith((".js.map", ".mjs.map", ".cjs.map", ".css.map")): os.remove(os.path.join(folder, f))
left = [k for k, v in product.items() if isinstance(v, str) and re.search(r"codium", v, re.I) and k not in ("commit",)]
print("names changed; still with VSCodium in product.json:", ", ".join(left) or "none")
