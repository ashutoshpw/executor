import type { Surface } from "../contracts/feature.ts";
import type { BehaviorId, Blocked } from "../contracts/journey.ts";

const notYetProven =
  "not yet proven: a fork-only feature whose e2e/ scenario was retired on 2026-12-09 when the fork adopted upstream's journeys; no journey or surface test covers it yet, and porting one is pending (see notes/fork-delta.md, Coverage to port)";

const on = (
  surfaces: ReadonlyArray<Surface>,
  behaviors: ReadonlyArray<BehaviorId>,
): ReadonlyArray<Blocked> =>
  surfaces.flatMap((surface) =>
    behaviors.map((behavior) => ({ behavior, surface, seam: notYetProven })),
  );

const noRecords =
  "map and product disagree: the map says an agent's calls appear in Tasks and Usage (and an unavailable store is a separate behavior of the web surfaces), but no hosted product in this fork keeps tool call records now. Cloud provides no UsageStore at all: its task insights settings answer available: false (recorded in fork-insights.settings-cloud) and GET /tasks and GET /usage answer available: false with nothing counted. Self-host provides one only as a DuckDB file opened with a native addon (apps/hosted/self-host/src/implementation/usage-store.ts), which a workerd runtime (where upstream's self-host now runs the product) cannot load, so by the code the store comes up undefined and the same answers follow; the running self-host image confirms it, logging Usage records are unavailable (No such module @w3devx/duckdb-node-api) at start. Unblock by giving the hosted products a store that runs there (and, for the recorded calls to be read at once, one that flushes before it answers: DuckDB's buffer is written once a second, and no journey may wait or poll for that)";

const storeNotWired =
  "product defect: the usage and task records store is not wired on the hosted products, so the dashboard's Tasks and Home pages cannot show what the map describes. On Cloud and on self-host, GET /tasks and GET /usage answer available: false, Tasks says task insights are not available on this deployment and Home says usage insights are not available, so no task, tool call or total can be listed, opened, masked or counted. Insights will be made functional in a later change; record these journeys then, and do not record the unavailable pages as expected behavior";

const insightsFormDisabled =
  "product defect: the Task insights tab of organization settings shows This deployment keeps no tool call records, so nothing is recorded and leaves its fields and Save disabled on Cloud and on self-host, because the usage and task records store is not wired on the hosted products (the API still saves and refuses the same settings, recorded in fork-insights.settings-cloud, fork-insights.settings-self-host, fork-insights.mask-limits-cloud and fork-insights.mask-limits-self-host). The web tab cannot be saved, so Saved and the refusal of too many or too long names cannot be shown. Unblock when the store is wired and the tab is enabled";

const savedForgotten =
  "product defect: choosing a lifetime and Save stores it (a reload shows 36 hours, and GET /blob-settings answers it), but the Saved confirmation the map names never shows. BlobSettingsForm in apps/hosted/web/src/implementation/components/organization-blob-settings.tsx is keyed on the saved ttlSeconds, and the mutation updates the cached settings (acknowledge) before its promise resolves, so the form remounts with its saved state cleared and Save disabled before setSaved(true) can show. Unblock by keeping the confirmation across the remount";

const downloadNeverSettles =
  "product defect: after Download is chosen the Files page never settles again. The page runs the download through leaveDocument (packages/ui/src/implementation/hooks/settle.ts), which marks the document as settling until it unloads, while a download link answers an attachment and the document stays, so html[data-settling] stays above 0 and no later step or checkpoint can run. Unblock by not marking the document as leaving when the link only downloads";

const noUpstreamRegistry =
  "harness cannot reach it: the proof is a listing that exists only in the upstream registry and is not in the self-host server's own public registry, so a journey must make the upstream serve one. Self-host reads its upstream from EXECUTOR_REGISTRY_URL (apps/hosted/self-host/src/implementation/executor-services.ts), by default the public Executor registry, and journeys have no network beyond loopback: the container's lookup fails with a name-resolution error (logged as The upstream app catalog could not be checked for this name), so no upstream listing can exist. The lab has no stand-in for an upstream registry (lab/README.md lists the catalog feed for Local, an npm registry and OAuth providers), and the harness hands a self-host instance no EXECUTOR_REGISTRY_URL. Unblock with a registry stand-in the harness points a self-host instance at; the registry's own answers are already recorded in fork-catalog-skills.public-registry and fork-catalog-skills.unknown-listing";

