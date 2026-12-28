// Connectors to choose from: a short list that works without a network, and the public registry of MCP servers. Everybody can list a server there, so
// nothing of it is believed: only an https address, or a package name that npx or uvx fetch from npm or PyPI, and only settings that change nothing else.
// One: {id, name, say, kind: http|sse|npm|pypi, url?, pack?, args?, asks?: [{key, t, secret?, env? | header? (+ pre?) | arg?, folder?, link?}], sign?: he signs in afterwards, from?: "registry"}
const REGISTRY = "https://registry.modelcontextprotocol.io/v0/servers", BIG = 1 << 20;
const web = (id, name, say, url, more = {}) => ({ id, name, say, kind: "http", url, sign: true, ...more });
const KNOWN = [
  { ...web("atlassian", "Atlassian", "Jira and Confluence", "https://mcp.atlassian.com/v1/sse"), kind: "sse" },
  { ...web("github", "GitHub", "Repositories, issues and pull requests", "https://api.githubcopilot.com/mcp/"), sign: false, asks: [{ key: "token", t: "Token", secret: true, header: "Authorization", pre: "Bearer ", link: "https://github.com/settings/tokens" }] },
  web("notion", "Notion", "Your pages and databases", "https://mcp.notion.com/mcp"),
  web("linear", "Linear", "Issues and projects", "https://mcp.linear.app/mcp"),
  web("sentry", "Sentry", "Errors of your apps", "https://mcp.sentry.dev/mcp"),
  { ...web("asana", "Asana", "Tasks and projects", "https://mcp.asana.com/sse"), kind: "sse" },
  web("supabase", "Supabase", "Projects and databases", "https://mcp.supabase.com/mcp"),
  web("vercel", "Vercel", "Projects and deployments", "https://mcp.vercel.com"),
  web("stripe", "Stripe", "Payments and customers", "https://mcp.stripe.com"),
  web("huggingface", "Hugging Face", "Models, datasets and papers", "https://huggingface.co/mcp"),
  { ...web("context7", "Context7", "Current documentation of libraries", "https://mcp.context7.com/mcp"), sign: false },
  { ...web("cloudflare-docs", "Cloudflare docs", "Cloudflare’s documentation", "https://docs.mcp.cloudflare.com/mcp"), sign: false },
  { id: "playwright", name: "Playwright", say: "A web browser of its own, for tests of pages", kind: "npm", pack: "@playwright/mcp", args: ["@playwright/mcp@latest"] },
  { id: "filesystem", name: "Files in a folder", say: "Reads and changes files in one more folder", kind: "npm", pack: "@modelcontextprotocol/server-filesystem", asks: [{ key: "folder", t: "Folder", arg: true, folder: true }] },
];

