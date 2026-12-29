// The roles a project carries: <repository>/.kural/roles/*.md. Somebody else may have written them, so: only from folders whose authors he
// trusts, never through a link out of the repository, and they count only after he has read them (index.js, `ask`).
const fs = require("fs"), path = require("path"), crypto = require("crypto"), { within } = require("../claude/policy/paths"), { neat, signFor } = require("./neat");
const SIZE = 32 * 1024, MOST = 40;
/** A readable file: "---", lines of "name: value", "---", then the instructions. Everything in the head may be missing. */
function parse(text, file) {
  const t = String(text).replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n"), m = /^---\n([\s\S]*?)\n---[ \t]*(?:\n|$)/.exec(t), head = {};
  for (const l of (m?.[1] || "").split("\n")) { const x = /^\s*([\w-]+)\s*:\s*(.*?)\s*$/.exec(l); if (x) head[x[1].toLowerCase()] = x[2].replace(/^(["'])(.*)\1$/, "$2"); }
  const base = path.basename(file).replace(/\.md$/i, "").replace(/[-_]+/g, " ").trim(), name = head.name || base.charAt(0).toUpperCase() + base.slice(1), does = head.does || head.description || "";
  return neat({ name, does, sign: head.sign || signFor(`${name} ${does}`), color: +(head.color || head.colour) || 1 + (name.length % 6), model: head.model, effort: head.effort?.toLowerCase(), mode: head.mode?.toLowerCase(), instructions: m ? t.slice(m[0].length) : t });
}
const print = (r) => `---\n${[["name", r.name], ["does", r.does], ["sign", r.sign], ["color", r.color], ["model", r.model], ["effort", r.effort], ["mode", r.mode]].filter(([, v]) => v).map(([k, v]) => `${k}: ${v}`).join("\n")}\n---\n${r.instructions}\n`;
const sumOf = (r) => crypto.createHash("sha256").update(JSON.stringify(r)).digest("hex").slice(0, 16);
/** projects: S.projects -> the roles in their files, each with the sum of what stands in it. */
function find(projects) {
  const out = []; for (const p of projects) if (!p.closed) for (const r of p.repos || []) {
    if (r.missing || r.trust !== "yes") continue; const dir = path.join(r.dir, ".kural", "roles"); let l = []; try { l = fs.readdirSync(dir).filter((n) => /\.md$/i.test(n) && !n.startsWith(".")).sort().slice(0, MOST); } catch { continue; }
    for (const n of l) try { const f = path.join(dir, n), st = fs.statSync(f); if (!within(f, [r.dir]) || !st.isFile() || st.size > SIZE) continue; const x = parse(fs.readFileSync(f, "utf8"), f); if (!x.instructions) continue; out.push({ id: `p:${p.id}:${r.id}/${n}`, ...x, from: "project", project: p.id, file: `${r.id}/.kural/roles/${n}`, abs: f, sum: sumOf(x) }); } catch { /* it can't be read now */ }
  }
  return out;
}
/** A name for the file that every system takes. */
const slug = (name) => { const s = name.normalize("NFC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 40).replace(/-+$/, "") || "role"; return /^(con|prn|aux|nul|com\d|lpt\d)$/.test(s) ? `${s}-role` : s; };
/** Writes one of his roles into a repository, never over a file that is there and never through a link out of it. -> {file, abs, sum} */
function put(repo, role) {
  const dir = path.join(repo.dir, ".kural", "roles"), r = neat(role), text = print(r); if (!within(dir, [repo.dir])) throw new Error("outside"); fs.mkdirSync(dir, { recursive: true }); if (!within(dir, [repo.dir])) throw new Error("outside");
  for (let i = 1; i < 100; i++) { const n = `${slug(r.name)}${i > 1 ? `-${i}` : ""}.md`, f = path.join(dir, n), done = () => ({ file: `${repo.id}/.kural/roles/${n}`, abs: f, sum: sumOf(parse(text, f)) }); try { fs.writeFileSync(f, text, { flag: "wx" }); return done(); } catch (e) { if (e.code !== "EEXIST") throw e; let was = ""; try { was = fs.readFileSync(f, "utf8"); } catch { /* a folder, or a link to nothing */ } if (was === text) return done(); } }
  throw new Error("There are too many files of this name.");
}
module.exports = { parse, print, find, put };