const filesNeverExpired =
  "harness cannot reach it: the behavior has two halves, a handle that names no file (404 BlobNotFound on the download, 404 FileNotFound on a link; fork-files.transfer-local, fork-files.transfer-cloud and fork-files.transfer-self-host assert it) and a file whose lifetime has ended (410 BlobExpired, 410 FileExpired). The second cannot be set up through a public surface: a handle lives a week by default and an organization may shorten that to one hour at the least, no journey may wait or poll, and the clock control (lab/src/implementation/controlled-clock.ts) exists only for in-process tests. Moving a stored expiry into the past with the server stopped was tried on Local: after the restart the same request answered 404 instead of 410, so the server had already dropped the file, which is not the expired answer either. Unblock with a way to age a file that leaves it expired and unremoved (a clock the journey controls, or a host setting that stretches the removal delay)";

const cliHasNoTerminal =
  "harness cannot reach it: executor files get refuses to write bytes to stdout only when process.stdout.isTTY, and the CLI driver (lab/src/implementation/cli.ts) runs every command with piped stdout and stdin ignored, so a command never sees a terminal and fork-files.cli-put prints the bytes instead (the refusal's exit 1 cannot happen). Unblock with a CLI driver option that runs a command on a pseudo-terminal";

const insightsBlocked = (
  surfaces: ReadonlyArray<Surface>,
  behaviors: ReadonlyArray<BehaviorId>,
  seam: string = noRecords,
): ReadonlyArray<Blocked> =>
  surfaces.flatMap((surface) => behaviors.map((behavior) => ({ behavior, surface, seam })));

const hostedWeb = ["cloud-web", "self-host-web"] as const;

export const forkBlocked: ReadonlyArray<Blocked> = [
  ...insightsBlocked(hostedWeb, ["apps.fork-files/download"], downloadNeverSettles),
  ...insightsBlocked(hostedWeb, ["apps.fork-files/lifetime"], savedForgotten),
  ...insightsBlocked(
    ["local-api", "cloud-api", "self-host-api"],
    ["apps.fork-files/api-unknown-file"],
    filesNeverExpired,
  ),
  ...insightsBlocked(["cli"], ["apps.fork-files/cli-get-terminal"], cliHasNoTerminal),
  ...insightsBlocked(
    hostedWeb,
    [
      "activity.fork-task-insights/list",
      "activity.fork-task-insights/without-task-id",
      "activity.fork-task-insights/detail",
      "activity.fork-task-insights/masked",
      "activity.fork-task-insights/linked-files",
      "activity.fork-task-insights/unavailable",
      "activity.fork-task-insights/recording-off-deletes",
    ],
    storeNotWired,
  ),
  ...insightsBlocked(
    hostedWeb,
    [
      "activity.fork-task-insights/recording-settings",
      "activity.fork-task-insights/invalid-masked-names",
    ],
    insightsFormDisabled,
  ),
  ...insightsBlocked(
    ["cloud-api", "self-host-api"],
    ["activity.fork-task-insights/masked", "activity.fork-task-insights/api-list"],
  ),
  ...insightsBlocked(["mcp"], ["activity.fork-task-insights/mcp-task-id"]),
  ...insightsBlocked(
    hostedWeb,
    [
      "activity.fork-usage-insights/overview",
      "activity.fork-usage-insights/members-see-own",
      "activity.fork-usage-insights/empty",
      "activity.fork-usage-insights/unavailable",
    ],
    storeNotWired,
  ),
  ...insightsBlocked(
    ["cloud-api", "self-host-api"],
    ["activity.fork-usage-insights/members-see-own", "activity.fork-usage-insights/api-usage"],
  ),
  ...insightsBlocked(
    ["self-host-api"],
    ["publishing.fork-own-catalog/own-listings-only"],
    noUpstreamRegistry,
  ),
  ...on(["local-api"], ["publishing.fork-own-catalog/layered-catalog"]),
  ...on(
    ["cli"],
    ["sign-in.fork-apps-login/code-approved-in-browser", "sign-in.fork-apps-login/invalid-host"],
  ),
];
