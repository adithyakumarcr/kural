// Pull requests with the user's own signed-in tools: gh for GitHub, az for Azure DevOps. Kural has no login of its own and never
// merges. Neither tool there, or not signed in: there is no pull request, only the push.
const fs = require("fs"), path = require("path"), { program } = require("./git"), { settled } = require("../core/path");
const KINDS = [["github", /^(?:https?:\/\/(?:[^@/]*@)?|ssh:\/\/(?:[^@/]*@)?|(?:[^@/]*@)?)(?:www\.)?github\.com[:/]/i], ["azure", /^(?:https?:\/\/(?:[^@/]*@)?|ssh:\/\/(?:[^@/]*@)?|(?:[^@/]*@)?)(?:dev\.azure\.com|ssh\.dev\.azure\.com|[\w-]+\.visualstudio\.com)[:/]/i]];
const kindOf = (url) => KINDS.find(([, re]) => re.test(url))?.[0] || "";

/** How az is started: [program, arguments that come first]. On Windows it is az.cmd, which Node starts only through a shell, and there a title of his would be read as a command. It does nothing but call the Python beside it. */
function azOf(platform = process.platform, PATH = process.env.PATH || "", there = fs.existsSync, p = path.win32) { const d = platform === "win32" && PATH.split(";").find((d) => d && there(p.join(d, "az.cmd")) && there(p.join(d, "..", "python.exe"))); return d ? [p.join(d, "..", "python.exe"), "-IBm", "azure.cli"] : ["az"]; }
/** o (tests): {gh, az: programs or [program, first arguments], kind: (url) => name} */
module.exports = (o = {}) => {
  const call = ([bin, ...first], a, x) => program(bin, [...first, ...a], x), ready = new Map(), gh = (a, x) => call([].concat(o.gh || "gh"), a, { env: { GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" }, ms: 60000, ...x }), az = (a, x) => call(o.az ? [].concat(o.az) : azOf(), a, { ms: 90000, ...x }), kind = (url) => (o.kind || kindOf)(url || "");
  const look = { github: async () => !(await gh(["auth", "status", "--hostname", "github.com"], { ms: 10000 })).code, azure: async () => !(await az(["account", "show", "-o", "none"], { ms: 15000 })).code && !(await az(["extension", "show", "--name", "azure-devops", "-o", "none"], { ms: 15000 })).code };
  // what he reads where the pull request would be offered
  const NEEDS = { github: "Needs GitHub’s gh, signed in: gh auth login", azure: "Needs Azure’s az with azure-devops, signed in: az login" };
  const last = (t) => t.trim().split("\n").filter(Boolean).at(-1) || "";
  const make = {
    async github({ dir, branch, base, title, body }) {
      const r = await gh(["pr", "create", "--head", branch, "--base", base, "--title", title, "--body-file", "-"], { cwd: dir, input: body }), url = `${r.out}\n${r.err}`.match(/https?:\/\/\S+\/pull\/(\d+)/); if (url) return { n: +url[1], url: url[0] }; throw new Error(last(r.err) || "GitHub made no pull request.");
    },
    async azure({ dir, branch, base, title, body }) {
      const r = await az(["repos", "pr", "create", "--detect", "true", "--source-branch", branch, "--target-branch", base, "--title", title, "--description", ...(body || " ").split("\n").map((l) => l.replace(/^-+/, "*") || " "), "-o", "json", "--only-show-errors"], { cwd: dir }); let x; try { x = JSON.parse(r.out.toString()); } catch { throw new Error(last(r.err) || "Azure DevOps made no pull request."); }
      return { n: x.pullRequestId, url: x.repository?.webUrl ? `${x.repository.webUrl}/pullrequest/${x.pullRequestId}` : x.url };
    },
  };
  return {
    kind,
    /** Can Kural open a pull request for this address? Asked again after a minute, and a no after a few seconds: he may sign in meanwhile. */
    ready(url) { const k = kind(url); if (!k) return Promise.resolve(false); const old = ready.get(k); if (old && Date.now() - old.at < (old.no ? 5000 : 60000)) return old.v; const v = settled().then(look[k]).catch(() => false), now = { at: Date.now(), v }; ready.set(k, now); v.then((yes) => { if (!yes) Object.assign(now, { at: Date.now(), no: true }); }); return v; },
    need: (url) => NEEDS[kind(url)] || "",
    create: (url, x) => make[kind(url)](x),
  };
};
Object.assign(module.exports, { kindOf, azOf });
