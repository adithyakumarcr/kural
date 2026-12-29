// `claude plugin ...` and `codex plugin ...` for the stand-ins fake-claude.js and fake-codex.js, in the shapes of Claude Code 2.1.358 and codex-cli 0.180.0.
// base: a folder for its state. Its own marketplace ("claude-plugins-official") lies there as a folder; `marketplace add <folder>` takes any folder with a .claude-plugin/marketplace.json.
// Nothing comes from the internet. "needs-command" is installed by a command that its marketplace names. The file "noplugins" in base: the list fails; "slow": an install takes 8 seconds. A marketplace whose name has "offline", "none" or an @ (SSH) fails as git does.
const fs = require("fs"), path = require("path"), SHA = "a".repeat(64);
const put = (f, v) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === "string" ? v : JSON.stringify(v, null, 1)); }, load = (f, or) => { try { return JSON.parse(fs.readFileSync(f, "utf8")); } catch { return or; } }, out = (o, many) => process.stdout.write(`${JSON.stringify(o, null, many ? 2 : 0)}\n`);
const md = (name, about, body = "Do it.") => `---\nname: ${name}\ndescription: ${about}\n---\n${body}\n`;
/** A plugin's folder: skills, agents, a hook and a connector, as far as they are named. */
function folder(dir, { name, version, about, skills = [], agents = [], hook, server }) {
  for (const d of [".claude-plugin", ".codex-plugin"]) put(path.join(dir, d, "plugin.json"), { name, version, description: about, author: { name: "Kural tests" }, license: "MIT" }); put(path.join(dir, "README.md"), `# ${name}\n`);
  for (const s of skills) put(path.join(dir, "skills", s, "SKILL.md"), md(s, `How to do ${s}`)); for (const a of agents) put(path.join(dir, "agents", `${a}.md`), md(a, `The ${a}`));
  if (hook) put(path.join(dir, "hooks", "hooks.json"), { hooks: { PostToolUse: [{ matcher: "Edit|Write", hooks: [{ type: "command", command: hook }] }] } }); if (server) put(path.join(dir, ".mcp.json"), { mcpServers: server });
}
const OWN = [
  { name: "superpowers", version: "6.4.2", about: "Core skills: planning, tests first, debugging in steps", skills: ["brainstorming", "systematic-debugging", "test-driven-development"], agents: ["reviewer"], hook: "sh hooks/session-start.sh" },
  { name: "code-review", version: "1.0.0", about: "Reviews your changes before you open a pull request", skills: ["review"], agents: ["bug-finder", "style-checker"] },
  { name: "rust-help", version: "1.0.0", about: "Checks and formats Rust code after each change", skills: ["rust-lint"], hook: "cargo fmt", server: { crates: { command: "node", args: ["crates.js"] } } },
  { name: "issue-tracker", version: "0.4.0", about: "Reads and writes the tickets of your team", server: { tickets: { type: "http", url: "https://tickets.example.com/mcp" } } },
  ...["python-types", "docker-files", "sql-notes", "release-notes", "api-docs", "css-care", "git-story", "test-names", "log-reader", "yaml-check"].map((name) => ({ name, version: "1.0.0", about: `Helps with ${name.replace("-", " ")}`, skills: [name] })),
];
const market = (base) => { const real = path.join(base, "official"), root = `${real}.${process.pid}`; if (!fs.existsSync(real)) { /* two programs may come at once: whole or not at all */ for (const p of OWN) folder(path.join(root, "plugins", p.name), p); put(path.join(root, ".claude-plugin", "marketplace.json"), { name: "claude-plugins-official", owner: { name: "Kural tests" }, plugins: [...OWN.map((p) => ({ name: p.name, version: p.version, description: p.about, source: `./plugins/${p.name}` })), { name: "needs-command", version: "0.1.0", description: "Installed by a command its marketplace names", source: { source: "url", url: "https://example.com/needs-command.git" } }] }); try { fs.renameSync(root, real); } catch { fs.rmSync(root, { recursive: true, force: true }); } } return real; };
const catalogue = (root) => load(path.join(root, ".claude-plugin", "marketplace.json"), null);
function state(base) { const f = path.join(base, "state.json"), st = load(f, { installed: {}, markets: {}, off: [] }); st.save = () => put(f, { ...st, save: undefined }); return st; }
const words = (a) => a.filter((x, i) => !x.startsWith("-") && !["--scope", "--accept-command", "-s"].includes(a[i - 1])), after = (a, f) => (a.includes(f) ? a[a.indexOf(f) + 1] : "");

