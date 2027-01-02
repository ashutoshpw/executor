import type { BehaviorId, Journey } from "../contracts/journey.ts";

const productName = { cloud: "Cloud", "self-host": "self-host" } as const;

const onBothApis = <
  const Name extends string,
  const P extends readonly [BehaviorId, ...BehaviorId[]],
>(spec: {
  readonly name: Name;
  readonly title: (product: string) => string;
  readonly proves: P;
}) => {
  const make = <const I extends "cloud" | "self-host">(instance: I) =>
    ({
      id: `fork-memory.${spec.name}-${instance}`,
      feature: "activity.fork-memory",
      surface: `${instance}-api`,
      title: spec.title(productName[instance]),
      instance,
      person: "signed-in",
      proves: spec.proves,
      checkpoints: [],
    }) as const satisfies Journey;
  return { cloud: make("cloud"), selfHost: make("self-host") } as const;
};

export const personal = onBothApis({
  name: "personal",
  title: (product) =>
    `The ${product} API saves a person's memory, finds it by any word, corrects it, refuses a change made from an outdated version, lists what it said before, and deletes it with its history`,
  proves: [
    "activity.fork-memory/save-and-find",
    "activity.fork-memory/correct-and-look-back",
    "activity.fork-memory/outdated-change",
    "activity.fork-memory/delete",
  ],
});

export const otherPeople = onBothApis({
  name: "private",
  title: (product) =>
    `On ${product}, neither a member nor the organization's owner can find, read, change or delete the other's memories, even with the memory's ID`,
  proves: ["activity.fork-memory/private-to-person"],
});

export const otherAgents = onBothApis({
  name: "per-agent",
  title: (product) =>
    `On ${product}, an agent's private note is found under that agent's name in any spelling, and not under another agent's name or none, while the person sees it in the dashboard`,
  proves: ["activity.fork-memory/private-to-agent"],
});

export const secondOrganization = onBothApis({
  name: "elsewhere",
  title: (product) =>
    `On ${product}, a person's memory is found in their second organization too, and one limited to the first organization is not`,
  proves: ["activity.fork-memory/follows-person"],
});

export const organization = onBothApis({
  name: "shared",
  title: (product) =>
    `On ${product}, organization memory refuses saves until an owner turns it on in the dashboard, holds what agents and members save until the owner approves it, and hides everything while it is off without losing it`,
  proves: [
    "activity.fork-memory/organization-off",
    "activity.fork-memory/organization-review",
    "activity.fork-memory/organization-off-keeps",
  ],
});

export const topics = onBothApis({
  name: "topics",
  title: (product) =>
    `The ${product} API files memories under one topic in any spelling, lists and opens it, and keeps the topic in each version when one moves out`,
  proves: ["activity.fork-memory/topics"],
});

export const brief = onBothApis({
  name: "brief",
  title: (product) =>
    `The ${product} API's starting brief holds general preferences, the profile, the topics and how many other memories there are, and says when a part has more`,
  proves: ["activity.fork-memory/brief"],
});

export const briefReach = onBothApis({
  name: "brief-reach",
  title: (product) =>
    `On ${product}, neither the starting brief nor the topics name or count what belongs to another person, another agent or another organization, waits for approval, or is turned off`,
  proves: ["activity.fork-memory/brief-reach"],
});

export const checks = onBothApis({
  name: "checks",
  title: (product) =>
    `The ${product} API marks a memory whose check date has passed in search, the brief and the export, lists those oldest date first, and stops once it gets a later date`,
  proves: ["activity.fork-memory/needs-checking"],
});

export const similar = onBothApis({
  name: "similar",
  title: (product) =>
    `The ${product} API saves a memory and answers with the earlier one that says nearly the same, which can then be corrected`,
  proves: ["activity.fork-memory/similar"],
});

export const similarReach = onBothApis({
  name: "similar-to",
  title: (product) =>
    `On ${product}, saving the same text as a memory of another person, agent, scope or organization, or as another member's suggestion, answers with no similar memory`,
  proves: ["activity.fork-memory/similar-reach"],
});

export const secrets = onBothApis({
  name: "secrets",
  title: (product) =>
    `The ${product} API refuses to save a memory with a key, a token or a password in a URL, and to change a memory into one`,
  proves: ["activity.fork-memory/no-secrets"],
});

const agentOn = <const I extends "cloud" | "self-host">(instance: I) =>
  ({
    id: `fork-memory.agent-${instance}`,
    feature: "activity.fork-memory",
    surface: "mcp",
    title: `On ${productName[instance]}, an agent saves a memory with the Executor app's tools, finds it in a later call and in the starting brief, and the owner's Tasks shows the calls without the text`,
    instance,
    person: "signed-in",
    ...(instance === "self-host" ? { npmRegistry: "stand-in" as const } : {}),
    proves: [
      "activity.fork-memory/agent-remembers",
      "activity.fork-memory/agent-brief",
      "activity.fork-memory/not-in-tasks",
    ],
    checkpoints: [],
  }) as const satisfies Journey;

export const agent = { cloud: agentOn("cloud"), selfHost: agentOn("self-host") } as const;
