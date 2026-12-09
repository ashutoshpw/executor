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

export const publicRegistry = {
  id: "fork-catalog-skills.public-registry",
  feature: "publishing.fork-own-catalog",
  surface: "self-host-api",
  title:
    "Without signing in, self-host's public registry lists an app published on it and returns its published source and files",
  instance: "self-host",
  person: "signed-in",
  proves: ["publishing.fork-own-catalog/public-registry"],
  checkpoints: [],
} as const satisfies Journey;

export const unknownListing = {
  id: "fork-catalog-skills.unknown-listing",
  feature: "publishing.fork-own-catalog",
  surface: "self-host-api",
  title:
    "Self-host's public registry refuses a listing, commit or file that is not published, and returns no source",
  instance: "self-host",
  person: "signed-in",
  proves: ["publishing.fork-own-catalog/unknown-listing"],
  checkpoints: [],
} as const satisfies Journey;
