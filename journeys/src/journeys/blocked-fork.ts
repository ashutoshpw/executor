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

const hostedWeb = ["cloud-web", "self-host-web"] as const;
const hostedApi = ["cloud-api", "self-host-api"] as const;
const everyApi = ["local-api", "cloud-api", "self-host-api"] as const;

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
  ...on(hostedApi, ["apps.fork-files/lifetime-out-of-range", "apps.fork-files/api-manage"]),
  ...on(everyApi, [
    "apps.fork-files/api-upload",
    "apps.fork-files/api-download",
    "apps.fork-files/api-links",
    "apps.fork-files/api-unknown-file",
  ]),
  ...on(
    ["cli"],
    ["apps.fork-files/cli-put", "apps.fork-files/cli-get", "apps.fork-files/cli-get-terminal"],
  ),
  ...on(["mcp"], ["apps.fork-files/mcp-resource"]),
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
  ...on(hostedApi, [
    "activity.fork-task-insights/masked",
    "activity.fork-task-insights/invalid-masked-names",
    "activity.fork-task-insights/api-list",
    "activity.fork-task-insights/api-settings",
  ]),
  ...on(["mcp"], ["activity.fork-task-insights/mcp-task-id"]),
  ...on(hostedWeb, [
    "activity.fork-usage-insights/overview",
    "activity.fork-usage-insights/members-see-own",
    "activity.fork-usage-insights/empty",
    "activity.fork-usage-insights/unavailable",
  ]),
  ...on(hostedApi, [
    "activity.fork-usage-insights/members-see-own",
    "activity.fork-usage-insights/api-usage",
  ]),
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
    [
      "sign-in.fork-apps-login/code-approved-in-browser",
      "sign-in.fork-apps-login/invalid-host",
      "skills.fork-apps-skills/list-skills",
      "skills.fork-apps-skills/read-skill",
      "skills.fork-apps-skills/unknown-skill",
    ],
  ),
];
