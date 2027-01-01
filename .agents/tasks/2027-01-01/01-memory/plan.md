# Memory for people, agents and organizations

Status: PRs 1 to 3 are open (#26, #27, #28), approved by the owner on 2027-01-01, not merged or
deployed. PRs 4 and 5 below were approved by the owner on 2027-01-01.

## Goal

Agents connected to Executor can save and find short facts, and people can browse and
manage all of them in the web UI.

| Scope        | Who sees it                     | Where it applies                      | Default           |
| ------------ | ------------------------------- | ------------------------------------- | ----------------- |
| Personal     | One user, through any agent     | Every organization, or one if limited | On                |
| Agent        | One user and one agent, by name | Every organization                    | On                |
| Organization | Members of that organization    | That organization                     | Off, admin opt-in |

## Rules

- The user always comes from sign-in. Agents are matched by name because connection and
  grant IDs change on reconnect.
- Executor never shows personal or agent memories to admins. Direct database access still could.
- Admins save organization memories directly in the dashboard. Entries from members, and from
  any agent, are suggestions until an admin approves them.
- Tasks must not record the text of memory tool calls, because admins can read Tasks.
- Nothing personal becomes organization memory automatically.
- Turning organization memory off hides its entries and keeps them.
- An agent sends its own name; the Executor app calls the API with the user's key, so the server
  cannot see which agent asked. The name separates one user's agents and is not a security boundary.
- Text matching the credential patterns Tasks masks is refused.
- Deleting a memory deletes its history. Deleting a user or organization deletes theirs.
- One fact per record, with type, author, source, status and review date. Edits name the
  version they started from, and a stale one is refused.
- Agents treat memories as information, not instructions, and say when they save one.

Out of scope: group memories, semantic search, automatic summaries from Tasks, Local desktop.

## Delivery

Stacked PRs to `ashutoshpw/executor`, base `v2`. Nothing is merged or deployed by the agent.

1. `feat-memory-groundwork` (#26): both hosted ledger planners accept row 30 `memories`.
   It must be deployed before PR 2, so PR 2 can be rolled back.
2. `feat-memory` (#27): tables, permissions, settings, API, agent tools, skill and docs.
3. `feat-memory-ui` (#28): Memory page (Personal, Agents, Organization) and Memory settings tab.

## Checks

- One user cannot read, edit or delete another's memories, admins included.
- No cross-organization access; an organization-limited personal memory stays there.
- Organization memory off: nothing is listed, searched or saved, and turning it on restores it.
- Suggestions stay hidden from other members until approved.
- Ledger: fork, older-fork and upstream-origin databases reach step 30, and repeat runs change nothing.
- `bun run format`, `bun run check`, targeted tests and journeys. Self-host journeys and
  `test:hosted` need Docker; the owner approved it for these runs on 2027-01-01, with the images
  they create deleted afterwards.

# Follow-up: topics, a starting brief, and checking facts

Approved by the owner on 2027-01-01, including the change to #27, merging #26 to #28 once checks
pass, and Docker for the self-host tests with its images deleted afterwards.

## Why

A memory is one fact with a scope and a type. An agent cannot load the basics, so it guesses search
words. Nothing says a fact may be outdated: `reviewOn` comes back as a date and nobody compares it.

## Rules that do not change

- Separate facts are the only source of truth. The brief, the topics and the page groups are
  queries over them. No summary text is stored.
- Nothing is deleted or rewritten automatically. Age alone never makes a fact outdated.
- `reachable` in `implementation/memories.ts` stays the only access rule, for every new query too.

## Schema: amend #27 while it is unmerged

Everything needed is three nullable columns:

| Table                     | Column         | Used for                      |
| ------------------------- | -------------- | ----------------------------- |
| `hosted_memories`         | `topic`        | One topic per memory, or none |
| `hosted_memory_versions`  | `topic`        | The topic in each version     |
| `hosted_usage_tool_calls` | `result_count` | Measuring use (below)         |

Recommended: add them to step 30 in #27. That step has not shipped, and #26 accepts row 30 by ID and
name only, so **#26 does not change and no second groundwork release is needed**. Step 30 always runs
after step 28, which creates the usage table. Code that does not know the columns ignores them, so
#27, #28, PR 4 and PR 5 can each be rolled back to the one before.

Before amending, confirm that no kept database has row 30. Once #27 is deployed anywhere, step 30 is
immutable and this option is gone. Then the columns need step 31 `memory_topics`, and a groundwork
release that accepts row 31 in both ledger planners must be deployed before the release that adds it.

No new index: the owner and organization indexes already narrow a query to at most 2,000 memories
per person and 2,000 per organization.

## Changes to #27

- The three columns in step 30, and the ledger tests and breaks that describe them.
- Write `result_count`, so the numbers start with the first deployment and PR 4 has a baseline.
- `topic` has no reader or writer until PR 4.

## PR 4: `feat-memory-topics`, on #28

**Topics.** `topic` is optional on save and update. Names are normalised the way agent names are
(lowercase, words joined by `-`, at most 64 characters), so `Executor Deploys` and
`executor-deploys` are one topic. `profile` is built in. Text that looks like a credential is refused.

Every memory is in exactly one group:

| Group       | Which memories                                        |
| ----------- | ----------------------------------------------------- |
| Profile     | Topic `profile`, any type                             |
| Topics      | Any other topic, any type, preferences included       |
| Preferences | Type `preference` and no topic: they apply everywhere |
| Other       | Everything else, such as memories saved before topics |

**API and agent tools.**

- `memories.brief`: the starting brief.
- `memories.topics`: topic names with their number of memories, for agents, the page and the dialog.
- `memories.search` takes `topic` to open one topic, and `group` (`preferences` or `other`) for memories without one.

**The brief.** One call, with the agent's name, returns Preferences, Profile and the topic list.

- Preferences and Profile each hold at most 3,000 characters of memory text. Topics lists at most 30
  names. With labels that is roughly 2,500 tokens at most.
- Most recently updated first. Only whole facts, never cut text. Each part says when there is more,
  and how many memories have no topic.
- Each fact carries only its text and scope, to keep the brief small. The full record, with the ID
  and version a change needs, comes from search.
- It uses `reachable` and active memories only, exactly like search. So it never includes another
  person's or agent's memories, one limited to another organization, a suggestion waiting for
  approval, or organization memory while that is off.
- Topic names and counts come from the same filtered query. A name alone could reveal something,
  so a topic the caller cannot reach must not be listed or counted.

**Skill.** Start with `memories.brief`; then open a topic or search; reuse a listed topic before
making a new one. `SKILL.md` is at its 48-line limit, so its two Remember lines are replaced, and the
detail goes in `memory.md`.

**Page.** Personal, Agents and Organization stay as tabs. Each is grouped into Preferences, Profile,
Topics and Other. Searching shows one flat list. The add and edit dialogs get a Topic field that
suggests existing names.

## PR 5: `feat-memory-checks`, on PR 4

**Similar facts on save.** The save always succeeds, and its answer adds `similar`: up to 3 existing
facts. The agent corrects the old one with `memories.update` and deletes the one it just added.
Refusing the save instead could lose a fact when an agent gives up.

- How: split the text into normalised words, take the 10 longest, let SQL pick the 50 memories that
  contain most of them, then score those by the share of words in common. Return a fact when at least
  60% of the shorter text's words match, and at least 2 words do. Filler words such as "the" and
  "user" do not count, and a plural "s" is ignored.
- The limits are starting values. Tests fix them with example pairs: changed dates and reworded
  facts must match, and different facts about one subject must not.
- No model and no Postgres extension, so Cloud and self-host behave the same.
- It misses synonyms, translations, and languages written without spaces. Agents still search first.
- Candidates must pass `reachable` and have the same scope and agent. The answer never hints at a
  match it left out, so saving cannot be used to probe for memories the caller cannot reach.
- The lookup runs inside the save's existing per-owner lock, so two saves at once still see each other.

**Past the check date.** Search (`group=needs-checking` lists them), brief and export add `needsChecking`, true from the `reviewOn` day
on, in UTC. A memory without a date is never marked. The skill tells agents to ask the user, and to
set a date on facts that are expected to change.

**Needs checking list.** A view on each tab of the Memory page, with its count, oldest date first:

- **Still correct** asks when to check again, or never. It is an ordinary update, so the history
  shows who confirmed it and when.
- **Correct** opens the edit dialog. **Delete** works as it does today.
- For approved organization memories, members see the mark and only owners and admins get the actions.

## Measuring use

`hosted_usage_tool_calls` already has each memory call's tool, outcome, error type and session. Only
the number of results is missing, because memory answers are withheld. `recordToolCall` keeps
withholding them and stores one number taken from the answer:

| Tool              | `result_count`                       |
| ----------------- | ------------------------------------ |
| `memories.search` | Memories on that page; 0 means none  |
| `memories.brief`  | Facts in the brief (PR 4)            |
| `memories.save`   | Similar facts it returned (PR 5)     |
| Anything else     | Empty, and also empty when it failed |

No memory text, search words, topic or ID is stored. The number is not shown in Tasks or any API. It
is deleted with its row, under the existing retention.

This answers: how often a search finds nothing, whether sessions start with the brief, and how often
a save finds a similar fact that the same session then updates. Dashboard use is not counted.

Tracked in [#29](https://github.com/ashutoshpw/executor/issues/29). The #27 change completes its open
item "Record the number of results for each search". The repository is public, so updates there are
totals only: no organization, person, topic or memory text.

## Checks

- New behaviors in the feature map, each with a journey and a break, on Cloud and self-host.
- Access: brief, topics, `similar` and `needsChecking` against another person, another agent, another
  organization, organization memory off, and a waiting suggestion. Names and counts are checked too.
- The brief stays inside its limits with 2,000 memories of the longest length.
- Usage: a search stores its count, and neither the text nor the search words appear in the row.
- Ledger: every shipped ledger reaches step 30 with the new columns, and a repeat run changes nothing.
- `bun run format`, `bun run check`, targeted tests, Worker sizes within budget, `notes/fork-delta.md`.
- Self-host journeys need Docker. The owner approved it for these PRs too.

## Left out

Search by meaning, automatic capture from conversations, AI-written summaries as stored memory,
several topics per memory, and renaming or merging topics in bulk.

## Order

1. Amend #27 and merge it into #28's branch. Repeat their checks.
2. Merge and deploy #26, then #27, then #28, when the owner says so.
3. Build PR 4, then PR 5. Each is its own branch and worktree, confirmed by the owner first.
