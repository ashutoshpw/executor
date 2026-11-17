#!/usr/bin/env bash
# Commits `Release <next> [skip ci]` on the checked-out release branch and pushes it to that branch.
# `.github/workflows/beta.yml` runs it after `scripts/releases/beta-due.ts` decides `bump`, and
# `e2e/tests/beta-due.spec.ts` runs it against a scratch remote.
#
#   beta-bump.sh <current version> <remote>
#
# Writes `release=<next>` to GITHUB_OUTPUT once the release branch holds the commit. When the push
# is refused because the branch moved after the checkout, it pushes nothing and exits 0 so the next
# run can decide again from the new tip. Any other refusal fails.
set -euo pipefail

current=$1
remote=$2
branch="${EXECUTOR_RELEASE_BRANCH:-v2}"
if [[ ! "$branch" =~ ^[A-Za-z0-9._-]+$ ]]; then
  echo "::error::EXECUTOR_RELEASE_BRANCH must be a simple branch name." >&2
  exit 2
fi
next="2.0.0-beta.$((${current##*.} + 1))"

node -e '
  const fs = require("fs");
  const [current, next] = process.argv.slice(1);
  const edit = (file, change) => {
    const before = fs.readFileSync(file, "utf8");
    const after = change(before);
    if (after === before) {
      console.error(`::error::${file} does not record apps/cli at ${current}.`);
      process.exit(1);
    }
    fs.writeFileSync(file, after);
  };
  const version = (text) => `"version": "${text}"`;
  edit("apps/cli/package.json", (text) => text.replace(version(current), version(next)));
  edit("bun.lock", (text) =>
    text.replace(/"apps\/cli": \{[^}]*\}/, (entry) => entry.replace(version(current), version(next))),
  );
  edit("apps/cli/CHANGELOG.md", (text) =>
    text.replace(
      /^## /m,
      `## ${next}\n\nBeta of the Executor local runtime, CLI, desktop, and self-host Docker image.\n\n## `,
    ),
  );
' "$current" "$next"

git config user.name "github-actions[bot]"
git config user.email "41898282+github-actions[bot]@users.noreply.github.com"
# `[skip ci]` skips every push workflow for this commit, Beta included: CI, Deploy, the public
# export and Cloud tests run with the next merge, which contains it.
git commit -qam "Release $next [skip ci]"
base=$(git rev-parse HEAD^)

if git push -q "$remote" "HEAD:refs/heads/$branch"; then
  echo "release=$next" >> "$GITHUB_OUTPUT"
  exit 0
fi

branch_head=$(git ls-remote "$remote" "refs/heads/$branch" | cut -f1)
if [ -z "$branch_head" ] || [ "$branch_head" = "$base" ]; then
  echo "::error::Pushing Release $next to $branch was refused, and $branch is still at $base."
  exit 1
fi
echo "::notice::$branch moved from $base to $branch_head after this run read it, so Release $next was not pushed. The push that moved the branch started a Beta run, which decides again."
