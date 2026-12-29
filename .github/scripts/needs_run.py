"""Is a check needed: is there at least one changed file that does not match SKIP.

Instead of paths-ignore in the triggers: with paths-ignore GitHub does not run the workflow at all, and the required check
on develop never appears, so an auto-merge PR would wait forever. Now the workflow always runs,
and this script decides whether the heavy jobs go. A skipped job counts as green on GitHub.

Usage: python3 .github/scripts/needs_run.py <base-sha> <head-sha>; SKIP holds patterns one per line,
as in paths-ignore: * is anything within one folder, ** is anything including folders, ! before a pattern needs the check after all.
Writes run=true|false to $GITHUB_OUTPUT.
"""

import os
import re
import subprocess
import sys


def to_regex(pattern):
    parts = re.split(r"(\*\*|\*)", pattern)
    out = "".join(".*" if p == "**" else "[^/]*" if p == "*" else re.escape(p) for p in parts)
    return re.compile(out + r"\Z")


def main():
    base, head = sys.argv[1], sys.argv[2]
    patterns = [p.strip() for p in os.environ.get("SKIP", "").splitlines() if p.strip()]
    skip = [to_regex(p) for p in patterns if not p.startswith("!")]
    keep = [to_regex(p[1:]) for p in patterns if p.startswith("!")]
    if not base or set(base) == {"0"}:
        run, why = True, "no previous commit to compare with"
    else:
        diff = subprocess.run(["git", "diff", "--name-only", f"{base}...{head}"], capture_output=True, text=True)
        if diff.returncode != 0:
            run, why = True, "could not compare the commits: " + diff.stderr.strip()
        else:
            files = [f for f in diff.stdout.splitlines() if f]
            needed = [f for f in files if any(r.match(f) for r in keep) or not any(r.match(f) for r in skip)]
            run = bool(needed) or not files
            why = f"changed {needed[0]}" if needed else ("no files changed" if not files else "all changes are in SKIP")
    print(f"run={'true' if run else 'false'} ({why})")
    with open(os.environ["GITHUB_OUTPUT"], "a") as fh:
        fh.write(f"run={'true' if run else 'false'}\n")


if __name__ == "__main__":
    main()
