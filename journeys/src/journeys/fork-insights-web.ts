import { onBoth } from "./hosted-pair.ts";

export const tasksMembersRefused = onBoth({
  prefix: "fork-insights-web",
  name: "no-tasks",
  feature: "activity.fork-task-insights",
  title: (product) => `On ${product}, a member who is not an owner or admin cannot view tasks`,
  proves: ["activity.fork-task-insights/members-refused"],
  checkpoints: [
    {
      id: "refused",
      behavior: "activity.fork-task-insights/members-refused",
      caption: "Tasks tells the member that only owners and admins can view tasks",
    },
  ],
});

export const tasksPage = onBoth({
  prefix: "fork-insights-web",
  name: "tasks",
  feature: "activity.fork-task-insights",
  title: (product) =>
    `On ${product}, Tasks lists an agent's calls under its task ID and a session without one, and a task's calls show their arguments with the password masked`,
  proves: [
    "activity.fork-task-insights/list",
    "activity.fork-task-insights/without-task-id",
    "activity.fork-task-insights/detail",
    "activity.fork-task-insights/masked",
  ],
  selfHostBuildsApps: true,
  checkpoints: [
    {
      id: "listed",
      behavior: "activity.fork-task-insights/list",
      caption: "Tasks lists the task by its ID",
    },
    {
      id: "session",
      behavior: "activity.fork-task-insights/without-task-id",
      caption: "The agent's call without a task ID is listed as a session without a task ID",
    },
    {
      id: "detail",
      behavior: "activity.fork-task-insights/detail",
      caption: "The task's calls in order",
    },
    {
      id: "masked",
      behavior: "activity.fork-task-insights/masked",
      caption: "The first call's arguments and response with the password masked",
    },
  ],
});

export const homeUsage = onBoth({
  prefix: "fork-insights-web",
  name: "home",
  feature: "activity.fork-usage-insights",
  title: (product) =>
    `On ${product}, Home offers Connect an agent before any tool call, then counts an agent's calls and its app`,
  proves: ["activity.fork-usage-insights/empty", "activity.fork-usage-insights/overview"],
  selfHostBuildsApps: true,
  checkpoints: [
    {
      id: "empty",
      behavior: "activity.fork-usage-insights/empty",
      caption: "Home says there are no tool calls yet and offers Connect an agent",
    },
    {
      id: "overview",
      behavior: "activity.fork-usage-insights/overview",
      caption: "Home counts the agent's calls, its app and the agent",
    },
  ],
});

export const ownUsagePage = onBoth({
  prefix: "fork-insights-web",
  name: "own-usage",
  feature: "activity.fork-usage-insights",
  title: (product) =>
    `On ${product}, a member who is not an administrator sees only their own tool call on Home, and Home says so`,
  proves: ["activity.fork-usage-insights/members-see-own"],
  selfHostBuildsApps: true,
  checkpoints: [
    {
      id: "own",
      behavior: "activity.fork-usage-insights/members-see-own",
      caption: "Home counts the member's one call and says these numbers are their own",
    },
  ],
});

export const insightsSettings = onBoth({
  prefix: "fork-insights-web",
  name: "settings",
  feature: "activity.fork-task-insights",
  title: (product) =>
    `On ${product}, the Task insights tab saves what is recorded and names to mask, shows Saved and keeps them after a reload, and refuses more than 50 names`,
  proves: [
    "activity.fork-task-insights/recording-settings",
    "activity.fork-task-insights/invalid-masked-names",
  ],
  checkpoints: [
    {
      id: "saved",
      behavior: "activity.fork-task-insights/recording-settings",
      caption: "Save shows Saved",
    },
    {
      id: "reloaded",
      behavior: "activity.fork-task-insights/recording-settings",
      caption: "After a reload the tab shows the saved settings",
    },
    {
      id: "refused",
      behavior: "activity.fork-task-insights/invalid-masked-names",
      caption: "51 names to mask are refused and the saved names stay",
    },
  ],
});
