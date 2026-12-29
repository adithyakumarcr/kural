// "Clone a repository": git clone into a new folder, over https or SSH only, without ever asking for a password in a place
// nobody sees. How far it is goes to state.clone. A half clone is removed: only the folder made here.
const fs = require("fs"), path = require("path"), os = require("os"), { execFile } = require("child_process"), { spawn } = require("../claude/kids"), { killTree } = require("../claude/killtree");
const git = require("./git"), { settled } = require("../core/path");

/** "" when the address may be cloned, else why not. */
function refused(url) {
  const u = String(url || "");
  if (!u) return "Paste the address of a repository.";
  if (u.startsWith("-") || /[\s\x00-\x1f]/.test(u) || u.includes("::")) return "That is not an address of a repository.";
  if (/^(https|ssh):\/\/(?!-)[^/]*[^/-]\/.+/.test(u) && !/^ssh:\/\/[^/]*@-/.test(u)) return "";
  if (!u.includes("://") && /^[A-Za-z0-9_][\w.-]*@[A-Za-z0-9_[][\w.\-[\]:]*:(?!-)[^:]+$/.test(u)) return "";
  return "Kural clones over https or SSH: https://..., ssh://... or git@host:path.";
}
/** The name of the new folder: the last part of the address, without .git. */
const nameOf = (url) => String(url).replace(/[?#].*$/, "").replace(/\/+$/, "").replace(/\.git$/, "").split(/[/:]/).pop().replace(/[^\w.-]/g, "-").replace(/^[.-]+/, "") || "repository";

/** One line of git's progress -> how far of the whole, or null. */
function percent(line) {
  const m = /(Counting objects|Compressing objects|Receiving objects|Resolving deltas|Updating files|Checking out files):\s+(\d+)%/.exec(line); if (!m) return null;
  const [from, to] = { "Counting objects": [0, 3], "Compressing objects": [3, 5], "Receiving objects": [5, 80], "Resolving deltas": [80, 93] }[m[1]] || [93, 100];
  return Math.round(from + ((to - from) * m[2]) / 100);
}
/** Git's words -> a sentence for him. */
function why(err, url) {
  const e = String(err);
  if (/No space left on device|not enough space on the disk|Disk quota exceeded/i.test(e)) return "The disk is full. Make room, then clone again.";
  if (/certificate/i.test(e) && /^https:/.test(url)) return "This computer doesn't trust the server's certificate. For your own server use its SSH address (git@...).";
  if (/Permission denied|Authentication failed|could not read (Username|Password)|terminal prompts disabled|returned error: 40[13]|Host key verification failed/i.test(e))
    return /Host key verification/i.test(e) ? "SSH doesn't know this server yet. Connect to it once in a terminal, then try again." : /^https:/.test(url) ? "No access. For a private repository use its SSH address (git@...)." : "No access: your SSH key is not accepted there.";
  if (/not found|does not exist|does not appear to be a git repository|returned error: 404/i.test(e)) return "There is no repository at that address, or you have no access to it.";
  if (/Could not resolve host|unable to access|Connection (refused|timed out)|Network is unreachable/i.test(e)) return "The server can't be reached. Check the address and your network.";
  const l = e.split("\n").map((x) => x.trim()).filter(Boolean), what = (l.find((x) => /^(fatal|error):/.test(x)) || l.pop() || "").replace(/^(fatal|error|remote):\s*/, "");      // the first is the cause, the last often "and the repository exists."
  return what ? `Git couldn't clone it: ${what.slice(0, 200)}` : "Git couldn't clone it.";
}

/** What stands at the end, without the steps of a progress line. (ssh ends its lines with \r\n: they stay.) */
const plain = (err) => String(err).replace(/\r\n/g, "\n").replace(/[^\n]*\r/g, "");
/** His own core.sshCommand (another key, another program), or "". */
const own = (bin) => new Promise((done) => execFile(bin, ["config", "--global", "--includes", "core.sshCommand"], { cwd: os.tmpdir(), timeout: 5000, windowsHide: true }, (e, out) => done(e ? "" : String(out).trim())));
/** ... which never waits for an answer nobody can give. Another program than ssh doesn't know these words. */
const sshWith = (cmd) => (!cmd || /^"?(?:[^"\s]*[\\/])?ssh(?:\.exe)?"?(?:\s|$)/i.test(cmd) ? `${cmd || "ssh"} -o BatchMode=yes -o ConnectTimeout=30 -o ServerAliveInterval=15` : cmd);

/** The environment for a git that goes to a server: only these protocols, never a question nobody sees. */
async function quiet(bin, protocols = "https:ssh") {
  const env = { ...process.env, GIT_ALLOW_PROTOCOL: protocols, GIT_TERMINAL_PROMPT: "0", LC_ALL: "C", GIT_HTTP_LOW_SPEED_LIMIT: "1", GIT_HTTP_LOW_SPEED_TIME: "60",
    ...(process.env.GIT_SSH_COMMAND || process.env.GIT_SSH ? {} : { GIT_SSH_COMMAND: sshWith(await own(bin)) }) };
  delete env.GIT_ASKPASS; delete env.SSH_ASKPASS; return env;
}

function cloner(ctx) {
  let child = null, busy = false, off = false;
  const show = (v) => ctx.set("clone", v);
  async function clone({ url, into }) {
    url = String(url || "").trim();
    const bad = refused(url); if (bad) throw ctx.no("address", bad);
    if (busy) throw ctx.no("busy", "A repository is being cloned. Wait until it is done.");
    // nothing typed: "projects" in the home folder; ~ as a terminal reads it
    into = String(into || "").trim().replace(/^~(?=$|[\\/])/, os.homedir()) || path.join(os.homedir(), "projects");
    if (!path.isAbsolute(into)) throw ctx.no("path", "Choose the folder to clone into.");
    const dir = path.join(into, nameOf(url));
    busy = true; off = false; const over = () => { if (off) { show(null); throw ctx.no("stopped", ""); } };
    try {
      await settled();      // (git-lfs and a credential helper of his)
      const bin = await git.gitPath(); if (!bin) throw ctx.no("git", git.noGit(process.platform, ", then clone again"));
      try { fs.mkdirSync(into, { recursive: true }); fs.mkdirSync(dir); } catch (e) {
        throw ctx.no(e.code === "EEXIST" ? "exists" : "path", e.code === "EEXIST" ? `There is a folder ${path.basename(dir)} there already.` : "Kural can't make a folder there.");
      }
      show({ url, state: "run", pct: 0, t: "Connecting..." });
      const env = await quiet(bin);
      if (off) fs.rmSync(dir, { recursive: true, force: true }); over();
      const { code, err } = await new Promise((done) => {
        let err = "", pct = 0;
        child = spawn(bin, ["clone", "--progress", "--", url, dir], { env, cwd: os.tmpdir(), stdio: ["ignore", "ignore", "pipe"] });
        child.stderr.setEncoding("utf8");
        child.stderr.on("data", (d) => {
          err = (err + d).slice(-4000);
          for (const line of d.split(/[\r\n]+/)) { const p = percent(line); if (p !== null && p > pct) show({ url, state: "run", pct: (pct = p), t: line.split(":")[0].replace(/^remote:?\s*/, "") || "Cloning" }); }
        });
        child.on("error", (e) => done({ code: -1, err: e.message })); child.on("close", (code) => done({ code, err }));
      });
      child = null;
      if (code !== 0 || off) {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); over();
        const t = why(plain(err), url); show({ url, state: "bad", pct: 0, t }); throw ctx.no("clone", t);
      }
      show(null);
      return { folder: dir };
    } finally { busy = false; }
  }
  return { clone, stop() { off = true; killTree(child); } };
}
module.exports = Object.assign(cloner, { refused, nameOf, percent, why, plain, sshWith, quiet });
