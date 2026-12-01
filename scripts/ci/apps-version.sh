#!/usr/bin/env bash
# Upstream CI and `bun run pr:check` (scripts/pr-check.ts) share these `apps-version` checks.
#
#   scripts/ci/apps-version.sh <step> <default checkout> <lock base checkout>
#
# <default checkout> is origin's default branch as the pull request is compared with (CI: the pull
# request's base, or the default branch itself for an upper stack layer). <lock base checkout> is
# where the pull request meets the default branch. Steps, in the order the job runs them:
#
#   base-build  install and build the apps package in <default checkout>
#   lockfile    require bun.lock to record this tree's package.json changes (scripts/check-lockfile.ts)
#   bump        require a version bump for an apps change (scripts/releases/apps-bumped.ts)
#   protocols   check the live host protocol against the default branch (scripts/check-app-protocols.ts)
#   all         every step above
set -euo pipefail

step=${1:?usage: apps-version.sh <step> <default checkout> <lock base checkout>}
default=${2:?usage: apps-version.sh <step> <default checkout> <lock base checkout>}
lock_base=${3:?usage: apps-version.sh <step> <default checkout> <lock base checkout>}

base_build() {
  (cd "$default" && bun install --frozen-lockfile && bun run apps:build)
}

lockfile() {
  node scripts/check-lockfile.ts --base "$lock_base"
}

# Compared with the default branch's tip. When this build differs and its version is not above that
# branch's, the check exits 3: an upper stack layer behind the default branch differs without
# touching apps, so it builds where the pull request meets the default branch and asks again.
bump() {
  bun run apps:build
  local status=0
  node scripts/releases/apps-bumped.ts "$default/packages/apps/dist" || status=$?
  if [ "$status" -eq 3 ]; then
    (cd "$lock_base" && bun install --frozen-lockfile && bun run apps:build)
    node scripts/releases/apps-bumped.ts "$default/packages/apps/dist" "$lock_base/packages/apps/dist"
  elif [ "$status" -ne 0 ]; then
    return "$status"
  fi
}

# The same protocol number must still accept everything it accepted at the base.
protocols() {
  bun run apps:protocols --base "$default/packages/apps/protocols"
}

case "$step" in
  base-build) base_build ;;
  lockfile) lockfile ;;
  bump) bump ;;
  protocols) protocols ;;
  all) base_build && lockfile && bump && protocols ;;
  *)
    echo "Unknown step $step" >&2
    exit 2
    ;;
esac
