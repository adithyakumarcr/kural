// The Grep tool looks into hidden files too, and prints the lines it finds. A search over a folder must not carry a password out with it
// (review 12, 29), and a card for every search would be a nuisance: so secret files are left out, and Claude is told which.
const fs = require("fs"), path = require("path"), { run } = require("../../changes/git"), { gitSafe } = require("../process"), { expand, within } = require("./paths"), { isSecret } = require("../../core/secrets");
const ALWAYS = ["!.env", "!.env.*", "!*.env", "!.npmrc", "!.netrc", "!*.pem", "!*.key", "!id_rsa*", "!id_ed25519*"];
/** Every file a search there would see. git(dir): he trusts this folder, so Git may say it. A folder of repositories: each says its own. */
async function names(dir, git) {
  const listed = async (d) => { if (!git(d)) return null; const r = await run(d, ["ls-files", "-z", "--cached", "--others", "--exclude-standard", "--", "."], { env: gitSafe({}), ms: 3000, max: 32 << 20 }); return r.code ? null : r.out.toString().split("\0").filter(Boolean); }, top = await listed(dir); if (top) return top;
  const out = []; let n = 0; const go = async (d) => {
    for (const e of await fs.promises.readdir(d, { withFileTypes: true }).catch(() => [])) {
      if (++n > 20000) return; const p = path.join(d, e.name); if (!e.isDirectory()) { out.push(path.relative(dir, p)); continue; }
      const l = fs.existsSync(path.join(p, ".git")) ? await listed(p) : null; if (l) for (const f of l) out.push(path.relative(dir, path.join(p, f))); else await go(p);
    }
  }; await go(dir); return out;
}
/** {input, context} or null when nothing has to be left out. Only names of files, or a number, print no text. */
module.exports = async (input, cwd, strange = []) => {
  if (input.output_mode !== "content") return null; const at = path.resolve(cwd || "/", expand(input.path || ".")); let dir = false; try { dir = fs.statSync(at).isDirectory(); } catch { /* gone */ } if (!dir) return null;
  const found = (await names(at, (d) => !strange.some((x) => within(d, [x])))).filter((p) => isSecret(p)), out = [...new Set(found.map((p) => (/^[\w.@+-]+$/.test(path.basename(p)) ? `!${path.basename(p)}` : `!${path.basename(p).replace(/[^\w.@+-]/g, "?")}`)))];
  return { input: { ...input, glob: [input.glob, ...new Set([...ALWAYS, ...out])].filter(Boolean).join(" ") }, ...(found.length ? { context: `Kural left out files that may hold passwords: ${found.slice(0, 20).join(", ")}${found.length > 20 ? ` and ${found.length - 20} more` : ""}. Read asks the user for one of them.` } : {}) };
};
module.exports.names = names;       // (a ChatGPT chat searches with it, too: ../../chatgpt/tools.js)
