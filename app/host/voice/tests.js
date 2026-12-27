// How a repository runs its tests, from the files it has: only commands everybody knows, never words out of a file. list: the project's files.
const NPM = /^\s*echo\b.*no test specified/i, base = (p) => p.split("/").pop();
/** -> [{repo, cmd}], one for each repository that has a way. read(path) -> text or "". */
module.exports = (list, read) => [...new Set(list.map((p) => p.split("/")[0]))].flatMap((repo) => {
  const has = (n) => list.includes(`${repo}/${n}`), text = (n) => (has(n) ? read(`${repo}/${n}`) : ""), one = (cmd) => [{ repo, cmd }];
  if (has("package.json")) { let t = ""; try { t = JSON.parse(text("package.json")).scripts?.test || ""; } catch { /* broken: another way may be there */ } if (typeof t === "string" && t && !NPM.test(t)) return one(has("pnpm-lock.yaml") ? "pnpm test" : has("yarn.lock") ? "yarn test" : "npm test"); }
  if (has("Cargo.toml")) return one("cargo test"); if (has("go.mod")) return one("go test ./...");
  if (has("pytest.ini") || has("conftest.py") || /pytest/.test(text("pyproject.toml")) || list.some((p) => p.startsWith(`${repo}/`) && /^(test_.*|.*_test)\.py$/.test(base(p)))) return one("pytest");
  return /^test\s*:/m.test(text("Makefile")) ? one("make test") : [];
});
