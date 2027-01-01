# Memory for people, agents and organizations

Status: PR 1 open (#26), PR 2 in review, PR 3 next. Approved by the owner on 2027-01-01.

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
3. `feat-memory-ui`: Memory page (Personal, Agents, Organization) and Memory settings tab.

## Checks

- One user cannot read, edit or delete another's memories, admins included.
- No cross-organization access; an organization-limited personal memory stays there.
- Organization memory off: nothing is listed, searched or saved, and turning it on restores it.
- Suggestions stay hidden from other members until approved.
- Ledger: fork, older-fork and upstream-origin databases reach step 30, and repeat runs change nothing.
- `bun run format`, `bun run check`, targeted tests and journeys. Self-host journeys and
  `test:hosted` need Docker; the owner approved it for these runs on 2027-01-01, with the images
  they create deleted afterwards.