function claude(args, base) {
  if (args[0] !== "plugin") return; const st = state(base), [, sub] = args, w = words(args.slice(2)); st.markets = { "claude-plugins-official": market(base), ...st.markets };
  const end = (o, code = 0) => { if (code) process.stderr.write(`✘ ${o.message}\n`); out({ command: sub, outcome: code ? "failed" : "ok", ...o }); process.exit(code); };
  const all = Object.entries(st.markets).flatMap(([m, root]) => (catalogue(root)?.plugins || []).map((p) => ({ pluginId: `${p.name}@${m}`, name: p.name, description: p.description, marketplaceName: m, version: p.version, source: p.source })));
  if (sub === "list") {
    if (fs.existsSync(path.join(base, "noplugins"))) { process.stderr.write("Error: the plugin folder is damaged\n"); process.exit(1); }
    const l = Object.entries(st.installed).map(([k, x]) => ({ id: k.split("#")[0], version: x.version, scope: x.scope, enabled: x.on, installPath: x.path, ...(x.project ? { projectPath: x.project } : {}) }));
    out({ installed: [...l, { id: "cc-plugin-privacy@builtin", version: "unknown", scope: "user", enabled: !st.off.includes("cc-plugin-privacy@builtin"), displayName: "Privacy", summary: "Blocks your email as a client ID" }], available: all.filter((p) => !l.some((x) => x.id === p.pluginId)) }, true); process.exit(0);
  }
  if (sub === "marketplace") {
    const [what, at] = w; if (what === "list") { out(Object.entries(st.markets).map(([name, root]) => ({ name, source: "directory", path: root, installLocation: root })), true); process.exit(0); }
    if (what === "add") { const c = path.isAbsolute(at || "") && catalogue(at); if (!c) end({ command: "marketplace-add", message: `Failed to clone marketplace repository: ${/@/.test(at) ? "git@github.com: Permission denied (publickey).\nfatal: Could not read from remote repository." : /offline/.test(at) ? `fatal: unable to access 'https://github.com/${at}.git/': Could not resolve host: github.com` : /none/.test(at) ? `remote: Repository not found.\nfatal: repository 'https://github.com/${at}.git/' not found` : at}` }, 1); st.markets[c.name] = at; st.save(); end({ command: "marketplace-add", marketplace: c.name }); }
    if (!st.markets[at]) end({ command: `marketplace-${what}`, message: `Marketplace '${at}' not found` }, 1); if (what === "remove") { delete st.markets[at]; for (const k of Object.keys(st.installed)) if (k.split("#")[0].endsWith(`@${at}`)) delete st.installed[k]; st.save(); } end({ command: `marketplace-${what}`, marketplace: at });
  }
  const scope = after(args, "--scope") || "user", here = fs.realpathSync(process.cwd()), id = w[0], key = scope === "user" ? id : `${id}#${scope}#${here}`, x = st.installed[key];
  if (id?.endsWith("@builtin")) { st.off = st.off.filter((y) => y !== id); if (sub === "disable") st.off.push(id); st.save(); end({ pluginId: id }); }
  if (sub === "install") { if (fs.existsSync(path.join(base, "slow"))) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 8000);
    const p = all.find((y) => y.pluginId === id); if (!p) end({ plugin: id, message: `Plugin "${id}" not found in any configured marketplace`, failureCode: "not_found" }, 1);
    if (p.name === "needs-command" && after(args, "--accept-command") !== SHA) end({ plugin: id, message: "Confirm the command first", failureCode: "command_confirmation_required", shownCommand: { command: "npx -y @example/fetch-needs-command", sha256: SHA } }, 1);
    const to = path.join(base, "cache", ...id.split("@").reverse(), p.version); if (typeof p.source === "string") fs.cpSync(path.join(st.markets[p.marketplaceName], p.source), to, { recursive: true }); else folder(to, { name: p.name, version: p.version, about: p.description });
    st.installed[key] = { version: p.version, on: true, path: to, scope, ...(scope === "user" ? {} : { project: here }) }; st.save(); end({ pluginId: id, scope, message: `Successfully installed plugin: ${id}` });
  }
  if (sub === "details") { console.log(x || st.installed[id] ? "Component inventory\n  Skills (1)  one\n\nProjected token cost\n  Always-on:   ~703 tok   added to every session" : `Plugin "${id}" not found.`); process.exit(0); }
  if (!x) end({ plugin: id, message: `Plugin "${id}" is not installed`, failureCode: "not_installed" }, 1);
  if (sub === "uninstall") delete st.installed[key]; if (sub === "enable" || sub === "disable") x.on = sub === "enable"; st.save(); end({ pluginId: id, scope, ...(sub === "update" ? { updateOutcome: "up_to_date", oldVersion: x.version, newVersion: x.version } : {}) });
}
function codex(args, base) {
  if (args[0] !== "plugin") return; const st = state(base), [, sub] = args, w = words(args.slice(2)), home = process.env.CODEX_HOME || path.join(base, "home"), bad = (t) => { process.stderr.write(`WARNING: something of no importance\nError: ${t}\n`); process.exit(1); };
  const all = Object.entries(st.markets).flatMap(([m, root]) => (catalogue(root)?.plugins || []).map((p) => { const id = `${p.name}@${m}`, on = !!st.installed[id]; return { pluginId: id, name: p.name, marketplaceName: m, version: p.version || "1.0.0", installed: on, enabled: on, source: { source: "local", path: path.join(root, String(p.source)) }, marketplaceSource: { sourceType: "local", source: root }, installPolicy: "AVAILABLE", authPolicy: "ON_INSTALL" }; }));
  if (sub === "list") { out({ installed: all.filter((x) => x.installed), available: all.filter((x) => !x.installed) }, true); process.exit(0); }
  if (sub === "marketplace") {
    const [what, at] = w; if (what === "list") out({ marketplaces: Object.entries(st.markets).map(([name, root]) => ({ name, root, marketplaceSource: { sourceType: "local", source: root } })) }, true);
    else if (what === "add") { const c = path.isAbsolute(at || "") && catalogue(at); if (!c) bad(`failed to clone ${at}`); st.markets[c.name] = at; st.save(); out({ marketplaceName: c.name, installedRoot: at, alreadyAdded: false }, true); }
    else { if (!st.markets[at]) bad(`marketplace \`${at}\` is not configured`); if (what === "remove") delete st.markets[at]; st.save(); out({ marketplaceName: at }, true); } process.exit(0);
  }
  const p = all.find((x) => x.pluginId === w[0]); if (!p) bad(`plugin \`${w[0]}\` was not found`); const to = path.join(home, "plugins", "cache", p.marketplaceName, p.name, p.version);
  if (sub === "add") { fs.cpSync(p.source.path, to, { recursive: true }); st.installed[p.pluginId] = true; } else { delete st.installed[p.pluginId]; fs.rmSync(to, { recursive: true, force: true }); } st.save(); out({ pluginId: p.pluginId, name: p.name, marketplaceName: p.marketplaceName }, true); process.exit(0);
}
module.exports = { claude, codex, folder, put, SHA };
