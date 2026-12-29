#!/usr/bin/env node
// A stand-in for `ssh` (moved from test/fake-ssh.js): it shows a host key, checks the one Kural pinned, takes the password the way the
// real one gets it (SSH_ASKPASS) or the key (its .pub must be in $FAKE_SSH_HOME/.ssh/authorized_keys), then runs the command here with sh.
// Password: $FAKE_SSH_PASSWORD ("secret"). In $FAKE_SSH_HOME: hostkey (another text: another computer), log.jsonl (how it was started, and
// whether it was given a password), ownkey (a key of his own works),
// lose (the connection breaks soon after the command began). Hosts: nowhere, refused, silent.
const { spawnSync, spawn } = require("child_process"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const args = process.argv.slice(2); if (args.includes("-O")) process.exit(0); const home = process.env.FAKE_SSH_HOME, o = {}; args.forEach((a, i) => { if (a === "-o") { const [k, ...v] = args[i + 1].split("="); o[k] = v.join("=").replace(/^"|"$/g, "").replace(/%%/g, "%"); } });
const at = args.indexOf("--"), target = args[at + 1] || "", command = args[at + 2] || "", host = target.split("@").pop(), die = (t, code = 255) => { process.stderr.write(`${t}\n`); process.exit(code); }, read = (f) => { try { return fs.readFileSync(path.join(home, f), "utf8"); } catch { return ""; } };
const log = (more) => fs.appendFileSync(path.join(home, "log.jsonl"), JSON.stringify({ args, ...more }) + "\n");
if (host === "nowhere") die("ssh: Could not resolve hostname nowhere: Name or service not known"); if (host === "refused") die("ssh: connect to host refused port 22: Connection refused"); if (host === "silent") die("ssh: connect to host silent port 22: Connection timed out");
const key = crypto.createHash("sha256").update(read("hostkey") || "first").digest("base64").padEnd(68, "A"), line = `${host} ssh-ed25519 ${key}`; let known = ""; try { known = fs.readFileSync(o.UserKnownHostsFile, "utf8").trim(); } catch { /* none */ }
if (known ? !known.includes(key) : o.StrictHostKeyChecking === "yes") { log({ refused: true }); die("Host key verification failed."); } if (!known) fs.appendFileSync(o.UserKnownHostsFile, `${line}\n`);
if (o.PreferredAuthentications === "none") die(`${target}: Permission denied (publickey,password).`);
if (/publickey/.test(o.PreferredAuthentications)) { const i = args.indexOf("-i"); let pub = ""; try { pub = fs.readFileSync(`${args[i + 1]}.pub`, "utf8").trim(); } catch { /* no key */ } if (i < 0 ? !read("ownkey") : !pub || !read(".ssh/authorized_keys").split("\n").includes(pub)) { log({ key: false }); die(`${target}: Permission denied (publickey,password).`); } log({ key: true }); }
else { const pw = spawnSync(process.env.SSH_ASKPASS || "false", [], { encoding: "utf8" }).stdout.replace(/\r?\n$/, ""); log({ password: true }); if (pw !== (process.env.FAKE_SSH_PASSWORD || "secret")) die(`${target}: Permission denied (password).`); }
const env = { ...process.env, HOME: home, SHELL: "/bin/sh" }; delete env.KURAL_SSH_PW; const p = spawn("sh", ["-c", command], { stdio: ["pipe", "inherit", "inherit"], cwd: home, env }); process.stdin.pipe(p.stdin); p.stdin.on("error", () => {}); p.on("close", (c) => process.exit(c ?? 255));
if (read("lose")) setTimeout(() => { p.kill("SIGKILL"); die("client_loop: send disconnect: Broken pipe"); }, 400);
