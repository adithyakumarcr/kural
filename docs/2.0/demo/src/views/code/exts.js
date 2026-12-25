// Extensions: a small example list, only for this page. ic: file icon, inn: installed, on: enabled, up: a newer version waits, far: only found by searching. Owner: code-side
import { reactive } from "vue";
const E = (id, n, s, by, ic, ver, o = {}) => ({ id, n, s, by, ic, ver, inn: false, on: true, up: "", far: false, about: "", ...o });
export const EXTS = reactive([
  E("py", "Python", "Python language support with IntelliSense, debugging, linting and formatting", "ms-python", "a.py", "2026.20.0", { inn: true, about: "Finds the Python of your project, runs and debugs files, and shows your tests." }),
  E("vue", "Vue (Official)", "Language support for Vue", "Vue", "a.vue", "3.1.8", { inn: true, about: "Colours, completion and type checks for .vue files." }),
  E("eslint", "ESLint", "Integrates ESLint JavaScript into VS Code", "dbaeumer", ".eslintrc", "3.0.20", { inn: true, up: "3.0.22", about: "Shows what ESLint finds while you type, and repairs what it can when you save." }),
  E("toml", "Even Better TOML", "Fully-featured TOML support", "tamasfe", "a.toml", "0.21.1", { inn: true, up: "0.21.2", about: "Colours, completion and checks for TOML, also for pyproject.toml." }),
  E("docker", "Container Tools", "Makes it easy to create, manage, and debug containerized applications", "ms-azuretools", "dockerfile", "2.3.0", { about: "Builds images, shows running containers and their logs." }),
  E("yaml", "YAML", "YAML language support with schemas", "redhat", "a.yaml", "1.19.1", { about: "Checks YAML files against their schema, also compose.yaml and pipelines." }),
  E("de", "German Language Pack", "Language pack extension for German", "MS-CEINTL", "a.po", "1.108.0", { about: "Menus and messages of the editor in German." }),
  E("based", "basedpyright", "Pyright fork with the features that Pylance keeps for itself", "detachhead", "a.py", "1.36.1", { far: true, about: "Type checks, completion, inlay hints and semantic colours for Python." }),
  E("remote", "Open Remote - SSH", "Opens any folder on a remote machine over SSH", "jeanp413", "a.sh", "0.0.49", { far: true, about: "Opens a folder on another computer as if it were yours. For a single command, a device in the terminal is quicker." }),
  E("csharp", "C#", "C# support with OmniSharp and netcoredbg", "muhammad-sammy", "a.cs", "2.110.4", { far: true, about: "Completion, references and debugging for C#." }),
  E("ruff", "Ruff", "Support for the Ruff linter and formatter", "charliermarsh", "a.py", "2026.8.0", { far: true, about: "A very fast linter and formatter for Python." }),
  E("prettier", "Prettier", "Code formatter using prettier", "prettier", "a.json", "12.0.1", { far: true, about: "Formats JavaScript, TypeScript, Vue, CSS, JSON and Markdown." }),
  E("gitlens", "GitLens", "Shows who changed a line, and when", "eamodio", ".gitignore", "17.8.0", { far: true, about: "Adds authorship and history to the lines of a file." }),
]);
// Microsoft keeps these for its own editor. What people take instead
export const CLOSED = [{ re: /pylance/, n: "Pylance", to: "based" }, { re: /remote.*ssh|^ssh$|remote - ssh|remote ssh/, n: "Remote SSH", to: "remote" }, { re: /^(ms-dotnettools\.)?c#|csharp|c# ?dev ?kit/, n: "Microsoft’s C#", to: "csharp" }];
