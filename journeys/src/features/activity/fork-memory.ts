import type { Feature } from "../../contracts/feature.ts";
import { hosted, hostedApi, orgApi, orgRoute, reach, tool } from "../../implementation/build.ts";

export const feature: Feature = {
  id: "activity.fork-memory",
  title: "Memory",
  summary:
    "Keep short facts for one person, for one of their agents or for the organization, so a later conversation with any connected agent can find them.",
  reaches: [
    ...hosted(
      ["Sidebar", "Memory", "Personal, Agents or Organization"],
      [
        orgRoute("/memory"),
        orgApi("GET", "/memories"),
        orgApi("POST", "/memories"),
        orgApi("GET", "/memories/export"),
        orgApi("GET", "/memories/agents"),
        orgApi("GET", "/memories/topics"),
        orgApi("GET", "/memories/settings"),
        orgApi("PATCH", "/memories/:memory"),
        orgApi("DELETE", "/memories/:memory"),
        orgApi("GET", "/memories/:memory/versions"),
        orgApi("POST", "/memories/:memory/review"),
      ],
    ),
    ...hosted(
      ["Sidebar", "Settings", "Memory"],
      [
        orgRoute("/settings"),
        orgApi("GET", "/memories/settings"),
        orgApi("PUT", "/memories/settings"),
      ],
    ),
    ...hostedApi(
      ["Call the organization's HTTP API"],
      [
        orgApi("GET", "/memories"),
        orgApi("POST", "/memories"),
        orgApi("GET", "/memories/export"),
        orgApi("GET", "/memories/agents"),
        orgApi("GET", "/memories/brief"),
        orgApi("GET", "/memories/topics"),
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
      id: "manage-page",
      outcome: "works",
      observed:
        "The Memory page's Personal tab adds a memory, finds it by a word, corrects it, shows what it said before and deletes it.",
      proof:
        "The list shows the new text after each change, Versions shows both texts, and the list no longer has the deleted memory.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "export-page",
      outcome: "works",
      observed: "Export downloads the tab's memories as a JSON file.",
      proof: "The downloaded file holds the memory's text.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "agents-page",
      outcome: "works",
      observed:
        "The Agents tab lists the private notes of each of the person's agents and filters them by agent.",
      proof: "With one agent chosen, the list has that agent's note and not the other's.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "organization-page-off",
      outcome: "refuses",
      observed:
        "While organization memory is off, a member's Organization tab says so and offers no way to add one.",
      proof: "The tab says an owner or admin can turn it on, and has no add button.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "organization-page-settings",
      outcome: "works",
      observed: "An owner or admin turns organization memory on in Settings, on the Memory tab.",
      proof: "The tab shows Saved with the box checked.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "organization-page-review",
      outcome: "works",
      observed:
        "A member's suggestion waits under Your suggestions, and an owner or admin approves it on the same tab.",
      proof:
        "After the approval the member sees it shared with every member, without Edit or Delete.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "groups-page",
      outcome: "works",
      observed:
        "The Memory page groups memories into Preferences, Profile, Topics and Other, and choosing a topic lists only its memories.",
      proof:
        "Each memory is in one group, the topic shows its number of memories, and the opened topic has no other memory.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "checks-page",
      outcome: "works",
      observed:
        "The Memory page lists the memories whose check date has passed, oldest date first, and the person confirms one, corrects one or deletes it.",
      proof:
        "A confirmed memory leaves the list with the next date chosen, and a memory whose date is ahead is not in it.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "checks-page-member",
      outcome: "refuses",
      observed:
        "A member sees which organization memories need checking, and is not offered to confirm, edit or delete them.",
      proof: "The member's list marks the memory and has no buttons on it.",
      surfaces: ["cloud-web", "self-host-web"],
    },
    {
      id: "needs-checking",
      outcome: "works",
      observed:
        "A memory whose check date has passed is marked in search, the brief and the export, and is listed on request, oldest date first, until it gets a later date.",
      proof:
        "Memories with a date ahead or none are not marked, and one with a new date is no longer listed.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "similar",
      outcome: "works",
      observed:
        "Saving a memory that says nearly the same as an earlier one succeeds and answers with the earlier one's ID, version and text.",
      proof:
        "The earlier memory is corrected with the answered version; an unrelated save has none.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "similar-reach",
      outcome: "refuses",
      observed:
        "A save never answers with, or hints at, a similar memory of another person, another agent, another scope or another organization, or another member's suggestion that waits.",
      proof:
        "Each save of the same text answers with no similar memory while the other ones exist.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "topics",
      outcome: "works",
      observed:
        "A memory can be filed under one topic, however the topic is written, moved to another or taken out of it, and the topics are listed with their number of memories.",
      proof:
        "Opening the topic lists the memories filed under both spellings, and the versions show the topic each one had.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "brief",
      outcome: "works",
      observed:
        "The starting brief answers with the preferences that apply everywhere, the profile, the topics and the number of other memories, latest first, in whole memories and within its size.",
      proof:
        "A preference with a topic is counted under its topic only, and a part that does not fit says there is more.",
      surfaces: ["cloud-api", "self-host-api"],
    },
    {
      id: "brief-reach",
      outcome: "refuses",
      observed:
        "The brief and the topic list never hold, name or count a memory the caller cannot reach: another person's, another agent's, one limited to another organization, a suggestion that waits, or an organization's while its memory is off.",
      proof:
        "The member's brief is empty while the owner has memories, and no hidden topic is named in any answer.",
      surfaces: ["cloud-api", "self-host-api"],
    },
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
      id: "agent-brief",
      outcome: "works",
      observed: "An agent loads the starting brief with the Executor app's memories tools.",
      proof: "The brief answers with the preference saved earlier.",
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
