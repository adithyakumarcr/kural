// The installer of another company, only after his click: Claude Code, ChatGPT's program, Gemini's. It is a script, and `curl … | bash` runs the first half of one
// when the internet goes. So it is fetched whole first, over https only, into a folder of its own (0700, also for its temporary files, gone afterwards);
// and it runs only when it came from the company itself. Every fault is one line that begins with "kural: ": a sentence for him.
const fs = require("fs"), os = require("os"), path = require("path"), kids = require("../claude/kids"), WIN = process.platform === "win32";
const re = (hosts) => `^([a-z0-9-]+\\.)*(${hosts.map((h) => h.replace(/\./g, "\\.")).join("|")})$`, ELSE = ["The installer’s address led to ", ", which is another company’s. Nothing was run."];
const UNIX = `command -v curl >/dev/null || { echo "kural: Installing needs curl, and it isn’t on this computer. Install it first (Ubuntu: sudo apt install curl)." >&2; exit 9; }
u=$(curl -fsSL --proto =https --proto-redir =https --max-redirs 5 --connect-timeout 30 -o "$3/install.sh" -w '%{url_effective}' "$1") || exit
h=\${u#https://}; h=\${h%%[/:?#]*}; [[ "$u" == https://* && "$h" =~ $2 ]] || { echo "kural: ${ELSE[0]}$h${ELSE[1]}" >&2; exit 9; }
exec "$4" "$3/install.sh"`;
// (the same with Windows PowerShell 5.1; it gives bytes when the server doesn't call it a text. No double quotes in here: they would have to survive the command line)
const win = (url, hosts) => `$t = & { $ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'; $r = Invoke-WebRequest -UseBasicParsing -Uri '${url}'; $u = $r.BaseResponse.ResponseUri; if ($u.Scheme -ne 'https' -or $u.Host -notmatch '${re(hosts)}') { [Console]::Error.WriteLine('kural: ${ELSE[0].replace("’", "''")}' + $u.Host + '${ELSE[1].replace("’", "''")}'); exit 9 }; $c = $r.Content; if ($c -is [byte[]]) { $c = [Text.Encoding]::UTF8.GetString($c) }; $c.TrimStart([char]0xFEFF) }; if (!$t) { exit 1 }; Invoke-Expression $t`;
/** {url: without its ending, hosts: the company's, sh} -> the child. */
function installer({ url, hosts, sh = "bash" }, env) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "kural-install-")), o = { cwd: dir, env: { ...env, TMPDIR: dir, TEMP: dir, TMP: dir }, stdio: ["ignore", "pipe", "pipe"] };
  const p = WIN ? kids.spawn("powershell.exe", ["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", win(`${url}.ps1`, hosts)], o) : kids.spawn("bash", ["-c", UNIX, "kural", `${url}.sh`, re(hosts), dir, sh], o);
  const gone = () => fs.rm(dir, { recursive: true, force: true, maxRetries: 5 }, () => {}); p.once("close", gone); p.once("error", gone); return p;
}
/** What it said is wrong, in words for him, or "". */
const fault = (raw) => /^kural: (.+)$/m.exec(raw)?.[1].trim() || "";
module.exports = { installer, fault, win };
