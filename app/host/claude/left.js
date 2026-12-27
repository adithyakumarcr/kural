// What a host left behind when it died: the programs of the chats (claude and codex, and the commands of a ChatGPT chat), and what it had started for itself (kids.js). They must not go on without anybody.
const fs = require("fs"), path = require("path"), { execFileSync } = require("child_process"), { killTree } = require("./killtree"), { ofCmds, end } = require("./family"), kids = require("./kids");
const up = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
function line(pid) { try { return process.platform === "linux" ? fs.readFileSync(`/proc/${pid}/cmdline`, "utf8") : process.platform === "win32" ? execFileSync("powershell.exe", ["-NoProfile", "-Command", `(Get-CimInstance Win32_Process -Filter 'ProcessId=${+pid}').CommandLine`], { encoding: "utf8", timeout: 5000, windowsHide: true }) : execFileSync("/bin/ps", ["-ww", "-o", "command=", "-p", String(+pid)], { encoding: "utf8", timeout: 5000 }); } catch { return ""; } }
/** Ends them, and the commands that ran then: one that doesn't listen outlives its claude. Resolves when they are gone (Claude ends its commands first, that takes up to 2 s). data: Kural's folder. */
module.exports = function endLeft(data) {
  let l = [], cmds = []; const old = []; try { cmds = JSON.parse(fs.readFileSync(path.join(data, "claude-cmds.json"), "utf8")).map((id) => ({ id })); } catch { /* none */ } try { l = JSON.parse(fs.readFileSync(path.join(data, "claude-pids.json"), "utf8")); } catch { /* none */ }
  const own = kids.left(data), its = ofCmds(cmds).catch(() => []);      // (looked for first: afterwards nobody knows whose child was whose)
  return its.then(async (all) => { const over = end(all); for (const [pid, session] of l) if (session && line(pid).includes(session)) { killTree({ pid, kill() {} }); old.push(pid); }      // the session's id is in its command line: no other program has it
    const t0 = Date.now(); while (old.some(up) && Date.now() - t0 < 4000) await new Promise((r) => setTimeout(r, 50)); await over; if (all.length) await end(await ofCmds(cmds).catch(() => []), 0); await own; return old; });
};
