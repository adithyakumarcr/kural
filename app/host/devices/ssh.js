// Talking to another computer with this computer's own `ssh` (moved from 1.x lib/devices/ssh.js). Kural logs in with a key pair of
// its own (<data>/ssh/id_ed25519), one for all. A password is used ONCE, to put the public half there (installKey): ssh gets it from
// a small program (SSH_ASKPASS) that prints a variable only that one ssh has. It never stands in an argument, a file or the log.
//
// New in 2.0: the other computer's identity is looked at first (look) and stays in a file of its own (known/<id>). Every connection
// accepts that identity and no other, so a password can't reach a computer he has not seen the fingerprint of.
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto"), cp = require("child_process"), { spawn } = require("../claude/kids");
const WIN = process.platform === "win32", MAX = 200 * 1024;      // what a command may print before it is cut: Claude reads all of it

/** 'it''s' for the other computer's shell. */
const q = (s) => `'${String(s).replace(/'/g, "'\\''")}'`;
/** A path for it: quoted, but ~/ at the start still means the home folder. */
const qp = (p) => { p = String(p); return p === "~" ? '"$HOME"' : p.startsWith("~/") ? `"$HOME"/${q(p.slice(2))}` : q(p); };
/** A file name as the value of an ssh option: a space would end it, and % starts a word of ssh's own. */
const opt = (f) => `"${f.replace(/%/g, "%%")}"`;
const okHost = (h) => /^[\w.:%][\w.:%-]{0,252}$/.test(h), okUser = (u) => /^[\w.][\w.-]{0,63}$/.test(u);
/** "pi@raspberrypi.local:2222" in the field for the address: taken apart. "" for user when there is none. */
function address({ host, port, user } = {}) {
  let h = String(host || "").trim(), p = Number(port) || 22, u = String(user || "").trim(); const at = /^([^@\s]+)@(.+)$/.exec(h); if (at) { u ||= at[1]; h = at[2]; } const v6 = /^\[([^\]]+)\](?::(\d+))?$/.exec(h), hp = v6 || /^([^:]+):(\d+)$/.exec(h); if (hp) { h = hp[1]; if (hp[2]) p = +hp[2]; }
  return { host: h, port: p, user: u, bad: !okHost(h) ? "This address has letters that SSH can’t use." : u && !okUser(u) ? "This user name has letters that SSH can’t use." : !Number.isInteger(p) || p < 1 || p > 65535 ? "The port is a number from 1 to 65535." : "" };
}
/** Kural's own variables and those of the window say nothing to other programs. */
const own = () => { const e = { ...process.env }; for (const k of Object.keys(e)) if (/^(KURAL_|ELECTRON_|VSCODE_)/.test(k) || k === "LD_PRELOAD") delete e[k]; return e; };

/** ssh's errors: {state, t}. */
/** macOS asks him once whether an app may reach the network at home. After a no it looks as if nothing were there. */
const allow = (platform = process.platform) => (platform === "darwin" ? " If it is, allow Kural in System Settings, Privacy & Security, Local Network." : "");
function explain(r, platform) {
  const e = String(r.stderr || ""); if (r.missing) return { state: "off", t: "There is no ssh program on this computer." };
  if (/REMOTE HOST IDENTIFICATION HAS CHANGED|Host key verification failed|host key is known/i.test(e)) return { state: "changed", t: "It looks like another computer: its fingerprint is not the one you saw. Kural sent nothing." };
  if (/Permission denied|Too many authentication failures/i.test(e)) return r.pw ? { state: "setup", t: "The password or the user name is wrong." } : { state: "setup", t: "It doesn’t take the key. It needs its password once." };
  if (/Could not resolve hostname|Name or service not known/i.test(e)) return { state: "off", t: "There is no computer with this name. Check the address, for example 192.168.1.20 or raspberrypi.local." };
  if (/Connection refused/i.test(e)) return { state: "off", t: "It is there, but SSH is not on. On a Raspberry Pi: sudo raspi-config, Interface Options, SSH." };
  if (/No route to host|Network is unreachable/i.test(e)) return { state: "off", t: `It can’t be reached from here. Is it in the same network?${allow(platform)}` };
  if (r.timedOut || /timed out/i.test(e)) return { state: "off", t: "It doesn’t answer. Is it on, and in the same network?" };
  return { state: "off", t: e.split("\n").filter(Boolean).slice(-2).join(" ").slice(0, 300) || "The connection ended at once." };
}

