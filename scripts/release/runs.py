#!/usr/bin/env python3
"""The newest runs on GitHub and the jobs of the newest "Build Kural 2". Look once; don't ask again and again.
   scripts/release/runs.py                    what runs, what failed
   scripts/release/runs.py --green <commit>   ends with 0 only when a run of this commit is green"""
import json, sys, urllib.request
API = "https://api.github.com/repos/adithyakumarcr/kural/actions/"
def get(url):
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": "Kural"}), timeout=20) as r: return json.load(r)
if sys.argv[1:2] == ["--green"]:
    runs = get(f"{API}workflows/build-2.yml/runs?head_sha={sys.argv[2]}")["workflow_runs"]
    sys.exit(0 if any(r["conclusion"] == "success" for r in runs) else 1)
for r in get(API + "runs?per_page=5")["workflow_runs"]:
    print(r["id"], r["name"], r["head_branch"], r["status"], r["conclusion"] or "", r["head_sha"][:8], "try", r["run_attempt"])
    if r["name"] == "Build Kural 2":
        for j in get(r["jobs_url"] + "?per_page=50")["jobs"]: print("  ", j["name"], j["status"], j["conclusion"] or "", (j["started_at"] or "")[11:16], (j["completed_at"] or "")[11:16])
        break
