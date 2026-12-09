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

const selfHostImage =
  "harness cannot reach it on the machine this was written on: the self-host image builds and starts (the product answers its own health probe and first-run setup from inside its Docker network), but this host's firewall drops traffic from the host to Docker bridge addresses (an OUTPUT DROP for 172.16.0.0/12 ahead of the Docker rules), so the lab's proxy cannot reach the container and every self-host journey fails at first-run setup with a transport error. Unblock on a host that can reach its containers; then this behavior is proven the way fork-insights.settings-cloud and fork-insights.masked-names-cloud prove it on Cloud";

const filesNeverExpired =
  "harness cannot reach it: the behavior has two halves, a handle that names no file (404 BlobNotFound on the download, 404 FileNotFound on a link; fork-files.transfer-local and fork-files.transfer-cloud assert it) and a file whose lifetime has ended (410 BlobExpired, 410 FileExpired). The second cannot be set up through a public surface: a handle lives a week by default and an organization may shorten that to one hour at the least, no journey may wait or poll, and the clock control (lab/src/implementation/controlled-clock.ts) exists only for in-process tests. Moving a stored expiry into the past with the server stopped was tried on Local: after the restart the same request answered 404 instead of 410, so the server had already dropped the file, which is not the expired answer either. Unblock with a way to age a file that leaves it expired and unremoved (a clock the journey controls, or a host setting that stretches the removal delay)";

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
  ...on(hostedWeb, [
    "apps.fork-files/list",
    "apps.fork-files/filter-by-app",
    "apps.fork-files/preview",
    "apps.fork-files/download",
    "apps.fork-files/delete",
    "apps.fork-files/delete-needs-manage",
    "apps.fork-files/missing-file",
    "apps.fork-files/lifetime",
    "apps.fork-files/lifetime-admins-only",
    "apps.fork-files/lifetime-out-of-range",
  ]),
  ...insightsBlocked(
    ["self-host-api"],
    [
      "apps.fork-files/lifetime-out-of-range",
      "apps.fork-files/api-manage",
      "apps.fork-files/api-upload",
      "apps.fork-files/api-download",
      "apps.fork-files/api-links",
    ],
    selfHostImage,
  ),
  ...insightsBlocked(
    ["local-api", "cloud-api", "self-host-api"],
    ["apps.fork-files/api-unknown-file"],
    filesNeverExpired,
  ),
  ...insightsBlocked(["cli"], ["apps.fork-files/cli-get-terminal"], cliHasNoTerminal),
  ...on(hostedWeb, [
    "activity.fork-task-insights/list",
    "activity.fork-task-insights/without-task-id",
    "activity.fork-task-insights/detail",
    "activity.fork-task-insights/masked",
    "activity.fork-task-insights/linked-files",
    "activity.fork-task-insights/members-refused",
    "activity.fork-task-insights/unavailable",
    "activity.fork-task-insights/recording-settings",
    "activity.fork-task-insights/recording-off-deletes",
    "activity.fork-task-insights/invalid-masked-names",
  ]),
  ...insightsBlocked(
    ["cloud-api", "self-host-api"],
    ["activity.fork-task-insights/masked", "activity.fork-task-insights/api-list"],
  ),
  ...insightsBlocked(
    ["self-host-api"],
    [
      "activity.fork-task-insights/api-settings",
      "activity.fork-task-insights/invalid-masked-names",
    ],
    selfHostImage,
  ),
  ...insightsBlocked(["mcp"], ["activity.fork-task-insights/mcp-task-id"]),
  ...on(hostedWeb, [
    "activity.fork-usage-insights/overview",
    "activity.fork-usage-insights/members-see-own",
    "activity.fork-usage-insights/empty",
    "activity.fork-usage-insights/unavailable",
  ]),
  ...insightsBlocked(
    ["cloud-api", "self-host-api"],
    ["activity.fork-usage-insights/members-see-own", "activity.fork-usage-insights/api-usage"],
  ),
  ...on(
    ["self-host-api"],
    [
      "publishing.fork-own-catalog/public-registry",
      "publishing.fork-own-catalog/own-listings-only",
      "publishing.fork-own-catalog/unknown-listing",
    ],
  ),
  ...on(["local-api"], ["publishing.fork-own-catalog/layered-catalog"]),
  ...on(
    ["cli"],
    ["sign-in.fork-apps-login/code-approved-in-browser", "sign-in.fork-apps-login/invalid-host"],
  ),
];
