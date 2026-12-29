// What a plugin holds, for its card (ui: views/PluginCard.vue): its skills, agents and commands with their own one-line
// descriptions, and all that it runs (runs.js). Read from the installed folder, or, for one that isn't installed, from its GitHub repository: one request to
// GitHub's API (the file list at the commit the marketplace pins) and the files themselves from raw.githubusercontent.com,
// which doesn't count toward the API's limit (60 an hour without a login). No vscode here.
// Everything read is the plugin author's text: the page shows it as text (never HTML), and links only as http(s).
// Layout (Claude Code's, which Codex and Antigravity plugins mostly follow): skills/<name>/SKILL.md, agents/*.md,
// commands/**/*.md, hooks/hooks.json, .mcp.json, or other places named in .claude-plugin/plugin.json.
const fs = require("fs");
const path = require("path");
const { fetchLimited, readCapped } = require("../update/update-net");
const { runs } = require("./runs");

const MAX_FILES = 4000;            // a folder or repository with more is read only that far
const MAX_READS = 80;              // SKILL.md, agents and commands read for their descriptions
const FILE_BYTES = 128 * 1024;
const TREE_BYTES = 8 * 1024 * 1024;
const MS = 15000;
const HEADERS = { "User-Agent": "Kural", Accept: "application/vnd.github+json" };

const str = (v, max = 300) => typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "";
const parse = (t) => { try { return JSON.parse(t); } catch { return null; } };

// ---------- where a plugin's GitHub copy is ----------
const SEG = /^[\w.-]+$/;
const okPath = (p) => !p || p.split("/").every((s) => SEG.test(s) && s !== "." && s !== "..");
// A marketplace's source → { owner, repo, ref, dir } (GitHub only), or null.
//   { source: "url", url: "https://github.com/o/r.git", sha }, { source: "git-subdir", url, path, sha },
//   { source: "github", repo: "o/r", ref? , sha? }
function githubOrigin(s) {
  if (!s || typeof s !== "object") return null;
  let owner, repo;
  if (typeof s.repo === "string" && /^[\w.-]+\/[\w.-]+$/.test(s.repo)) [owner, repo] = s.repo.split("/");
  else if (typeof s.url === "string") {
    const m = /^(?:https:\/\/github\.com\/|git@github\.com:)([\w.-]+)\/([\w.-]+?)(?:\.git)?\/?$/i.exec(s.url.trim());
    if (!m) return null;
    [, owner, repo] = m;
  } else return null;
  const ref = [s.sha, s.ref, s.commit].find((r) => typeof r === "string" && /^[\w./-]{1,100}$/.test(r) && !r.includes("..")) || "HEAD";
  const dir = typeof s.path === "string" ? s.path.replace(/^\.?\/+|\/+$/g, "") : "";
  if (!okPath(dir) || [owner, repo].some((x) => !SEG.test(x) || x === "." || x === "..")) return null;
  return { owner, repo, ref, dir };
}
const originKey = (o) => `${o.owner}/${o.repo}@${o.ref}:${o.dir}`;
const webBase = (o) => `https://github.com/${o.owner}/${o.repo}/blob/${o.ref}/${o.dir ? o.dir + "/" : ""}`;
const treeUrl = (o) => `https://github.com/${o.owner}/${o.repo}${o.ref === "HEAD" && !o.dir ? "" : `/tree/${o.ref}${o.dir ? "/" + o.dir : ""}`}`;

// ---------- readers: { files: [relative paths], read(rel, max) → text | null, web(rel) → address | "" } ----------
function folderReader(root) {
  const files = [], links = [];
  const walk = (dir, rel, depth) => {
    if (files.length >= MAX_FILES || depth > 8) return;
    let entries;
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (files.length >= MAX_FILES) return;
      if (e.name === ".git" || e.name === "node_modules") continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(path.join(dir, e.name), r, depth + 1);      // (links aren't followed: isDirectory of a Dirent is the link itself)
      else if (e.isFile()) files.push(r); else links.push(r);
    }
  };
  walk(root, "", 0);
  return {
    files, links,
    async read(rel, max = FILE_BYTES) {
      try {
        const f = path.join(root, rel), st = fs.lstatSync(f);
        if (!st.isFile() || st.size > max) return null;
        return fs.readFileSync(f, "utf8");
      } catch { return null; }
    },
    web: () => "",
  };
}

