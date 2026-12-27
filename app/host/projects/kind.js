// What a repository is, in one or two words, from the files at its top.
const fs = require("fs"), path = require("path");

const read = (dir, f) => { try { return fs.readFileSync(path.join(dir, f), "utf8").slice(0, 200000); } catch { return ""; } };
function kindOf(dir) {
  let names; try { names = new Set(fs.readdirSync(dir)); } catch { return "Folder"; }
  const has = (...f) => f.some((x) => names.has(x));
  if (has("package.json")) {
    let p = {}; try { p = JSON.parse(read(dir, "package.json")); } catch { /* broken: still a Node project */ }
    const d = { ...p.dependencies, ...p.devDependencies }, dep = (...n) => n.some((x) => d[x]);
    if (p.engines?.vscode) return "VS Code extension";
    if (dep("electron")) return "Desktop app";
    if (dep("next")) return "Next app";
    if (dep("vue", "nuxt")) return "Vue app";
    if (dep("@angular/core")) return "Angular app";
    if (dep("svelte")) return "Svelte app";
    if (dep("react")) return "React app";
    if (dep("express", "fastify", "koa", "@nestjs/core", "hono")) return "Node backend";
    return "Node project";
  }
  if (has("pyproject.toml", "requirements.txt", "setup.py", "Pipfile")) {
    const t = read(dir, "pyproject.toml") + read(dir, "requirements.txt") + read(dir, "Pipfile");
    return /\b(fastapi|flask|django)\b/i.test(t) ? "Python backend" : "Python project";
  }
  if (has("Cargo.toml")) return "Rust project";
  if (has("go.mod")) return "Go project";
  if (has("CMakeLists.txt", "Makefile")) return names.has("package.xml") ? "ROS package" : "C++ project";
  if (has("pom.xml", "build.gradle", "build.gradle.kts")) return "Java project";
  if ([...names].some((n) => /\.(sln|csproj)$/.test(n))) return "C# project";
  if (has("index.html")) return "Web page";
  if (has("Dockerfile", "docker-compose.yml", "compose.yaml", "compose.yml")) return "Deployment";
  if ([...names].some((n) => /\.py$/.test(n))) return "Python scripts";
  if ([...names].some((n) => /\.md$/i.test(n)) && ![...names].some((n) => /\.(c|cpp|js|ts|rs|go|java|sh)$/i.test(n))) return "Documents";
  return "Folder";
}
module.exports = { kindOf };
