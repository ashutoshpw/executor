import type { BehaviorId, Journey } from "../contracts/journey.ts";

const api = <
  const Name extends string,
  const P extends readonly [BehaviorId, ...BehaviorId[]],
>(spec: {
  readonly name: Name;
  readonly title: string;
  readonly proves: P;
}) =>
  ({
    id: `fork-memory.${spec.name}-cloud`,
    feature: "activity.fork-memory",
    surface: "cloud-api",
    title: spec.title,
    instance: "cloud",
    person: "signed-in",
    proves: spec.proves,
    checkpoints: [],
  }) as const satisfies Journey;

export const personal = api({
  name: "personal",
  title:
    "Cloud's API saves a person's memory, finds it by any word, corrects it, refuses a change made from an outdated version, lists what it said before, and deletes it with its history",
  proves: [
    "activity.fork-memory/save-and-find",
    "activity.fork-memory/correct-and-look-back",
    "activity.fork-memory/outdated-change",
    "activity.fork-memory/delete",
  ],
});

export const otherPeople = api({
  name: "other-people",
  title:
    "On Cloud, neither a member nor the organization's owner can find, read, change or delete the other's memories, even with the memory's ID",
  proves: ["activity.fork-memory/private-to-person"],
});

export const otherAgents = api({
  name: "other-agents",
  title:
    "On Cloud, an agent's private note is found under that agent's name in any spelling, and not under another agent's name or none, while the person sees it in the dashboard",
  proves: ["activity.fork-memory/private-to-agent"],
});

export const secondOrganization = api({
  name: "elsewhere",
  title:
    "On Cloud, a person's memory is found in their second organization too, and one limited to the first organization is not",
  proves: ["activity.fork-memory/follows-person"],
});

export const organization = api({
  name: "organization",
  title:
    "On Cloud, organization memory refuses saves until an owner turns it on in the dashboard, holds what agents and members save until the owner approves it, and hides everything while it is off without losing it",
  proves: [
    "activity.fork-memory/organization-off",
    "activity.fork-memory/organization-review",
    "activity.fork-memory/organization-off-keeps",
  ],
});

export const secrets = api({
  name: "secrets",
  title:
    "Cloud's API refuses to save a memory with a key, a token or a password in a URL, and to change a memory into one",
  proves: ["activity.fork-memory/no-secrets"],
});

export const agent = {
  id: "fork-memory.agent-cloud",
  feature: "activity.fork-memory",
  surface: "mcp",
  title:
    "On Cloud, an agent saves a memory with the Executor app's tools and finds it in a later call, and the owner's Tasks shows both calls without the text",
  instance: "cloud",
  person: "signed-in",
  proves: ["activity.fork-memory/agent-remembers", "activity.fork-memory/not-in-tasks"],
  checkpoints: [],
} as const satisfies Journey;