/** After ssh ended by itself: "lost" = it was there, then the connection broke (what was sent may have run), "never" = it was not reached, "" = the command's own end (255 is also an exit code of programs). */
const LOST = /client_loop|Read from remote host|mux_client|server \S+ not responding|connection to \S+ closed/i, NEVER = /^ssh: |kex_exchange|banner exchange|ssh_dispatch_run|Connection (?:closed|reset) by|Host key|HOST IDENTIFICATION|Permission denied|Too many authentication|Could not resolve|not known|refused|No route|unreachable|Unable to negotiate|Bad (?:owner|configuration)|timed out/im;
function broke(r) { const e = String(r.stderr || ""); if (r.missing) return "never"; if (r.code !== 255 && r.code !== null) return ""; if (LOST.test(e)) return "lost"; if (r.code === null) return NEVER.test(e) ? "never" : "lost"; if (r.stdout) return ""; return NEVER.test(e) ? "never" : e.trim() ? "" : "lost"; }

class Ssh {
  constructor({ dir, bin, config } = {}) {
    this.dir = dir; this.bin = bin || (WIN ? "ssh.exe" : "ssh"); this.config = config || ""; this.key = path.join(dir, "id_ed25519"); this.known = path.join(dir, "known"); fs.mkdirSync(this.known, { recursive: true, mode: 0o700 }); if (!WIN) fs.chmodSync(dir, 0o700);
    const near = path.isAbsolute(this.bin) ? path.join(path.dirname(this.bin), WIN ? "ssh-keygen.exe" : "ssh-keygen") : ""; this.keygen = near && fs.existsSync(near) ? near : WIN ? "ssh-keygen.exe" : "ssh-keygen";
    this.askpass = path.join(dir, WIN ? "askpass.cmd" : "askpass.sh"); try { this.asker(); } catch { /* the disk is full: again when it is used */ }
    this.shared = ""; this.open = new Map();
  }
  asker() { fs.writeFileSync(this.askpass, WIN ? '@powershell -NoProfile -NonInteractive -Command "[Console]::Out.WriteLine($env:KURAL_SSH_PW)"\r\n' : "#!/bin/sh\nprintf '%s\\n' \"$KURAL_SSH_PW\"\n", { mode: 0o700 }); }
  file(id) { return path.join(this.known, String(id).replace(/[^\w-]/g, "")); }
  /** One connection for many commands, so each takes milliseconds. Its socket's name may have about 100 letters: a short folder. */
  share() { if (WIN) return ""; if (!this.shared || !fs.existsSync(this.shared)) this.shared = fs.mkdtempSync(path.join(fs.existsSync("/tmp") ? "/tmp" : os.tmpdir(), "k2ssh-")); return this.shared; }
  base(dev) { const a = [...(this.config ? ["-F", this.config] : []), "-p", String(dev.port || 22), "-o", "ConnectTimeout=8", "-o", "LogLevel=ERROR", "-o", "GlobalKnownHostsFile=/dev/null", "-o", "HashKnownHosts=no", "-o", "UpdateHostKeys=no"]; const x = address(dev); if (x.bad || !x.user) throw new Error(x.bad || "no user"); return a; }
  /** dev: {id, host, port, user, auth: "key" | "own"}. password: only installKey's one login. Else the key and nothing else, and ssh never asks. */
  args(dev, { tty = false, reuse = true, password = false } = {}) {
    const a = [...this.base(dev), "-o", "StrictHostKeyChecking=yes", "-o", `UserKnownHostsFile=${opt(this.file(dev.id))}`, "-o", "ServerAliveInterval=15",
      ...(password ? ["-o", "NumberOfPasswordPrompts=1", "-o", "PreferredAuthentications=password,keyboard-interactive", "-o", "PubkeyAuthentication=no", "-o", "ControlPath=none"]
        : [...(dev.auth === "own" ? [] : ["-i", this.key, "-o", "IdentitiesOnly=yes"]), "-o", "PreferredAuthentications=publickey", "-o", "BatchMode=yes"])];
    if (!password) a.push(...(reuse && !tty && this.share() ? ["-o", "ControlMaster=auto", "-o", `ControlPath=${opt(path.join(this.shared, "%C")).replace("%%C", "%C")}`, "-o", "ControlPersist=120"] : ["-o", "ControlPath=none"]));
    return [...a, tty ? "-t" : "-T", "--", `${dev.user}@${dev.host}`];      // "--": no address is ever read as an option
  }
  /** password: a string only for installKey. hold: its input stays open; when this ssh ends, the other side sees that and ends the command (limited).
   *  -> {code, stdout, stderr, timedOut, cut, pw, missing} */
  spawn(args, { password = null, input = null, hold = false, timeout = 120000, signal } = {}) {
    return new Promise((done) => {
      const pw = password !== null, env = own(); if (pw && !(fs.existsSync(this.askpass) && fs.statSync(this.askpass).size)) this.asker(); if (pw) Object.assign(env, { SSH_ASKPASS: this.askpass, SSH_ASKPASS_REQUIRE: "force", DISPLAY: env.DISPLAY || ":0", KURAL_SSH_PW: password });
      let out = "", err = "", cut = false, over = false, timedOut = false, missing = false, timer = null; const end = (code) => { if (over) return; over = true; clearTimeout(timer); signal?.removeEventListener("abort", halt); done({ code, stdout: out, stderr: err.trim(), timedOut, cut, pw, missing }); };
      if (signal?.aborted) return done({ code: null, stdout: "", stderr: "", pw, stopped: true }); let p; try { p = spawn(this.bin, args, { env }); } catch (e) { err = e.message; return end(-1); }
      // answered at once: a shared connection keeps the output open until the command there ends
      const halt = () => { try { p.kill(); } catch { /* gone */ } end(null); }; signal?.addEventListener("abort", halt, { once: true }); timer = setTimeout(() => { timedOut = true; halt(); }, timeout);
      p.stdout.setEncoding("utf8").on("data", (d) => { if (out.length < MAX) out += d; else cut = true; }); p.stderr.setEncoding("utf8").on("data", (d) => { if (err.length < 20000) err += d; });
      p.on("error", (e) => { missing = e.code === "ENOENT"; err += e.message; end(-1); }); p.on("close", end); p.stdin.on("error", () => {}); if (input !== null) p.stdin.end(input); else if (!hold) p.stdin.end();
    });
  }
  run(dev, command, o = {}) { if (o.reuse !== false && o.password == null) this.open.set(dev.id, dev); return this.spawn([...this.args(dev, { reuse: o.reuse !== false, password: o.password != null }), command], o); }

