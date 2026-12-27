// Pull requests with the user's own signed-in tools: gh for GitHub, az for Azure DevOps. Kural has no login of its own and never
// merges. Neither tool there, or not signed in: there is no pull request, only the push.
const { program } = require("./git"), { settled } = require("../core/path");
const KINDS = [["github", /^(?:https?:\/\/(?:[^@/]*@)?|ssh:\/\/(?:[^@/]*@)?|(?:[^@/]*@)?)(?:www\.)?github\.com[:/]/i], ["azure", /^(?:https?:\/\/(?:[^@/]*@)?|ssh:\/\/(?:[^@/]*@)?|(?:[^@/]*@)?)(?:dev\.azure\.com|ssh\.dev\.azure\.com|[\w-]+\.visualstudio\.com)[:/]/i]];
const kindOf = (url) => KINDS.find(([, re]) => re.test(url))?.[0] || "";

/** o (tests): {gh, az: programs, kind: (url) => name} */
module.exports = (o = {}) => {
  const ready = new Map(), gh = (a, x) => program(o.gh || "gh", a, { env: { GH_PROMPT_DISABLED: "1", GH_NO_UPDATE_NOTIFIER: "1" }, ms: 60000, ...x }), az = (a, x) => program(o.az || "az", a, { ms: 90000, ...x }), kind = (url) => (o.kind || kindOf)(url || "");
  const look = { github: async () => !(await gh(["auth", "status", "--hostname", "github.com"], { ms: 10000 })).code, azure: async () => !(await az(["account", "show", "-o", "none"], { ms: 15000 })).code && !(await az(["extension", "show", "--name", "azure-devops", "-o", "none"], { ms: 15000 })).code };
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
    /** Can Kural open a pull request for this address? Asked again after a minute: he may sign in meanwhile. */
    ready(url) { const k = kind(url); if (!k) return Promise.resolve(false); const old = ready.get(k); if (old && Date.now() - old.at < 60000) return old.v; const v = settled().then(look[k]).catch(() => false); ready.set(k, { at: Date.now(), v }); return v; },
    create: (url, x) => make[kind(url)](x),
  };
};
module.exports.kindOf = kindOf;
