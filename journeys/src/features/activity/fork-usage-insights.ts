import type { Feature } from "../../contracts/feature.ts";
import { hosted, hostedApi, orgApi, orgRoute } from "../../implementation/build.ts";

export const feature: Feature = {
  id: "activity.fork-usage-insights",
  title: "Usage insights",
  summary:
    "See on Home how much connected agents, schedules and workflows call tools: totals, calls per day, the most used apps, agents and failure types.",
  reaches: [
    ...hosted(["Sidebar", "Home", "Time range"], [orgRoute(""), orgApi("GET", "/usage")]),
    ...hostedApi(["Call the organization's HTTP API with a token"], [orgApi("GET", "/usage")]),
  ],
  behaviors: [
    {
      id: "overview",
      outcome: "works",
      observed:
        "Home shows tool calls over 24 hours, 7 days or 30 days: the number of calls, success rate, active agents and apps, average duration, calls per day, the most used apps, agents by tool calls and failure types.",
      proof: "A call an agent makes is counted after a reload.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "members-see-own",
      outcome: "works",
      observed: "A member who is not an administrator sees only their own usage, and Home says so.",
      proof: "Calls another person made are not counted for that member.",
      surfaces: ["cloud-web", "self-host-web", "cloud-api", "self-host-api"],
    },
    {
      id: "empty",
      outcome: "works",
      observed: "With no tool calls yet, Home offers Connect an agent.",
      proof: "The first agent call replaces the empty state.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "unavailable",
      outcome: "works",
      observed:
        "On a deployment that keeps no tool call records, Home says usage insights are not available.",
      proof: "No totals are shown.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "api-usage",
      outcome: "works",
      observed:
        "With a token, the usage endpoint returns the totals, days, apps and agents Home shows for the chosen range.",
      proof: "A call made over MCP is counted.",
      surfaces: ["cloud-api", "self-host-api"],
    },
  ],
};
