export const exportStrippedPaths: ReadonlyArray<string> = [
  "notes/coding-style.md",
  "scripts/export-public.sh",
  "scripts/export-public.exclude",
  "apps/hosted/README.md",
  ".github/workflows/release-pipeline.yml",
  ".github/workflows/cloud-deploy.yml",
  ".github/actions/apps-publish",
];

export const exportOnlyChecks: Readonly<Record<string, string>> = {
  "exported-words": "reads scripts/export-public.*, which the public export strips",
  "public-export": "reads scripts/export-public.exclude, which the public export strips",
  "release-environments": "reads .github/workflows, which this fork does not track",
  "release-images": "reads .github/workflows/release-pipeline.yml, which this fork does not track",
};

export const forkRecordDirectories: ReadonlyArray<string> = [".agents/tasks/"];
