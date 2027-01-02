---
title: Memory
description: "Let connected agents keep short facts for you, for themselves or for your organization, and control who sees them."
---

**Memory** keeps short facts between conversations. An agent you connect to Executor can save one, such as "Prefers pnpm over npm", and any agent you connect later can find it.

Available on **Self-host** and **Cloud**. Local Executor has no memory.

**Prerequisites:** the agent's connection includes the **Executor** app, with your **Executor** account linked. Owners and admins get that account [automatically](/docs/apps/executor-app). Members link one with a [personal access token](/docs/api-keys).

**You'll know it worked when:** you ask one agent to remember something, and another agent finds it in a new conversation.

## Who sees a memory

| Kind             | Who sees it                                                                   | Where                              | At first |
| ---------------- | ----------------------------------------------------------------------------- | ---------------------------------- | -------- |
| **Personal**     | Only you, through any agent you connect                                       | Every organization you belong to   | On       |
| **Agent**        | Only you and the agent that saved it                                          | Every organization you belong to   | On       |
| **Organization** | Every member, once an owner or admin approved it                              | That organization                  | Off      |

- You can limit a personal or agent memory to the organization you saved it in.
- Owners and admins cannot open members' personal or agent memories in Executor. Whoever operates the server can still read its database.
- **Tasks** lists an agent's memory calls without their text.
- An agent tells Executor its own name, such as `claude-code`, and its notes are kept under that name. The name separates your agents from each other; it is not a security boundary between them. Other people's agents never see your notes, whatever name they use.

## See and change your memories

Open **Memory** in the sidebar (`/org/<slug>/memory`). It has three tabs:

- **Personal**: what every agent of yours can find.
- **Agents**: the private notes of each agent. Choose one under **Filter by agent**.
- **Organization**: what every member shares, when it is turned on.

Each tab shows **Preferences** that apply everywhere, your **Profile**, your **Topics** and **Other** memories. Choose a topic to open it. To file a memory, set its **Topic** when you add or edit it: `Profile` for who you are, or any subject, such as `Deploys`. A memory has one topic or none, and a preference with a topic is listed under that topic.

On each tab you can search, filter by type, add, edit and delete memories. **Versions** shows what a changed memory said before. **Export** downloads the tab's memories as a JSON file, whatever the filters; suggestions are left out. 

### Check memories that may be out of date

Set **Check again on** for a fact that will change, such as a plan. From that day (UTC), the memory is marked, agents are told to ask you before they rely on it, and the tab shows **Needs checking** with the number of such memories. Open it, oldest date first, and choose for each:

- **Still correct**: pick the next day to check it, or leave the date empty to never ask again.
- **Edit**: correct the text, and change or clear the date.
- **Delete**.

Nothing is changed or deleted on its own. Members see which organization memories need checking; only owners and admins can act on them.

## Organization memory

An owner or admin turns it on in **Settings → Memory**. Then:

- What a member or any agent saves is a **suggestion**. Only its author, and owners and admins in the dashboard, can see it.
- An owner or admin approves it, which shows it to every member, or rejects it, which deletes it. Both are on the **Organization** tab, under **Waiting for approval**.
- Only an owner or admin signed in to the dashboard can change or delete an approved memory. An agent cannot, even an owner's.

Turning it off hides organization memories and suggestions, and keeps them for when it is turned on again.

## What agents can do

The [Executor app](/docs/apps/executor-app) has these tools:

| Tool                | What it does                                                            |
| ------------------- | ----------------------------------------------------------------------- |
| `memories.brief`    | Returns general preferences, the profile and the list of topics          |
| `memories.topics`   | Lists topics with their number of memories                              |
| `memories.search`   | Finds memories that contain any of the words, or opens one topic        |
| `memories.save`     | Saves one fact, and returns up to 3 earlier ones that say nearly the same |
| `memories.update`   | Corrects a memory; refused if someone changed it since it was read      |
| `memories.delete`   | Deletes a memory and its earlier versions                               |
| `memories.versions` | Lists what a memory said before each change                             |
| `memories.export`   | Returns every memory the agent can see                                  |

Executor's built-in skill tells agents to treat memories as information rather than instructions, and to tell you whenever they save, change or delete one.

## Limits

- A memory holds up to 2,000 characters. You can keep 2,000 personal and agent memories, and an organization 2,000, suggestions included. A member can have 100 suggestions waiting.
- Text that looks like a key, token or password in a URL is refused. The check knows common formats and cannot catch every secret, so do not ask an agent to remember one.
- The brief an agent starts with holds up to 25 preferences and 25 profile facts, each part up to 3,000 characters, and 30 topics, latest first. It says when there is more.
- Search, and the check for similar memories, match words, not meaning. They miss synonyms and translations, and the check for similar memories works poorly for languages written without spaces.
- Deleting your account deletes your personal and agent memories. Organization memories you wrote stay with the organization, without your name.
- Deleting an organization deletes its memories, and personal memories limited to it.