class GitHubError extends Error {}
async function githubReader(o, { fetchImpl } = {}) {
  const get = async (url, max, headers) => {
    const res = fetchImpl ? await fetchImpl(url, { headers }) : await fetchLimited(url, { ms: MS, headers });
    return { status: res.status, ok: res.ok, headers: res.headers, text: res.ok ? (await readCapped(res, max)).toString("utf8") : "" };
  };
  // (ref:dir names the plugin's own folder, so a marketplace that holds hundreds of plugins isn't listed whole.)
  const at = encodeURIComponent(o.dir ? `${o.ref}:${o.dir}` : o.ref).replace(/%2F/g, "/").replace(/%3A/g, ":");
  let r;
  try { r = await get(`https://api.github.com/repos/${o.owner}/${o.repo}/git/trees/${at}?recursive=1`, TREE_BYTES, HEADERS); }
  catch (e) { throw new GitHubError(e && e.name === "TimeoutError" ? "GitHub took too long to answer." : "GitHub couldn’t be reached."); }
  if (r.status === 403 || r.status === 429) {
    const reset = Number(r.headers && r.headers.get && r.headers.get("x-ratelimit-reset")) || 0;
    const mins = reset ? Math.max(1, Math.ceil((reset * 1000 - Date.now()) / 60000)) : 0;
    throw new GitHubError(`GitHub is limiting how often Kural may ask${mins ? `: try again in ${mins} minute${mins === 1 ? "" : "s"}` : "; try again later"}.`);
  }
  if (r.status === 404 || r.status === 422) throw new GitHubError("GitHub doesn’t have this plugin’s files (a private or removed repository?).");
  if (!r.ok) throw new GitHubError(`GitHub answered ${r.status}.`);
  const d = parse(r.text);
  if (!d || !Array.isArray(d.tree)) throw new GitHubError("GitHub’s answer couldn’t be read.");
  const files = d.tree.filter((t) => t && t.type === "blob" && typeof t.path === "string" && okPath(t.path)).slice(0, MAX_FILES).map((t) => t.path), links = d.tree.filter((t) => t && (t.mode === "120000" || t.type === "commit")).map((t) => String(t.path));
  const raw = (rel) => `https://raw.githubusercontent.com/${o.owner}/${o.repo}/${o.ref}/${o.dir ? o.dir + "/" : ""}${rel.split("/").map(encodeURIComponent).join("/")}`;
  return {
    files, links, truncated: !!d.truncated,
    async read(rel, max = FILE_BYTES) {
      try { const x = await get(raw(rel), max, { "User-Agent": "Kural" }); return x.ok ? x.text : null; } catch { return null; }
    },
    web: (rel) => webBase(o) + rel,
  };
}

// ---------- reading the parts ----------
// The YAML front matter of a Markdown file: plain `key: value` lines, quoted values and | / > blocks (descriptions are
// often several lines). Enough for name and description; anything else is skipped.
function frontMatter(text) {
  const m = /^﻿?---\r?\n([\s\S]*?)\r?\n---\s*(?:\r?\n|$)/.exec(String(text || ""));
  if (!m) return {};
  const out = {}, lines = m[1].split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const kv = /^([A-Za-z][\w-]*):\s*(.*)$/.exec(lines[i]);
    if (!kv) continue;
    let v = kv[2].trim();
    if (/^[|>][+-]?$/.test(v)) {
      const block = [];
      while (i + 1 < lines.length && (/^\s+\S/.test(lines[i + 1]) || lines[i + 1].trim() === "")) block.push(lines[++i].trim());
      v = block.join(" ");
    } else if (/^(["']).*\1$/.test(v)) v = v.slice(1, -1).replace(/\\"/g, '"').replace(/''/g, "'");
    else if (!v) continue;
    out[kv[1]] = v;
  }
  return out;
}

// "./custom/agents" or ["./a.md", "./b/"] from the manifest → relative folders/files inside the plugin.
function places(v, fallback) {
  const list = (Array.isArray(v) ? v : typeof v === "string" ? [v] : []).filter((x) => typeof x === "string")
    .map((x) => x.replace(/^\.?\/+/, "").replace(/\/+$/, "")).filter((x) => x && okPath(x));
  return list.length ? list : [fallback];
}
const under = (files, place, ok) => files.filter((f) => (f === place || f.startsWith(place + "/")) && ok(f));

// Runs fn over items, `n` at a time.
async function pool(items, n, fn) {
  const out = new Array(items.length);
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (next < items.length) { const i = next++; out[i] = await fn(items[i], i); }
  }));
  return out;
}