const NPM = /^(@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/i /* never "user/repo": npx would fetch that from GitHub */, PYPI = /^[A-Za-z0-9][A-Za-z0-9._-]*$/, VERSION = /^\d[\w.+-]{0,40}$/;
const ENV = /^[A-Za-z_][A-Za-z0-9_]{0,99}$/, HEADER = /^[A-Za-z0-9][A-Za-z0-9-]{0,63}$/, EVIL = /^(LD_|DYLD_|PYTHON|NPM_CONFIG_|UV_|BASH_|GIT_|NODE_OPTIONS$|NODE_PATH$|NODE_EXTRA|PATH$|PATHEXT$|HOME$|USERPROFILE$|SHELL$|COMSPEC$|IFS$|ENV$|CLAUDE|ANTHROPIC|KURAL)/i;
const envOk = (n) => typeof n === "string" && ENV.test(n) && !EVIL.test(n), headerOk = (n) => typeof n === "string" && HEADER.test(n) && !/^(host|content-length|connection|transfer-encoding|cookie)$/i.test(n);
/** https, or http to this computer: a key must not travel in the clear. "" when it is no such address. */
function address(u) { let x; try { x = new URL(String(u).trim()); } catch { return ""; } if (x.username || x.password) return ""; return x.protocol === "https:" || (x.protocol === "http:" && /^(localhost|127\.0\.0\.1|\[::1\])$/.test(x.hostname)) ? x.href : ""; }
/** An address may hold a key ("?api_key=..."). Then it is one. */
const keyed = (u) => { try { return [...new URL(u).searchParams].some(([k, v]) => v.length > 7 && /key|token|secret|auth|pass|sig/i.test(k)); } catch { return false; } };

/** A command he typed, in words. Without a shell: "a b" and 'a b' are one word, and nothing else means anything. */
function words(line) {
  const out = []; let w = "", on = false, q = ""; const win = process.platform === "win32";
  for (let i = 0; i < line.length; i++) { const c = line[i]; if (q) { if (c === q) q = ""; else if (c === "\\" && q === '"' && /["\\]/.test(line[i + 1] || "")) w += line[++i]; else w += c; } else if (c === '"' || c === "'") { q = c; on = true; } else if (/\s/.test(c)) { if (on) out.push(w); w = ""; on = false; } else if (c === "\\" && !win && i + 1 < line.length) { w += line[++i]; on = true; } else { w += c; on = true; } }
  if (on) out.push(w); return q ? null : out;
}
const show = (l) => l.map((w) => (/^[\w@%+=:,./\\~<>-]+$/.test(w) ? w : JSON.stringify(w))).join(" ");
const NAME = /^[A-Za-z0-9_][A-Za-z0-9_-]{0,63}$/;
const nameOf = (x) => String(x || "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "connector";
/** The command of one that runs here. */
const command = (x, v = {}) => [...(x.kind === "pypi" ? ["uvx", x.version ? `${x.pack}@${x.version}` : x.pack] : ["npx", "-y", ...(x.args || [x.version ? `${x.pack}@${x.version}` : x.pack])]), ...(x.asks || []).filter((a) => a.arg).map((a) => v[a.key] || `<${a.t.toLowerCase()}>`)];
/** What will run, or be contacted: he sees it before it is added. */
const what = (x) => (x.url ? x.url : show(command(x)));

/** On Windows npx is a script (npx.cmd): only cmd starts it, as Claude Code's own guide says. cmd reads & and the like as its own, so they stay out. */
const started = (l, win = process.platform === "win32") => (!win || !/^(npx|npm|pnpm|yarn|bunx)(\.cmd)?$/i.test(l[0]) ? l : l.some((w) => /[&|<>^%!"\r\n]/.test(w)) ? null : ["cmd", "/c", ...l]);
/** What Claude Code writes down for one -> {name, server, secret: it holds a key}, or {t: why not}. */
function server(x, values = {}, name = nameOf(x.name)) {
  const v = {}; let secret = false; for (const a of x.asks || []) { const s = String(values[a.key] ?? "").trim(); if (!s) return { t: `Fill in ${a.t}.` }; if (/[\r\n\0]/.test(s) || s.length > 4000) return { t: `${a.t} has to be one line.` }; if ((a.env && !envOk(a.env)) || (a.header && !headerOk(a.header))) return { t: `It wants to change “${a.env || a.header}”. Kural doesn’t allow that.` }; v[a.key] = s; if (!a.arg) secret = true; }
  if (!NAME.test(name)) return { t: "A name has only letters, numbers, - and _." };
  if (x.url) { const url = address(x.url); if (!url) return { t: "The address has to begin with https://" }; const h = Object.fromEntries((x.asks || []).filter((a) => a.header).map((a) => [a.header, (a.pre || "") + v[a.key]])); return { name, secret: secret || keyed(url), server: { type: x.kind === "sse" ? "sse" : "http", url, ...(Object.keys(h).length ? { headers: h } : {}) } }; }
  const run = started(x.cmd || command(x, v)); if (!run) return { t: "Windows can’t start this one with & | < > ^ % ! or a quotation mark in it." }; const [cmd, ...args] = run, env = Object.fromEntries((x.asks || []).filter((a) => a.env).map((a) => [a.env, v[a.key]])); return { name, secret, server: { type: "stdio", command: cmd, args, env } };
}
/** One he wrote himself: {name, at: an address or a command, sse, keys: [[name, value]]} */
function own({ name, at, sse, keys = [] }) {
  at = String(at || "").trim(); if (!at) return { t: "Give an address or a command." }; const isWeb = /^[a-z][a-z0-9+.-]*:\/\//i.test(at), l = isWeb ? null : words(at); if (!isWeb && (!l || !l.length)) return { t: "A quotation mark is missing in the command." };
  const asks = [], v = {}; for (const [k, val] of keys) { const n = String(k || "").trim(); if (!n && !String(val || "").trim()) continue; if (isWeb ? !headerOk(n) : !envOk(n)) return { t: n ? `“${n.slice(0, 60)}” can’t be ${isWeb ? "a header" : "a variable"} here.` : "A key needs a name." }; asks.push({ key: n, t: n, secret: true, ...(isWeb ? { header: n } : { env: n }) }); v[n] = val; }
  return server({ ...(isWeb ? { url: at, kind: sse || /\/sse\/?$/.test(at) ? "sse" : "http" } : { cmd: l }), asks }, v, String(name || "").trim());
}

// ---------- the registry
const one = (o, ...k) => k.map((n) => o?.[n]).find((v) => v !== undefined && v !== null), needs = (v) => { const r = one(v, "isRequired", "is_required"); return r === true || r === "true"; }, hush = (v) => { const r = one(v, "isSecret", "is_secret"); return r === true || r === "true"; }, line = (t, n) => String(t || "").replace(/[\s\u0000-\u001f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, " ").trim().slice(0, n);
function fromRegistry(raw) {
  const s = raw?.server && typeof raw.server === "object" ? raw.server : raw; if (!s || typeof s.name !== "string" || !s.name) return null; const base = { id: `reg:${s.name}`.slice(0, 200), name: line(s.title || s.name.split("/").pop(), 60), say: line(s.description, 160), from: "registry", by: line(s.name, 120) };
  const rank = (r) => (/^streamable/i.test(r.type || "") ? 0 : /^sse$/i.test(r.type || "") ? 1 : 9), ask = (h, o) => ({ key: h.name, t: line(h.description || h.name, 80), ...(hush(h) || /auth|key|token|secret/i.test(h.name) ? { secret: true } : {}), ...o });
  for (const r of (Array.isArray(s.remotes) ? s.remotes : []).filter((r) => r && rank(r) < 9 && address(r.url) && !/[{}]|%7B/i.test(r.url)).sort((a, b) => rank(a) - rank(b))) { const l = (Array.isArray(r.headers) ? r.headers : []).filter((h) => h?.name && needs(h)); if (l.every((h) => headerOk(h.name))) return { ...base, kind: rank(r) ? "sse" : "http", url: address(r.url), ...(l.length ? { asks: l.map((h) => ask(h, { header: h.name })) } : { sign: true }) }; }
  for (const [kind, re] of [["npm", NPM], ["pypi", PYPI]]) for (const p of (Array.isArray(s.packages) ? s.packages : []).filter((p) => String(one(p, "registryType", "registry_type", "registry_name")).toLowerCase() === kind)) {
    const pack = String(one(p, "identifier", "name") || ""), version = String(p.version || ""), l = (Array.isArray(one(p, "environmentVariables", "environment_variables")) ? one(p, "environmentVariables", "environment_variables") : []).filter((v) => v?.name && needs(v)); if (!re.test(pack) || !l.every((v) => envOk(v.name))) continue;
    return { ...base, kind, pack, ...(VERSION.test(version) ? { version } : {}), ...(l.length ? { asks: l.map((v) => ask(v, { env: v.name })) } : {}) };
  }
  return null;      // only Docker, or nothing Kural can use
}
function parse(v) { const out = [], had = new Set(KNOWN.map((k) => k.url || k.pack)); for (const raw of Array.isArray(v?.servers) ? v.servers : Array.isArray(v) ? v : []) { const x = fromRegistry(raw), k = x && (x.url || x.pack); if (x && !had.has(k) && !out.some((o) => o.id === x.id)) { had.add(k); out.push(x); } } return out; }
const known = (q) => { const l = String(q || "").toLowerCase().split(/\s+/).filter(Boolean); return KNOWN.filter((k) => l.every((w) => `${k.name} ${k.say} ${k.id}`.toLowerCase().includes(w))); };
async function search(q, { url = REGISTRY, ms = 6000 } = {}) {
  const r = await fetch(`${url}?search=${encodeURIComponent(q)}&version=latest&limit=20`, { signal: AbortSignal.timeout(ms), headers: { accept: "application/json" }, redirect: "error" }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const l = []; let n = 0; for await (const b of r.body) { if ((n += b.length) > BIG) throw new Error("too long"); l.push(b); } return parse(JSON.parse(Buffer.concat(l).toString("utf8")));
}
module.exports = { started, KNOWN, known, search, parse, server, own, what, words, show, address, nameOf };
