// Last step: Kural's own update code looks at GitHub. Is this version offered, is there a file for each system, is the list signed, do the sums fit?
//   node scripts/release/look.js [version, else app/package.json's]
const fs = require("fs"), path = require("path"), ROOT = path.join(__dirname, "../.."), U = path.join(ROOT, "app/host/update/");
const { validateAssetVersion, expectedSha, pickManifest } = require(U + "release-verify"), { RELEASE_PUBLIC_KEYS } = require(U + "release-keys"), { compareVersions, parseVersion } = require(U + "version-compare");
const want = process.argv[2] || JSON.parse(fs.readFileSync(path.join(ROOT, "app/package.json"), "utf8")).version, H = { headers: { "User-Agent": "Kural" } };
// these two are not exported: taken out of the file as they are
const src = fs.readFileSync(U + "index.js", "utf8"), a = src.indexOf("const assetFor"), b = src.indexOf("const hash"); if (a < 0 || b < a) throw new Error("app/host/update/index.js changed: look.js needs its assetFor and newest");
const { assetFor, newest } = new Function("parseVersion", "compareVersions", `${src.slice(a, b)}; return { assetFor, newest };`)(parseVersion, compareVersions);
(async () => {
  const list = await (await fetch("https://api.github.com/repos/adithyakumarcr/kural/releases?per_page=30", H)).json(), r = newest(list, true);
  console.log("offered:", r?.version, r?.html_url); if (r?.version !== want) throw new Error(`${want} is not offered yet`);
  const m = pickManifest(r.assets), text = async (x) => (await fetch(x.browser_download_url, H)).text(), sums = await text(m.sums), sig = await text(m.sig);
  for (const [p, arch] of [["linux", "x64"], ["darwin", "arm64"], ["win32", "x64"]]) {
    const x = assetFor(r.assets, p, arch); if (!x) throw new Error(`no file for ${p}`);
    validateAssetVersion(x.name, r.version, "2.0.0-alpha.1"); const sha = expectedSha(sums, sig, x.name, RELEASE_PUBLIC_KEYS);
    if (x.digest !== `sha256:${sha}`) throw new Error(`${x.name}: GitHub has another sum than the signed list`); console.log(`${p}: ${x.name}, ${Math.round(x.size / 1e6)} MB, signed, the sum fits`);
  }
})().catch((e) => { console.error("NOT RIGHT:", e.message); process.exit(1); });
