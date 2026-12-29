// Starts the jobs again for which GitHub had no computer free (.github/workflows/again-2.yml). It only looks at the run of build-2.yml of this
// commit. A job that failed by itself ends it: that needs a person.
const NONE = /not acquired by Runner/i, WAIT = 4 * 60000, UNTIL = 330 * 60000;

/** What to do with the jobs of a run: "wait", "done", "again", or the names of those that really failed. why(job) -> the words GitHub ended it with. */
async function next(run, jobs, why) {
  if (!run || run.status !== "completed") return "wait"; if (run.conclusion === "success") return "done";
  const bad = jobs.filter((j) => ["failure", "cancelled", "timed_out"].includes(j.conclusion)), real = [];
  for (const j of bad) if (j.steps?.some((s) => s.conclusion === "failure") || !(await why(j)).some((t) => NONE.test(t))) real.push(j.name);
  return real.length ? real : bad.length ? "again" : "done";
}

async function main(env = process.env) {
  const api = async (path, method = "GET") => {
    const r = await fetch(`https://api.github.com/repos/${env.GITHUB_REPOSITORY}/${path}`, { method, headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: "application/vnd.github+json" }, signal: AbortSignal.timeout(30000) });
    if (!r.ok) throw new Error(`${method} ${path}: ${r.status}`); return r.status === 201 || r.status === 204 ? null : r.json();
  };
  const from = Date.now(); let n = 0;
  while (Date.now() - from < UNTIL) {
    await new Promise((ok) => setTimeout(ok, WAIT));
    try {
      const { workflow_runs: runs } = await api(`actions/workflows/build-2.yml/runs?head_sha=${env.GITHUB_SHA}&per_page=5`), run = runs.find((r) => r.event === "push");
      const jobs = run?.status === "completed" && run.conclusion !== "success" ? (await api(`actions/runs/${run.id}/jobs?per_page=50`)).jobs : [];
      const what = await next(run, jobs, async (j) => (await api(`check-runs/${j.id}/annotations`)).map((a) => a.message || ""));
      if (what === "done") return console.log("The run is through."); if (what === "wait") continue;
      if (Array.isArray(what)) { console.log(`::warning::Really failed, not started again: ${what.join(", ")}`); return; }
      await api(`actions/runs/${run.id}/rerun-failed-jobs`, "POST"); console.log(`${new Date().toISOString()} no computer was free: started again (${++n})`);
    } catch (e) { console.log(`${e.message}; trying again`); }      // (GitHub was busy: the next look will do)
  }
  console.log("::warning::No Mac was free for hours. Start the failed jobs by hand later.");
}
module.exports = { next }; if (require.main === module) main();
