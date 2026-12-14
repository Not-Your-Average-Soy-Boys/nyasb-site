#!/usr/bin/env python3
"""
Weekly devlog scout for NYASB.
Inspects recent GitHub org pushes across Not-Your-Average-Soy-Boys (excluding private ops repos)
and optional Boards activity to help Spencer & Sam draft each week's devlog post.
"""

import json
import subprocess
import sys
from datetime import datetime, timedelta, timezone

EXCLUDED_REPOS = {
    "device-lab",
    "exit-nodes",
    "phone-farm",
    "nyasb-secrets",
    "tailnet-policy",
    "our-skills",
    "crosscheck-dev-a",
    "crosscheck-dev-b",
    "smv",
}


def run_cmd(cmd: list[str]) -> str:
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        return ""
    return res.stdout.strip()


def main() -> None:
    days = int(sys.argv[1]) if len(sys.argv) > 1 else 7
    since = datetime.now(timezone.utc) - timedelta(days=days)
    since_iso = since.strftime("%Y-%m-%dT%H:%M:%SZ")

    print(f"# NYASB Weekly Devlog Scout (last {days} days, since {since_iso})\n")

    raw = run_cmd([
        "gh", "repo", "list", "Not-Your-Average-Soy-Boys",
        "--limit", "100",
        "--json", "name,description,pushedAt,primaryLanguage,isArchived",
    ])
    if not raw:
        print("Could not query GitHub CLI (`gh`). Ensure you are authenticated.")
        sys.exit(1)

    repos = json.loads(raw)
    active = []
    for r in repos:
        if r["name"] in EXCLUDED_REPOS or r.get("isArchived"):
            continue
        pushed = datetime.fromisoformat(r["pushedAt"].replace("Z", "+00:00"))
        if pushed >= since:
            active.append((pushed, r))

    active.sort(key=lambda item: item[0], reverse=True)

    print(f"## Active Public-Facing Projects ({len(active)})\n")
    for pushed, r in active:
        lang = (r.get("primaryLanguage") or {}).get("name") or "—"
        print(f"### {r['name']} ({lang}) — last push {pushed.strftime('%Y-%m-%d')}")
        if r.get("description"):
            print(f"> {r['description']}")
        commits_raw = run_cmd([
            "gh", "api",
            f"repos/Not-Your-Average-Soy-Boys/{r['name']}/commits?since={since_iso}&per_page=10",
            "--jq", '.[].commit.message | split("\n")[0]',
        ])
        if commits_raw:
            for line in commits_raw.splitlines()[:8]:
                print(f"- {line}")
        print()


if __name__ == "__main__":
    main()
