import type { Journey } from "../contracts/journey.ts";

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
  id: "fork-insights.masked-names-cloud",
  feature: "activity.fork-task-insights",
  surface: "cloud-api",
  title:
    "Cloud's API refuses more than 50 names to mask and a name longer than 64 characters, leaving the saved settings as they were",
  instance: "cloud",
  person: "signed-in",
  proves: ["activity.fork-task-insights/invalid-masked-names"],
  checkpoints: [],
} as const satisfies Journey;