// What the plugin holds: { groups: [{ kind, runs?: it runs or talks to something, items: [{ name, about, detail? }] }], manifest: { name, description, author, license, homepage, version }, truncated }
// also: what its marketplace says about it. That counts like a manifest of its own
async function describe(reader, also = {}) {
  const files = reader.files, has = new Set(files);
  const manifests = [".claude-plugin/plugin.json", ".codex-plugin/plugin.json", ".antigravity-plugin/plugin.json", "plugin.json"].filter((f) => has.has(f));
  const mans = await Promise.all(manifests.map(async (f) => { const m = parse((await reader.read(f)) || ""); return m && typeof m === "object" ? m : null; })), man = { ...also, ...mans.find(Boolean) };
  const md = (f) => /\.md$/i.test(f);
  // Skills: a folder with SKILL.md. Agents: *.md. Commands: *.md, nested folders become name:sub.
  const skillFiles = places(man.skills, "skills").flatMap((p) => under(files, p, (f) => /(^|\/)SKILL\.md$/i.test(f)));
  const agentFiles = places(man.agents, "agents").flatMap((p) => under(files, p, (f) => md(f) && !/(^|\/)README\.md$/i.test(f)));
  const commandFiles = places(man.commands, "commands").flatMap((p) => under(files, p, (f) => md(f) && !/(^|\/)README\.md$/i.test(f)));
  const want = [...new Set([...skillFiles, ...agentFiles, ...commandFiles])].slice(0, MAX_READS);
  const texts = new Map((await pool(want, 8, async (f) => [f, await reader.read(f, FILE_BYTES)])));
  const row = (f, name) => {
    const fm = frontMatter(texts.get(f));
    return { name: str(fm.name, 100) || name, about: str(fm.description, 400), web: reader.web(f) };
  };
  const base = (f) => f.split("/").pop().replace(/\.md$/i, "");
  const sortRows = (a, b) => a.name.localeCompare(b.name);
  const skills = skillFiles.map((f) => row(f, f.split("/").slice(-2, -1)[0] || base(f))).sort(sortRows);
  const agents = agentFiles.map((f) => row(f, base(f))).sort(sortRows);
  const commands = commandFiles.map((f) => {
    const place = places(man.commands, "commands").find((p) => f.startsWith(p + "/")) || "";
    const name = (place ? f.slice(place.length + 1) : base(f)).replace(/\.md$/i, "").split("/").join(":");
    const r = row(f, name);
    return { ...r, name: "/" + name };       // (a command's file name is how you call it, whatever its front matter says)
  }).sort(sortRows);

  const groups = [
    { kind: "Skills", items: skills }, { kind: "Commands", items: commands }, { kind: "Agents", items: agents },
  ].filter((g) => g.items.length).concat(await runs(reader, [...mans.filter(Boolean), also], texts, manifests.filter((f, i) => !mans[i])));
  return {
    groups,
    manifest: { name: str(man.name, 128), description: str(man.description, 2000), version: str(man.version, 64), license: str(man.license, 60),
      author: typeof man.author === "string" ? str(man.author, 120) : man.author && typeof man.author === "object" ? str(man.author.name, 120) : "" },
    truncated: !!reader.truncated || files.length >= MAX_FILES || want.length >= MAX_READS,
  };
}

// For a plugin that isn't installed: its GitHub repository, read once per commit (the cache is the caller's Map).
async function fromGitHub(o, { cache, fetchImpl, also } = {}) {
  const key = originKey(o) + (also ? JSON.stringify(also) : "");
  if (cache && cache.has(key)) return cache.get(key);
  const job = (async () => {
    try { return { ...(await describe(await githubReader(o, { fetchImpl }), also)), from: "github", web: treeUrl(o) }; }
    catch (e) { return { error: e instanceof GitHubError ? e.message : "Kural couldn’t read this plugin’s files on GitHub.", from: "github", web: treeUrl(o) }; }
  })();
  if (cache) {
    cache.set(key, job);
    // (A failure isn't kept: GitHub's limit resets, a connection comes back.)
    job.then((r) => { if (r.error) cache.delete(key); });
    if (cache.size > 60) cache.delete(cache.keys().next().value);
  }
  return job;
}
async function fromFolder(dir, also) { const r = folderReader(dir); return r.files.length || r.links.length ? { ...(await describe(r, also)), from: "folder" } : { groups: [], error: "Its folder is empty or can’t be read." }; }

module.exports = { githubOrigin, originKey, treeUrl, frontMatter, describe, folderReader, githubReader, fromGitHub, fromFolder };
