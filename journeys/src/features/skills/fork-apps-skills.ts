import type { Feature } from "../../contracts/feature.ts";
import { cli, reach } from "../../implementation/build.ts";

export const feature: Feature = {
  id: "skills.fork-apps-skills",
  title: "Skills from the apps CLI",
  summary: "Read the skills apps ship from the CLI with executor apps skills.",
  reaches: [
    reach(
      "cli",
      ["Run executor apps skills, with --app and --name to read one"],
      [cli("executor apps skills")],
    ),
  ],
  behaviors: [
    {
      id: "list-skills",
      outcome: "works",
      observed: "executor apps skills lists every visible skill, or with --app, that app's skills.",
      proof: "A skill shown on an app's Skills tab is in the list for that app.",
    },
    {
      id: "read-skill",
      outcome: "works",
      observed:
        "executor apps skills with --app and --name prints that skill's instructions, and --file prints another of its files.",
      proof: "The printed text matches the skill the app ships.",
    },
    {
      id: "unknown-skill",
      outcome: "refuses",
      observed: "An app, skill or file that does not exist is refused as unavailable.",
      proof: "No other skill's text is printed.",
    },
  ],
};
