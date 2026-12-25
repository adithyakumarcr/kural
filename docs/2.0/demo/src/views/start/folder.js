// A folder from the computer. Reading only: nothing is saved, nothing is sent.
// What is left out: folders that tools make, pictures and other files that are no text.
export const SKIP = /(^|\/)(node_modules|\.git|dist|build|out|target|__pycache__|\.venv|venv|\.next|coverage)(\/|$)/, BIN = /\.(png|jpe?g|gif|webp|ico|pdf|zip|gz|7z|exe|dll|so|dylib|bin|woff2?|ttf|otf|mp[34]|wav|mov|jar|pyc|class|o|a|step|stl)$/i;
export const MAX = 1500, ENOUGH = 6000;
const withPath = (file, path) => { Object.defineProperty(file, "webkitRelativePath", { value: path, configurable: true }); return file; };
// a dropped folder. Call it directly in the drop event. seen(n) reports how many files were found, stopped() ends it.
// Two ways to read it: entries (every browser, but not on a page opened from the disk) and handles (Chrome and Edge, there too).
export async function dropped(dt, seen = () => {}, stopped = () => false) {
  const items = [...(dt.items || [])].filter((i) => i.kind === "file"), roots = items.map((i) => i.webkitGetAsEntry?.()).filter(Boolean), handles = items.map((i) => i.getAsFileSystemHandle?.().catch(() => null)), loose = [...(dt.files || [])], out = [], gits = []; let skipped = 0, failed = false;
  if (!roots.length) return { files: loose.map((f) => withPath(f, "dropped files/" + f.name)), gits, skipped };
  const pre = roots.length > 1 || !roots[0].isDirectory ? "dropped files/" : "", add = (f, path) => { if (f) { out.push(withPath(f, path)); if (out.length % 20 === 0) seen(out.length); } };
  // one shape for both: {name, dir, file(), list()}
  const entry = (e) => ({ name: e.name, dir: e.isDirectory, file: () => new Promise((ok) => e.file(ok, () => { failed = true; ok(null); })), list: () => new Promise((ok) => { const r = e.createReader(), all = [], more = () => r.readEntries((l) => { if (!l.length) return ok(all.map(entry)); all.push(...l); more(); }, () => { failed = true; ok(all.map(entry)); }); more(); }) });   // a reader gives 100 at a time
  const handle = (h) => ({ name: h.name, dir: h.kind === "directory", file: () => h.getFile().catch(() => null), list: async () => { const all = []; try { for await (const x of h.values()) all.push(handle(x)); } catch {} return all; } });
  async function walk(e, path) {
    if (stopped() || out.length >= ENOUGH) return; if (/\/\.git$/.test(path)) gits.push(path.slice(0, -5)); if (SKIP.test(path)) { skipped++; return; } if (!e.dir) return add(await e.file(), path);
    const l = await e.list(); l.sort((a, b) => a.dir - b.dir || a.name.localeCompare(b.name)); for (const x of l) await walk(x, path + "/" + x.name);
  }
  for (const r of roots) await walk(entry(r), pre + r.name);
  if (failed && !out.length) for (const h of (await Promise.all(handles)).filter(Boolean)) await walk(handle(h), pre + h.name);
  seen(out.length); return { files: out, gits, skipped, failed: failed && !out.length };
}
