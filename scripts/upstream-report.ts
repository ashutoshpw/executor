// Reports how far this fork's default branch is from upstream and which files a
// merge would conflict on, without touching the worktree or the index.
//
//   bun run upstream:report            fetches upstream, compares origin/v2
//   bun run upstream:report --no-fetch compares the refs already fetched
//   bun run upstream:report --json     prints the report as JSON
//
// Exit codes: 0 report printed, 2 the remotes or refs are missing.
import { execFileSync } from "node:child_process";

const upstreamRemote = process.env.EXECUTOR_UPSTREAM_REMOTE ?? "upstream";
const upstreamRef = `${upstreamRemote}/${process.env.EXECUTOR_UPSTREAM_BRANCH ?? "v2"}`;
const forkRef = process.env.EXECUTOR_FORK_REF ?? "origin/v2";
const json = process.argv.includes("--json");

const git = (...args: ReadonlyArray<string>) =>
  execFileSync("git", args, { encoding: "utf8", maxBuffer: 1024 * 1024 * 1024 }).trim();

const fail = (message: string): never => {
  process.stderr.write(`${message}\n`);
  process.exit(2);
};

const remotes = git("remote").split("\n");
if (!remotes.includes(upstreamRemote))
  fail(
    `No "${upstreamRemote}" remote. Add it with: git remote add ${upstreamRemote} https://github.com/UsefulSoftwareCo/executor.git`,
  );

if (!process.argv.includes("--no-fetch")) {
  git("fetch", "--quiet", upstreamRemote);
  git("fetch", "--quiet", forkRef.split("/")[0] ?? "origin");
}

for (const ref of [upstreamRef, forkRef])
  try {
    git("rev-parse", "--verify", "--quiet", `${ref}^{commit}`);
  } catch {
    fail(`Missing ref ${ref}; fetch it first.`);
  }

const base = git("merge-base", forkRef, upstreamRef);
const [ahead = "0", behind = "0"] = git(
  "rev-list",
  "--left-right",
  "--count",
  `${forkRef}...${upstreamRef}`,
).split(/\s+/u);
const newest = git("log", "-1", "--format=%cs %h %s", upstreamRef);
// Upstream tags releases on its private repository, so the tags are not on the
// exported branch; list the ones created after the fork's last sync instead.
const baseTime = Number(git("log", "-1", "--format=%ct", base));
const upstreamTags = git(
  "for-each-ref",
  "--sort=creatordate",
  "--format=%(creatordate:unix) %(refname:short)",
  "refs/tags/executor@*",
)
  .split("\n")
  .filter((line) => line !== "" && Number(line.split(" ")[0]) > baseTime)
  .map((line) => line.split(" ")[1] ?? "");

// The three-tree form works on every Git version this repository supports; it
// prints each path both sides changed, with conflict markers for the hunks Git
// cannot merge on its own.
const tree = git("merge-tree", base, forkRef, upstreamRef);
const conflicted = new Set<string>();
const changedOnBoth = new Set<string>();
let section: { both: boolean; path?: string } = { both: false };
for (const line of tree.split("\n")) {
  if (/^(changed in both|added in both)$/u.test(line)) section = { both: true };
  else if (/^(added in|removed in|changed in) /u.test(line)) section = { both: false };
  else if (section.both && /^ {2}(our|their) {2}/u.test(line)) {
    section.path = line.split(/\s+/u).at(-1);
    if (section.path !== undefined) changedOnBoth.add(section.path);
  } else if (section.path !== undefined && line.startsWith("+<<<<<<< "))
    conflicted.add(section.path);
}
const deletedUpstream = git(
  "diff",
  "--no-renames",
  "--name-only",
  "--diff-filter=D",
  base,
  upstreamRef,
)
  .split("\n")
  .filter((path) => path !== "");
const changedInFork = new Set(
  git("diff", "--no-renames", "--name-only", base, forkRef)
    .split("\n")
    .filter((path) => path !== ""),
);
const modifyDelete = deletedUpstream.filter((path) => changedInFork.has(path));

const report = {
  fork: forkRef,
  upstream: upstreamRef,
  base: git("log", "-1", "--format=%cs %h", base),
  ahead: Number(ahead),
  behind: Number(behind),
  newestUpstream: newest,
  newUpstreamReleases: upstreamTags,
  conflicts: [...conflicted].sort(),
  modifyDelete: modifyDelete.sort(),
  changedOnBothCleanly: changedOnBoth.size - conflicted.size,
};

if (json) process.stdout.write(`${JSON.stringify(report, null, 2)}\n`);
else {
  const lines = [
    `${report.fork} vs ${report.upstream} (base ${report.base})`,
    `  ${report.ahead} ahead, ${report.behind} behind; newest upstream: ${report.newestUpstream}`,
    `  upstream releases since the last sync: ${report.newUpstreamReleases.join(", ") || "none"}`,
    `  a merge would conflict in ${report.conflicts.length} file(s), delete ${report.modifyDelete.length} fork-changed file(s), and merge ${report.changedOnBothCleanly} more cleanly`,
    ...report.conflicts.map((path) => `    conflict      ${path}`),
    ...report.modifyDelete.map((path) => `    modify/delete ${path}`),
  ];
  process.stdout.write(`${lines.join("\n")}\n`);
}
