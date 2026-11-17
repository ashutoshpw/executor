#!/usr/bin/env bash
# Read-only worktree check. Fetches remote refs but never changes the worktree or branch.
set -euo pipefail

mode="${1:---default}"
if [[ "$mode" == "--help" ]]; then
  printf 'Usage: bash scripts/workspace-check.sh [--default|--task]\n'
  printf 'Check a clean default-branch checkout or a registered task worktree.\n'
  printf 'Set EXECUTOR_WORKSPACE_BASE=remote/branch for a task based on another remote branch.\n'
  exit 0
fi
if [[ $# -gt 1 || ( "$mode" != "--default" && "$mode" != "--task" ) ]]; then
  printf 'Expected --default or --task.\n' >&2
  exit 2
fi

checkout_root="$(git rev-parse --show-toplevel)"
cd "$checkout_root"
if ! git fetch --quiet origin; then
  printf 'Cannot verify the current default branch: fetching origin failed.\n' >&2
  exit 1
fi
if ! git remote set-head origin --auto >/dev/null 2>&1; then
  printf 'Cannot identify the default branch for origin. Verify that origin advertises its default branch.\n' >&2
  exit 1
fi
default_ref="$(git symbolic-ref --quiet --short refs/remotes/origin/HEAD || true)"
if [[ -z "$default_ref" || "$default_ref" != origin/* ]]; then
  printf 'Cannot identify the default branch for origin. Verify the origin remote configuration.\n' >&2
  exit 1
fi
default_branch="${default_ref#origin/}"
base_ref="$default_ref"
if [[ "$mode" == "--task" ]]; then
  base_ref="${EXECUTOR_WORKSPACE_BASE:-$default_ref}"
fi
base_remote="${base_ref%%/*}"
if [[ "$base_remote" != "origin" ]] && ! git fetch --quiet "$base_remote"; then
  printf 'Cannot verify workspace base %s: fetching %s failed.\n' "$base_ref" "$base_remote" >&2
  exit 1
fi
if ! git rev-parse --verify "${base_ref}^{commit}" >/dev/null 2>&1; then
  printf 'Workspace base %s is not available locally.\n' "$base_ref" >&2
  exit 1
fi

branch="$(git symbolic-ref --quiet --short HEAD || true)"
read -r ahead behind < <(git rev-list --left-right --count "HEAD...$base_ref")
status="$(git status --porcelain=v1 --untracked-files=all)"
git_dir="$(git rev-parse --absolute-git-dir)"
common_dir="$(cd "$(git rev-parse --git-common-dir)" && pwd -P)"
primary_root="$(git worktree list --porcelain | awk '$1 == "worktree" { sub(/^worktree /, ""); print; exit }')"
registered=0
while IFS= read -r record; do
  if [[ "$record" == "worktree $checkout_root" ]]; then registered=1; break; fi
done < <(git worktree list --porcelain)

failed=0
tracking="$(git rev-parse --abbrev-ref --symbolic-full-name '@{upstream}' 2>/dev/null || true)"
printf 'Checkout: %s\nPrimary checkout: %s\nBranch: %s\nTracking: %s\nDefault branch: %s\nCompared with %s: %s ahead, %s behind\n' \
  "$checkout_root" "$primary_root" "${branch:-detached HEAD}" "${tracking:-none}" "$default_branch" "$base_ref" "$ahead" "$behind"

if [[ "$registered" != 1 ]]; then
  printf '\nThis path is not a registered Git worktree.\n'
  failed=1
fi
if [[ -n "$status" ]]; then
  printf '\nUncommitted work must be assigned to a task before continuing:\n%s\n' "$status"
  failed=1
fi
if [[ "$mode" == "--default" ]]; then
  if [[ "$checkout_root" != "$primary_root" || "$branch" != "$default_branch" ]]; then
    printf '\nUse the primary checkout on the origin default branch (%s).\n' "$default_branch"
    failed=1
  fi
  if [[ "$ahead" != 0 || "$behind" != 0 ]]; then
    printf '\nThe default branch must match %s. Preserve local commits; only fast-forward a clean checkout.\n' "$base_ref"
    failed=1
  fi
else
  if [[ "$git_dir" == "$common_dir" ]]; then
    printf '\nTask work needs a separate registered worktree, not the primary checkout.\n'
    failed=1
  fi
  if [[ -z "$branch" || "$branch" == "$default_branch" ]]; then
    printf '\nTask work needs its own named branch.\n'
    failed=1
  fi
  if [[ -z "$tracking" ]]; then
    printf '\nTask branch must report its configured upstream; preserve the branch and configure tracking deliberately.\n'
    failed=1
  fi
  if [[ "$behind" != 0 ]]; then
    printf '\nIntegrate %s into this task branch before continuing.\n' "$base_ref"
    failed=1
  fi
fi
if [[ "$failed" == 0 ]]; then printf '\nWorkspace check passed.\n'; fi
exit "$failed"
