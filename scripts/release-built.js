#!/usr/bin/env node
// A tag releases what was already built and tried: this finds that run of build-2.yml, for exactly the tag's source.
//   GITHUB_SHA=<the tag's commit> GITHUB_REPOSITORY=<owner/name> [GH_TOKEN=...] node scripts/release-built.js
// It writes run=<id> and url=<page> to $GITHUB_OUTPUT. No such run: it says for each one why not, and ends with 1.
// (Until 28 Dec 2026 a tag built everything once more, and no release came out while GitHub had no Mac free.)
"use strict";
const fs = require("fs"), { spawnSync } = require("child_process");

// What may differ between the source that was built and the tag: nothing that goes into a program, or makes one.
const APART = (f) => f.startsWith(".github/") || f.startsWith("scripts/app/test/") || ["scripts/release-built.js", "scripts/again-built.js", "RELEASE_NOTES.md"].includes(f);      // (the notes are the text of the release and in no package)
// Each must have been green in that run (the tests on Windows only inform: build-2.yml).
const JOBS = [/^first$/, /^test \(ubuntu-/, /^test \(macos-/, /^linux-check \(ubuntu-22\.04\)$/, /^linux-check \(ubuntu-24\.04\)$/, /^macos$/, /^windows-check$/], PACKAGES = ["linux", "macos", "windows"];

const git = (cwd, ...a) => { const r = spawnSync("git", a, { cwd, encoding: "utf8", maxBuffer: 1 << 28 }); return r.status === 0 ? r.stdout.trim() : null; };

// null = its packages are the tag's; else why not
async function whyNot(run, { sha, repo, cwd, get }) {
  if (run.path !== ".github/workflows/build-2.yml" || run.conclusion !== "success") return "it isn't a green run of build-2.yml";
  if (run.head_repository?.full_name !== repo) return "it is from another repository";
  if (!["push", "pull_request", "workflow_dispatch"].includes(run.event)) return `it was started by "${run.event}"`;
  const c = run.head_sha; if (!/^[0-9a-f]{40}$/.test(c)) return "it names no commit";
  if (git(cwd, "cat-file", "-e", c + "^{commit}") === null && git(cwd, "fetch", "-q", "origin", c) === null) return `its commit ${c.slice(0, 7)} is gone`;
  if (git(cwd, "merge-base", "--is-ancestor", c, sha) === null) return "its commit isn't merged into the tag's";      // a branch nobody merged can have any workflow
  const names = git(cwd, "diff", "--no-renames", "--name-only", "-z", c, sha); if (names === null) return "git can't compare it with the tag";
  const other = names.split("\0").filter((f) => f && !APART(f)); if (other.length) return `${other.length} file${other.length > 1 ? "s" : ""} of the source differ${other.length > 1 ? "" : "s"}, such as ${other[0]}`;
  if (run.event === "pull_request") {      // GitHub built the merge with main, not the commit itself: it counts when that merge changed nothing
    const merge = (git(cwd, "rev-list", "--min-parents=2", "--parents", sha) || "").split("\n").map((l) => l.split(" ")).find((p) => p.slice(2).includes(c));
    if (!merge) return "its pull request isn't merged into the tag's commit"; if (git(cwd, "diff", "--quiet", merge[0], c) === null) return "main had something its commit didn't have";
  }
  const { jobs } = await get(`/actions/runs/${run.id}/jobs?per_page=100`), lacks = JOBS.find((re) => !jobs.some((j) => re.test(j.name) && j.conclusion === "success")); if (lacks) return `no green job ${lacks.source}`;
  const { artifacts } = await get(`/actions/runs/${run.id}/artifacts?per_page=100`), gone = PACKAGES.find((n) => !artifacts.some((a) => a.name === n && !a.expired)); if (gone) return `its package "${gone}" isn't there any more`;
  return null;
}

async function find(o) {
  const said = [], { workflow_runs: runs } = await o.get("/actions/workflows/build-2.yml/runs?status=success&per_page=50");
  runs.sort((a, b) => (b.event === "push") - (a.event === "push"));      // a push to release-2.* also says where its programs were built (provenance)
  for (const run of runs) { const why = await whyNot(run, o); if (!why) return { run, said }; said.push(`run ${run.run_number}: ${why}`); }
  return { run: null, said };
}

if (require.main === module) (async () => {
  const { GITHUB_SHA: sha, GITHUB_REPOSITORY: repo, GITHUB_OUTPUT: out, GH_TOKEN: token } = process.env; if (!sha || !repo) throw new Error("GITHUB_SHA and GITHUB_REPOSITORY are needed");
  const get = async (p) => { const r = await fetch(`https://api.github.com/repos/${repo}${p}`, { headers: { accept: "application/vnd.github+json", ...(token && { authorization: `Bearer ${token}` }) }, signal: AbortSignal.timeout(30000) }); if (!r.ok) throw new Error(`GitHub says ${r.status} to ${p}`); return r.json(); };
  const { run, said } = await find({ sha, repo, cwd: process.cwd(), get }); for (const s of said) console.log(s);
  if (!run) { console.log("::error::No green run of build-2.yml has built this source. Let the release-2.* branch get green first (Re-run failed jobs), then start this again."); process.exit(1); }
  console.log(`The programs come from run ${run.run_number}: ${run.html_url}`); if (out) fs.appendFileSync(out, `run=${run.id}\nurl=${run.html_url}\n`);
})().catch((e) => { console.log(`::error::${e.message}`); process.exit(1); });
module.exports = { find, whyNot };