  /** Who answers at this address? Asks for no login and sends nothing. -> {print: "SHA256:…", kind, lines} or {state, t}. */
  async look(dev) {
    const d = fs.mkdtempSync(path.join(this.dir, "look-")), f = path.join(d, "k"); try {
      const r = await this.spawn([...this.base({ ...dev, user: dev.user || "kural" }), "-o", "StrictHostKeyChecking=accept-new", "-o", `UserKnownHostsFile=${opt(f)}`, "-o", "PreferredAuthentications=none", "-o", "PubkeyAuthentication=no", "-o", "BatchMode=yes", "-o", "ControlPath=none", "-T", "--", `${dev.user || "kural"}@${dev.host}`, "true"], { timeout: 12000 });
      let t = ""; try { t = fs.readFileSync(f, "utf8"); } catch { /* it never answered */ } return this.print(t) || explain(r);
    } finally { fs.rmSync(d, { recursive: true, force: true }); }
  }
  /** The fingerprint as `ssh-keygen -l` writes it. */
  print(text) { const l = String(text).split("\n").map((x) => x.trim().split(/\s+/)).find((x) => x.length >= 3 && /^[A-Za-z0-9+/=]{40,}$/.test(x[2])); return l ? { print: `SHA256:${crypto.createHash("sha256").update(Buffer.from(l[2], "base64")).digest("base64").replace(/=+$/, "")}`, kind: l[1].replace(/^ssh-|^ecdsa-sha2-/, "").toUpperCase(), lines: text } : null; }
  seen(id) { try { return this.print(fs.readFileSync(this.file(id), "utf8"))?.print || ""; } catch { return ""; } }
  pin(id, lines) { fs.writeFileSync(this.file(id), lines, { mode: 0o600 }); }
  forget(dev) { this.close(dev); fs.rmSync(this.file(dev.id), { force: true }); }

