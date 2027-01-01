import { onBoth } from "./hosted-pair.ts";

export const managePage = onBoth({
  prefix: "fork-memory-web",
  name: "manage",
  feature: "activity.fork-memory",
  title: (product) =>
    `On ${product}, a person adds a memory on the Memory page, finds it by a word, corrects it, looks at what it said before, exports it and deletes it`,
  proves: ["activity.fork-memory/manage-page", "activity.fork-memory/export-page"],
  checkpoints: [
    {
      id: "empty",
      behavior: "activity.fork-memory/manage-page",
      caption: "The Personal tab before anything is saved",
    },
    {
      id: "found",
      behavior: "activity.fork-memory/manage-page",
      caption: "A search lists the memory that contains the word and not the other one",
    },
    {
      id: "versions",
      behavior: "activity.fork-memory/manage-page",
      caption: "Versions shows the corrected text and what it said before",
    },
    {
      id: "exported",
      behavior: "activity.fork-memory/export-page",
      caption: "Both memories are listed after Export downloaded them",
    },
    {
      id: "deleted",
      behavior: "activity.fork-memory/manage-page",
      caption: "The deleted memory is gone and the other one is still listed",
    },
  ],
});

export const agentsPage = onBoth({
  prefix: "fork-memory-web",
  name: "agents",
  feature: "activity.fork-memory",
  title: (product) =>
    `On ${product}, the Agents tab lists the notes of two agents, and only one agent's after choosing it`,
  proves: ["activity.fork-memory/agents-page"],
  checkpoints: [
    {
      id: "listed",
      behavior: "activity.fork-memory/agents-page",
      caption: "Both agents' notes, each with the agent's name",
    },
    {
      id: "filtered",
      behavior: "activity.fork-memory/agents-page",
      caption: "Only the chosen agent's note",
    },
  ],
});

export const organizationPage = onBoth({
  prefix: "fork-memory-web",
  name: "shared",
  feature: "activity.fork-memory",
  title: (product) =>
    `On ${product}, organization memory is off for a member until the owner turns it on in Settings, and the member's suggestion is shared once the owner approves it`,
  proves: [
    "activity.fork-memory/organization-page-off",
    "activity.fork-memory/organization-page-settings",
    "activity.fork-memory/organization-page-review",
  ],
  checkpoints: [
    {
      id: "off",
      behavior: "activity.fork-memory/organization-page-off",
      caption: "The member is told that organization memory is off",
    },
    {
      id: "turned-on",
      behavior: "activity.fork-memory/organization-page-settings",
      caption: "The owner's Memory settings show it on and saved",
    },
    {
      id: "suggested",
      behavior: "activity.fork-memory/organization-page-review",
      caption: "The member's suggestion waits under Your suggestions",
    },
    {
      id: "waiting",
      behavior: "activity.fork-memory/organization-page-review",
      caption: "The owner sees the suggestion waiting for approval",
    },
    {
      id: "shared",
      behavior: "activity.fork-memory/organization-page-review",
      caption: "The member sees the approved memory without Edit or Delete",
    },
  ],
});

export const groupsPage = onBoth({
  prefix: "fork-memory-web",
  name: "groups",
  feature: "activity.fork-memory",
  title: (product) =>
    `On ${product}, the Memory page groups a person's memories into Preferences, Profile, Topics and Other, and opens one topic`,
  proves: ["activity.fork-memory/groups-page"],
  checkpoints: [
    {
      id: "grouped",
      behavior: "activity.fork-memory/groups-page",
      caption: "Each memory in its group, and the topic with its number of memories",
    },
    {
      id: "opened",
      behavior: "activity.fork-memory/groups-page",
      caption: "Only the memories of the chosen topic",
    },
  ],
});

export const checksPage = onBoth({
  prefix: "fork-memory-web",
  name: "checks",
  feature: "activity.fork-memory",
  title: (product) =>
    `On ${product}, a person opens the memories that need checking, confirms one with a new date, corrects one and deletes one, and a member only sees the organization's`,
  proves: ["activity.fork-memory/checks-page", "activity.fork-memory/checks-page-member"],
  checkpoints: [
    {
      id: "due",
      behavior: "activity.fork-memory/checks-page",
      caption: "The memories whose check date has passed, oldest date first",
    },
    {
      id: "checked",
      behavior: "activity.fork-memory/checks-page",
      caption: "The confirmed memory has its new date, the other one its corrected text",
    },
    {
      id: "member",
      behavior: "activity.fork-memory/checks-page-member",
      caption: "A member sees that an organization memory needs checking, without buttons",
    },
  ],
});
