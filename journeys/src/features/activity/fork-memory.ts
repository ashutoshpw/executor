import type { Feature } from "../../contracts/feature.ts";
import { hostedApi, orgApi, reach, tool } from "../../implementation/build.ts";

export const feature: Feature = {
  id: "activity.fork-memory",
  title: "Memory",
  summary:
    "Keep short facts for one person, for one of their agents or for the organization, so a later conversation with any connected agent can find them.",
  reaches: [
    ...hostedApi(
      ["Call the organization's HTTP API"],
      [
        orgApi("GET", "/memories"),
        orgApi("POST", "/memories"),
        orgApi("GET", "/memories/export"),
        orgApi("GET", "/memories/agents"),
        orgApi("GET", "/memories/settings"),
        orgApi("PUT", "/memories/settings"),
        orgApi("PATCH", "/memories/:memory"),
        orgApi("DELETE", "/memories/:memory"),
        orgApi("GET", "/memories/:memory/versions"),
        orgApi("POST", "/memories/:memory/review"),
      ],
    ),
    reach("mcp", ["Call the Executor app's memories tools"], [tool("call"), tool("execute")]),
  ],
  behaviors: [
    {
      id: "save-and-find",
      outcome: "works",
      observed:
        "A person's memory is saved with its type, where it was saved and who saved it, and a search for any word in it finds it, best matches first.",
      proof: "The search lists the memory with the saved text.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "correct-and-look-back",
      outcome: "works",
      observed:
        "A memory is corrected in place, and its versions list what it said before each change.",
      proof: "The search shows the new text and the versions list both texts, newest first.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "outdated-change",
      outcome: "refuses",
      observed: "A change that names an earlier version than the current one is refused.",
      proof: "The memory keeps the text of the change that came first.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "delete",
      outcome: "works",
      observed: "A deleted memory is gone with its earlier versions.",
      proof: "Neither the search, the export nor its versions answer with it.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "private-to-person",
      outcome: "refuses",
      observed:
        "Another member of the organization, an owner included, cannot find, read, change or delete a person's memories, even with the memory's ID.",
      proof: "Each attempt answers as if the memory did not exist, and its owner still has it.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "private-to-agent",
      outcome: "works",
      observed:
        "An agent's private note is found only under that agent's name, however the name is written, and by the person in the dashboard.",
      proof:
        "A search under another agent's name, or under none, does not list it, and the other agent cannot change it.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "follows-person",
      outcome: "works",
      observed:
        "A personal memory is found in every organization the person belongs to, unless it was saved for one organization only.",
      proof:
        "In the person's second organization the search lists the first memory and not the limited one.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "organization-off",
      outcome: "refuses",
      observed:
        "Organization memory is off until an owner or admin turns it on in the dashboard; until then nothing can be saved for the organization, and a token or a member cannot turn it on.",
      proof: "The save is refused and the setting still reads off.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "organization-review",
      outcome: "works",
      observed:
        "What a member or any agent saves for the organization waits as a suggestion that other members do not see, until an owner or admin approves it in the dashboard.",
      proof:
        "The member's search lists the suggestion only after the approval, and no agent can change it then.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "organization-off-keeps",
      outcome: "works",
      observed: "Turning organization memory off hides its memories and keeps them.",
      proof: "The search lists none while it is off and the same memory after it is on again.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "no-secrets",
      outcome: "refuses",
      observed: "Text that looks like it contains a key, token or password in a URL is refused.",
      proof: "Nothing is saved, and a memory changed to such text keeps its earlier text.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "agent-remembers",
      outcome: "works",
      observed:
        "An agent saves a memory with the Executor app's memories tools, and a later call finds it.",
      proof: "The later search answers with the saved text.",
      surfaces: ["mcp"],
    },
    {
      id: "not-in-tasks",
      outcome: "works",
      observed:
        "Tasks lists an agent's memory calls without the text they saved or found, because owners and admins read Tasks.",
      proof: "The task's detail shows the calls and not the saved text.",
      surfaces: ["mcp"],
    },
  ],
};