  /** Kural's key pair, made once. -> the public line. A lost .pub is made from the key: a new key would lock him out of every device. */
  async ensureKey() {
    const go = (a) => new Promise((done) => { const p = spawn(this.keygen, a, { env: own() }); let out = "", err = ""; p.stdout.on("data", (d) => (out += d)); p.stderr.on("data", (d) => (err += d)); p.on("error", (e) => done({ code: -1, err: e.code === "ENOENT" ? "there is no ssh-keygen on this computer" : e.message })); p.on("close", (code) => done({ code, out, err })); }), pub = `${this.key}.pub`;
    if (fs.existsSync(this.key) && !fs.existsSync(pub)) { const r = await go(["-y", "-f", this.key]); if (r.code === 0) fs.writeFileSync(pub, `${r.out.trim()}\n`); }
    if (!fs.existsSync(this.key) || !fs.existsSync(pub)) { for (const f of [this.key, pub]) fs.rmSync(f, { force: true }); const r = await go(["-q", "-t", "ed25519", "-N", "", "-C", `kural@${os.hostname().split(".")[0] || "computer"}`, "-f", this.key]); if (r.code !== 0) throw new Error(`Kural couldn’t make its SSH key: ${String(r.err).trim().slice(0, 200)}.`); if (!WIN) fs.chmodSync(this.key, 0o600); }
    const line = fs.readFileSync(pub, "utf8").trim(); if (!/^ssh-ed25519 [A-Za-z0-9+/=]+( \S+)?$/.test(line)) throw new Error("Kural’s SSH key is damaged. Remove the folder ssh in Kural’s data and try again."); return line;
  }
  /** Does it take the key? -> {ok, system} or {ok: false, state, t}. */
  async test(dev) { const r = await this.run(dev, "echo kural-ok; uname -sm 2>/dev/null", { timeout: 20000, reuse: false }); return r.code === 0 && /kural-ok/.test(r.stdout) ? { ok: true, system: r.stdout.replace("kural-ok", "").trim().split("\n")[0].slice(0, 80) } : { ok: false, ...explain(r) }; }
  /** The password, this once. The identity is pinned already: another computer never gets it. */
  async installKey(dev, password) {
    const line = q(await this.ensureKey()), f = "~/.ssh/authorized_keys", r = await this.run(dev, `umask 077; mkdir -p ~/.ssh && touch ${f} && chmod 700 ~/.ssh && chmod 600 ${f} && { grep -qxF ${line} ${f} || printf '%s\\n' ${line} >> ${f}; } && echo kural-key-ok`, { password, timeout: 25000 });
    if (r.code !== 0 || !/kural-key-ok/.test(r.stdout)) return { ok: false, ...explain(r) }; const t = await this.test(dev); return t.ok || t.state !== "setup" ? t : { ok: false, state: "setup", t: "The password was right, but this computer doesn’t take Kural’s key. Its SSH may not allow keys (PubkeyAuthentication in /etc/ssh/sshd_config)." };
  }
  async removeKey(dev) { let pub; try { pub = fs.readFileSync(`${this.key}.pub`, "utf8").trim(); } catch { return true; } const r = await this.run(dev, `f=~/.ssh/authorized_keys; [ -f "$f" ] || exit 0; umask 077; grep -vxF ${q(pub)} "$f" > "$f.kural"; rc=$?; [ $rc -le 1 ] && cat "$f.kural" > "$f"; rm -f "$f.kural"`, { timeout: 10000, reuse: false }); return r.code === 0; }
  close(dev) { if (!this.shared) return Promise.resolve(); this.open.delete(dev.id); return new Promise((ok) => { let a; try { a = this.args(dev); } catch { return ok(); } a.splice(a.length - 2, 0, "-O", "exit"); const p = cp.spawn(this.bin, a, { stdio: "ignore", env: own() }); /* (also while Kural closes) */ p.on("error", ok); p.on("close", ok); setTimeout(ok, 1500).unref(); }); }
  async stop() { await Promise.all([...this.open.values()].map((d) => this.close(d))); if (this.shared) fs.rmSync(this.shared, { recursive: true, force: true }); this.shared = ""; }

  read(dev, file, o) { return this.run(dev, `cat -- ${qp(file)}`, { timeout: 60000, ...o }); }
  write(dev, file, text, o) { return this.run(dev, `mkdir -p -- ${qp(path.posix.dirname(String(file)))} && cat > ${qp(file)}`, { input: text, timeout: 60000, ...o }); }
  list(dev, dir, o) { return this.run(dev, `ls -la -- ${qp(dir || ".")}`, { timeout: 30000, ...o }); }
  /** A command in his own shell there, with a time limit there too. It is ended with everything it started when this side goes away: its input
   *  is watched, because a program that prints nothing would never notice that nobody listens (a robot would go on). */
  limited(dev, command, secs, o) {
    const c = q(command), sh = '"${SHELL:-/bin/sh}"', plain = `if command -v timeout >/dev/null 2>&1; then exec timeout -k 5 ${secs} ${sh} -c ${c}; else exec ${sh} -c ${c}; fi`;
    // (what the shell in between says itself is no output of the command: a Mac's writes "[1]-  Done …" of every job)
    const watched = (own) => `${own ? "" : "set -m; "}exec 3<&0 4>&1 5>&2 >/dev/null 2>&1; ${own}sh -c ${q(plain)} </dev/null >&4 2>&5 3<&- 4>&- 5>&- & p=$!; { cat <&3; kill -TERM -$p; sleep 2; kill -KILL -$p; } 4>&- 5>&- & w=$!; exec 3<&- 4>&- 5>&-; wait $p; r=$?; kill $w; exit $r`;
    return this.run(dev, `if command -v setsid >/dev/null 2>&1; then sh -c ${q(watched("setsid "))}; elif [ "$(uname)" = Darwin ]; then sh -c ${q(watched(""))}; else ${plain}; fi`, { hold: true, timeout: (secs + 8) * 1000, ...o });
  }
}
module.exports = { Ssh, explain, broke, allow, address, okHost, okUser, q, qp, own };
