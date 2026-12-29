// Skills out of a Git repository, with his own Git and his own keys. Other people's text and scripts: nothing of it is checked out or run. The repository is fetched bare and
// shallow (no hooks, no templates, only https and SSH), and the files are read out of it as they are (cat-file), so no filter, link or attribute of it does anything on this computer.
const fs = require("fs"), os = require("os"), path = require("path"), crypto = require("crypto");
const F = require("./files"), { spawn, end } = require("../claude/kids"), clone = require("../projects/clone"), git = require("../projects/git"), { isSecret } = require("../core/secrets"), files = require("../core/files"), { REPO } = require("./shelf");
const FILE = 2 << 20, WHOLE = 20 << 20, MANY = 500, SKILLS = 300, ENTRIES = 60000, REF = /^[A-Za-z0-9_][\w./+-]{0,199}$/, SHA = /^[0-9a-f]{40,64}$/;
const bad = (why, t) => { throw Object.assign(new Error(t), { why }); };

// ---------- the address
const seg = (l) => l.every((x) => x && x !== "." && x !== ".." && !/[\x00-\x1f\\/:]/.test(x));
/** What he typed -> {url, ref, dir, name, t: to read} or {why}. owner/repo, a page of a repository or of a folder in it, an address for git, one of skills.sh. */
function address(text) {
  let s = String(text || "").trim(); const no = { why: "Write owner/repo for GitHub, an https address, or an SSH one like git@host:path." }, hub = (o, r, more = {}) => { r = r.replace(/\.git$/i, ""); return REPO.test(`${o}/${r}`) ? { url: `https://github.com/${o}/${r}.git`, ref: "", dir: "", name: "", t: `${o}/${r}`, ...more } : no; };
  if (!s || s.startsWith("-") || /[\s\x00-\x1f]/.test(s)) return no;
  if (/^(www\.)?(github\.com|gitlab\.com|skills\.sh)\//i.test(s)) s = `https://${s}`;
  if (!s.includes(":")) { const l = s.replace(/\/+$/, "").split("/"); return l.length > 1 && seg(l) ? hub(l[0], l[1], { dir: l.slice(2).join("/") }) : no; }
  if (/^https:\/\//i.test(s)) {
    let u, l; try { u = new URL(s); l = u.pathname.split("/").filter(Boolean).map(decodeURIComponent); } catch { return no; } if (u.username || u.password) return { why: "Leave the name and the password out of the address. For a private repository use its SSH address (git@...)." }; if (!l.length || !seg(l)) return no;
    const host = u.hostname.replace(/^www\./, ""), folder = (x) => (/^SKILL\.md$/i.test(x.at(-1) || "") ? x.slice(0, -1) : x).join("/");
    if (host === "skills.sh") return l.length === 3 ? hub(l[0], l[1], { name: l[2] }) : l.length === 2 ? hub(...l) : no;
    if (host === "github.com") return l.length < 2 ? no : !l[2] ? hub(l[0], l[1]) : /^(tree|blob)$/.test(l[2]) && REF.test(l[3] || "") ? hub(l[0], l[1], { ref: l[3], dir: folder(l.slice(4)) }) : no;
    const k = l.findIndex((x, i) => x === "-" && /^(tree|blob)$/.test(l[i + 1])), at = k > 0 ? l.slice(0, k) : l, url = `https://${u.host}/${at.map(encodeURIComponent).join("/")}`; if (k > 0 && !REF.test(l[k + 2] || "")) return no;
    return clone.refused(url) ? no : { url, ref: k > 0 ? l[k + 2] : "", dir: k > 0 ? folder(l.slice(k + 3)) : "", name: "", t: `${u.host}/${at.join("/")}` };
  }
  if (clone.refused(s) || /^ssh:\/\/[^/@]*:[^/@]*@/.test(s) || !/^(ssh:\/\/|[^/]+@)/.test(s)) return no; return { url: s, ref: "", dir: "", name: "", t: s.replace(/^ssh:\/\//, "").replace(/^[^@/]*@/, "").replace(/\.git$/, "") };
}

// ---------- git
/** -> its output as a Buffer. o: {cwd, env, input, ms, most, tell(line of progress) -> a reason to end it} */
const run = (bin, args, { cwd = os.tmpdir(), env, input = "", ms = 60000, most = 64 << 20, tell } = {}) => new Promise((done, fail) => {
  const p = spawn(bin, args, { cwd, env, stdio: ["pipe", "pipe", "pipe"] }), out = []; let err = "", size = 0, why = ""; const stop = (t) => { why ||= t; end(p); }, t = setTimeout(() => stop("It took too long to answer."), ms);
  p.stdin.on("error", () => {}); p.stdin.end(input); p.stdout.on("data", (d) => ((size += d.length) > most ? stop("This repository is too large.") : out.push(d))); p.stderr.setEncoding("utf8").on("data", (d) => { err = (err + d).slice(-8000); const n = tell?.(d); if (n) stop(n); });
  const over = (code, more) => { clearTimeout(t); if (code === 0 && !why) return done(Buffer.concat(out)); fail(Object.assign(new Error(why || err || more || `git ended with ${code}`), { ended: !!why })); }; p.on("error", (e) => over(1, e.message)); p.on("close", (c) => over(c ?? 1));
});
/** The repository as it is now, below `dir`: {dir, commit}. trees: only its lists, to see whether something is newer. */
async function fetch({ url, ref }, dir, { protocols, trees, ms = 180000 } = {}) {
  const bin = await git.gitPath(); if (!bin) bad("git", git.noGit(process.platform, ", then try again")); const env = await clone.quiet(bin, protocols); fs.rmSync(dir, { recursive: true, force: true }); fs.mkdirSync(path.dirname(dir), { recursive: true, mode: 0o700 });
  const big = (d) => { const m = [...d.matchAll(/([\d.]+) (MiB|GiB)/g)].pop(); return m && (m[2] === "GiB" || +m[1] > 300) ? "This repository is too large." : ""; };
  try {
    await run(bin, ["-c", `core.hooksPath=${path.join(dir, "no-hooks")}`, "clone", "--bare", "--depth", "1", "--no-tags", "--template=", `--filter=blob:${trees ? "none" : `limit=${FILE + 1}`}`, "--progress", ...(ref ? [`--branch=${ref}`] : []), "--", url, dir], { env, ms, tell: big });
    // What is missing stays missing: without this git would fetch it later by itself. His address, which the state has anyway, goes too
    const sha256 = /objectformat\s*=\s*sha256/i.test(fs.readFileSync(path.join(dir, "config"), "utf8")); fs.writeFileSync(path.join(dir, "config"), `[core]\n\trepositoryformatversion = ${sha256 ? 1 : 0}\n\tbare = true\n${sha256 ? "[extensions]\n\tobjectformat = sha256\n" : ""}`);
    return { dir, bin, env, commit: String(await run(bin, ["rev-parse", "HEAD"], { cwd: dir, env })).trim() };
  } catch (e) {
    fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 100 }); const t = clone.plain(e.message);
    bad("fetch", (e.ended ? e.message : ref && /Remote branch .* not found/i.test(t) ? `This repository has no branch “${ref}”.` : clone.why(t, url)).replaceAll("'", "’").replace("couldn’t clone it", "couldn’t fetch it").replace("then clone again", "then try again"));
  }
}
/** The commit that stands there now, without fetching anything. */
async function newest({ url, ref }, { protocols } = {}) { const bin = await git.gitPath(); if (!bin) return ""; const t = String(await run(bin, ["ls-remote", "--", url, ref ? `refs/heads/${ref}` : "HEAD"], { env: await clone.quiet(bin, protocols), ms: 30000, most: 1 << 20 })), sha = t.split(/\s/)[0]; return SHA.test(sha) ? sha : ""; }
/** What the folder is, as a name for exactly this content. "": it isn't there. */
const treeOf = (r, dir) => run(r.bin, ["rev-parse", "--verify", "--quiet", dir ? `HEAD:${dir}` : "HEAD^{tree}"], { cwd: r.dir, env: r.env }).then((b) => String(b).trim().split("\n").pop(), () => "");
/** Several files at once. -> Map sha -> its size (or null: too large to be fetched), or with `whole` its content */
async function blobs(r, shas, whole) {
  const l = [...new Set(shas)], out = new Map(); if (!l.length) return out; const b = await run(r.bin, ["cat-file", whole ? "--batch" : "--batch-check"], { cwd: r.dir, env: r.env, input: l.join("\n") + "\n", most: WHOLE * 2 });
  for (let at = 0; at < b.length;) { const n = b.indexOf(10, at), [sha, kind, size] = b.toString("latin1", at, n).split(" "); at = n + 1; if (kind !== "blob") { out.set(sha, null); continue; } if (!whole) out.set(sha, +size); else { out.set(sha, b.subarray(at, at + +size)); at += +size + 1; } } return out;
}

// ---------- the skills in it
const NAMEOK = /^[^\x00-\x1f<>:"\\|?*]{1,120}$/, NO = /^(con|prn|aux|nul|com\d|lpt\d)(\.|$)/i, SCRIPT = /\.(sh|bash|zsh|fish|py|js|mjs|cjs|ts|tsx|rb|pl|php|lua|r|jl|ps1|psm1|bat|cmd|vbs|exe|dll|so|dylib|jar|wasm|app|command|applescript|go|rs)$/i;
const fine = (rel) => rel.length < 200 && rel.split("/").every((x) => NAMEOK.test(x) && !NO.test(x) && !/[. ]$/.test(x) && x !== ".." && x.toLowerCase() !== ".git");
/** Its head written anew, from what a skill needs. Everything else is left out: hooks would start commands by themselves, allowed-tools would let it use a tool without Kural asking. */
const KEEP = ["name", "description", "argument-hint", "user-invocable", "disable-model-invocation", "license", "compatibility"];
function tame(text, name) { const { head, body } = F.parse(text), first = body.split("\n").map((l) => l.replace(/^#+\s*/, "").trim()).find(Boolean) || name, h = { ...head, name, description: head.description || first }; return { text: `---\n${KEEP.filter((k) => h[k]).map((k) => `${k}: ${/^(true|false)$/.test(h[k]) || k === "name" ? h[k] : JSON.stringify(String(h[k]).slice(0, 4000))}`).join("\n")}\n---\n\n${body.replace(/^\n+/, "")}`, drops: ["hooks", "allowed-tools"].filter((k) => k in head || new RegExp(`(^|[\\s{,"'])${k}["']?\\s*:`, "m").test(text.slice(0, text.length - body.length))) }; }
const sha = (b) => crypto.createHash("sha1").update(`blob ${b.length}\0`).update(b).digest("hex");

/** Every skill in it, or those in the folder `dir`, or the one called `name`. -> [{dir, name, say, files: [{n, size, sha, x: may be run, script}], out: left out, drops, cmds, why: it can't be added}] */
async function skills(r, { dir = "", name = "", label = "" } = {}) {
  const list = (await run(r.bin, ["ls-tree", "-r", "-z", "HEAD"], { cwd: r.dir, env: r.env })).toString("utf8").split("\0").filter(Boolean); if (list.length > ENTRIES) bad("large", "This repository is too large.");
  const all = list.map((l) => { const [, mode, , id, p] = /^(\d+) (\w+) ([0-9a-f]+)\t([\s\S]*)$/.exec(l) || []; return { mode, id, p }; }).filter((x) => x.p), by = new Map(all.map((x) => [x.p, x])), under = (p, d) => !d || p === d || p.startsWith(`${d}/`);
  let tops = all.filter((x) => /(^|\/)SKILL\.md$/.test(x.p) && /^100/.test(x.mode) && under(x.p, dir)).map((x) => ({ dir: x.p.slice(0, -9).replace(/\/$/, ""), id: x.id })); if (!tops.length) bad("none", dir ? "There is no skill in this folder of the repository (any more)." : "There is no skill in this repository: Kural looks for files called SKILL.md.");
  if (tops.some((x) => x.dir === dir) && dir) tops = tops.filter((x) => x.dir === dir); const more = tops.length > SKILLS && !name; if (more) tops.length = SKILLS;
  const heads = await blobs(r, tops.map((x) => x.id)), texts = await blobs(r, tops.filter((x) => heads.get(x.id) != null && heads.get(x.id) <= 1 << 20).map((x) => x.id), true);
  let l = tops.map((x) => { const text = texts.get(x.id)?.toString("utf8") || "", { head } = F.parse(text), n = F.slug(x.dir ? x.dir.split("/").pop() : head.name || label); return { dir: x.dir, name: n, head: head.name || "", text }; });
  if (name) { const w = name.toLowerCase(), hit = l.filter((x) => x.dir.split("/").pop().toLowerCase() === w || x.head.toLowerCase() === w || x.name === F.slug(w)); if (!hit.length) bad("none", `There is no skill called “${name}” in this repository any more.`); l = [hit.sort((a, b) => a.dir.split("/").length - b.dir.split("/").length)[0]]; }
  const mine = l.map((x) => all.filter((y) => under(y.p, x.dir) && !tops.some((z) => z.dir !== x.dir && z.dir.length > x.dir.length && under(z.dir, x.dir) && under(y.p, z.dir)))), few = (m) => m.length <= MANY, links = await blobs(r, mine.filter(few).flat().filter((y) => y.mode === "120000").map((y) => y.id), true);
  const out = l.map((x, i) => {
    const s = { dir: x.dir, name: x.name, say: "", files: [], out: [], drops: [], cmds: [], why: "" }, no = (t) => { s.why ||= t; }; if (!s.name) no("Its name can’t be used on this computer."); if (!x.text) no("Its text can’t be read."); if (!few(mine[i])) { no(`It holds more than ${MANY} files.`); return s; }
    const seen = new Set(); for (const y of mine[i]) {
      const n = x.dir ? y.p.slice(x.dir.length + 1) : y.p; let f = y; if (PLUGIN.test(n)) { s.out.push(n); continue; } if (files.junk(n) || /(^|\/)\.git(ignore|attributes|modules|keep)?($|\/)/.test(n)) continue; if (y.mode === "160000") { s.out.push(n); continue; } if (isSecret(n)) { s.out.push(n); continue; } if (!fine(n)) { no("It holds a file whose name can’t be used on every computer."); continue; }
      if (y.mode === "120000") { const to = String(links.get(y.id) || ""), at = path.posix.normalize(path.posix.join(path.posix.dirname(y.p), to)); f = !to.startsWith("/") && !to.includes("\\") && under(at, x.dir) && by.get(at); if (!f || !/^100/.test(f.mode) || isSecret(at)) { no("It holds a link that leads out of its folder."); continue; } }
      if (seen.has(n.toLowerCase())) { no("It holds two files with the same name."); continue; } seen.add(n.toLowerCase()); s.files.push({ n, sha: f.id, x: f.mode === "100755", script: SCRIPT.test(n) || f.mode === "100755" });
    }
    const t = tame(x.text, s.name || "skill"); s.text = t.text; s.drops = t.drops; return s;
  });
  const size = await blobs(r, out.flatMap((s) => s.files.map((f) => f.sha))); for (const s of out) { for (const f of s.files) { f.size = size.get(f.sha) ?? -1; if (f.size < 0 || f.size > FILE) s.why ||= `It holds a file that is too large: ${f.n}.`; } if (s.files.reduce((n, f) => n + Math.max(0, f.size), 0) > WHOLE) s.why ||= "It is too large."; const { head, body } = F.parse(s.text); s.say = String(head.description || "").slice(0, 1000); s.cmds = F.starts(body); }
  return { list: out.sort((a, b) => a.name.localeCompare(b.name)), more };
}
/** What makes a program of a skill: with these Claude Code takes its folder for a plugin and starts its hooks and servers by itself. */
const PLUGIN = /^(\.[a-z]+-plugin(\/|$)|\.claude(\/|$)|\.(mcp|lsp)\.json$|hooks\/hooks\.json$)/i;
/** Writes one below `to`, a folder that isn't there yet. -> {file: the name of what was written}, to see later what he changed. */
async function put(r, s, to) {
  const data = await blobs(r, s.files.map((f) => f.sha), true), is = {}; fs.mkdirSync(to); for (const f of s.files) { const b = f.n === "SKILL.md" ? Buffer.from(s.text) : data.get(f.sha); if (!b) bad("fetch", "A file of it is missing."); const at = path.join(to, ...f.n.split("/")); fs.mkdirSync(path.dirname(at), { recursive: true }); fs.writeFileSync(at, b, { flag: "wx", mode: f.x ? 0o755 : 0o644 }); is[f.n] = sha(b); } return is;
}
module.exports = { address, fetch, newest, treeOf, skills, put, tame, sha };
