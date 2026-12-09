import type { Journey } from "../contracts/journey.ts";

export const appsSkills = {
  id: "fork-catalog-skills.apps-skills",
  feature: "skills.fork-apps-skills",
  surface: "cli",
  title:
    "executor apps skills lists every deployed app's skills, prints one skill or one of its files, and refuses an unknown app, skill or file",
  instance: "local",
  proves: [
    "skills.fork-apps-skills/list-skills",
    "skills.fork-apps-skills/read-skill",
    "skills.fork-apps-skills/unknown-skill",
  ],
  checkpoints: [],
} as const satisfies Journey;
