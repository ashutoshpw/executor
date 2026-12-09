import type { FeatureId } from "../contracts/feature.ts";
import type { BehaviorId, Journey } from "../contracts/journey.ts";

export const settingsCloud = {
  id: "fork-insights.settings-cloud",
  feature: "activity.fork-task-insights",
  surface: "cloud-api",
  title:
    "Cloud's API reads the task insights settings, saves new ones with names to mask trimmed and deduplicated, and reads the saved values back",
  instance: "cloud",
  person: "signed-in",
  proves: ["activity.fork-task-insights/api-settings"],
  checkpoints: [],
} as const satisfies Journey;

export const maskedNamesCloud = {
  id: "fork-insights.mask-limits-cloud",
  feature: "activity.fork-task-insights",
  surface: "cloud-api",
  title:
    "Cloud's API refuses more than 50 names to mask and a name longer than 64 characters, leaving the saved settings as they were",
  instance: "cloud",
  person: "signed-in",
  proves: ["activity.fork-task-insights/invalid-masked-names"],
  checkpoints: [],
} as const satisfies Journey;

export const settingsSelfHost = {
  id: "fork-insights.settings-self-host",
  feature: "activity.fork-task-insights",
  surface: "self-host-api",
  title:
    "Self-host's API reads the task insights settings, saves new ones with names to mask trimmed and deduplicated, and reads the saved values back",
  instance: "self-host",
  person: "signed-in",
  proves: ["activity.fork-task-insights/api-settings"],
  checkpoints: [],
} as const satisfies Journey;

export const maskedNamesSelfHost = {
  id: "fork-insights.mask-limits-self-host",
  feature: "activity.fork-task-insights",
  surface: "self-host-api",
  title:
    "Self-host's API refuses more than 50 names to mask and a name longer than 64 characters, leaving the saved settings as they were",
  instance: "self-host",
  person: "signed-in",
  proves: ["activity.fork-task-insights/invalid-masked-names"],
  checkpoints: [],
} as const satisfies Journey;

const apiPair = <const P extends readonly [BehaviorId, ...BehaviorId[]]>(spec: {
  readonly name: string;
  readonly feature: FeatureId;
  readonly title: (product: string) => string;
  readonly proves: P;
}) =>
  ({
    cloud: {
      id: `fork-insights.${spec.name}-cloud`,
      feature: spec.feature,
      surface: "cloud-api",
      title: spec.title("Cloud"),
      instance: "cloud",
      person: "signed-in",
      proves: spec.proves,
      checkpoints: [],
    },
    selfHost: {
      id: `fork-insights.${spec.name}-self-host`,
      feature: spec.feature,
      surface: "self-host-api",
      title: spec.title("Self-host"),
      instance: "self-host",
      person: "signed-in",
      npmRegistry: "stand-in",
      proves: spec.proves,
      checkpoints: [],
    },
  }) as const satisfies Record<string, Journey>;

export const tasksApi = apiPair({
  name: "tasks",
  feature: "activity.fork-task-insights",
  title: (product) =>
    `${product}'s API lists the calls an agent made under one task ID as one task, and the task's detail lists those calls with the password and the organization's extra name to mask hidden`,
  proves: ["activity.fork-task-insights/api-list", "activity.fork-task-insights/masked"],
});

export const usageApi = apiPair({
  name: "usage",
  feature: "activity.fork-usage-insights",
  title: (product) =>
    `${product}'s API counts nothing before an agent calls a tool, then counts the agent's calls, its app and the agent`,
  proves: ["activity.fork-usage-insights/api-usage"],
});

export const ownUsageApi = apiPair({
  name: "own-usage",
  feature: "activity.fork-usage-insights",
  title: (product) =>
    `${product}'s API answers a member who is not an administrator with their own usage only, so the owner's agent calls are not counted for them`,
  proves: ["activity.fork-usage-insights/members-see-own"],
});

const mcpOn = <I extends "cloud" | "self-host">(instance: I) =>
  ({
    id: `fork-insights.mcp-task-${instance}`,
    feature: "activity.fork-task-insights",
    surface: "mcp",
    title: `On ${instance === "cloud" ? "Cloud" : "self-host"}, an agent that sends the same task ID with each call and execute gets that ID and a run ID back, and the calls are listed as one task under that ID`,
    instance,
    person: "signed-in",
    ...(instance === "self-host" ? { npmRegistry: "stand-in" as const } : {}),
    proves: ["activity.fork-task-insights/mcp-task-id"],
    checkpoints: [],
  }) as const satisfies Journey;

export const mcpTaskCloud = mcpOn("cloud");
export const mcpTaskSelfHost = mcpOn("self-host");
