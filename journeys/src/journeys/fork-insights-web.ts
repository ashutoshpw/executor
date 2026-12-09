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
