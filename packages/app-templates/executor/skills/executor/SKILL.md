---
name: executor
description: Start here. What Executor is, how to find and call app tools with search, call and execute, when to build an app, and when to send feedback.
---

# Executor

## What Executor is

Executor hosts TypeScript apps with tools, storage, UI, accounts and background
work. Use `skills`, `search`, `describe`, `call` and `execute` under each app's
slug. Credentials go only through secure Executor links, never chat or source;
some calls pause for approval. This is Executor's `executor` skill.
`skills({app: "executor", name: "code-mode"})` reads a skill; `skills({})` lists all.

## Find and call tools

`search({ query: "..." })` returns each tool's exact `path`, such as
`tools.<slug>.<tool>`, and input type; `describe({ paths })` returns full
signatures. Never guess argument names.

For a few independent calls, use `call({ calls: { path, input } })`; an array
of calls runs concurrently. Each result has `ok` and its `value` or `error`.

Write a JavaScript program for `execute` when one call's result feeds another,
or a large result should be filtered before it reaches you. Inside it, the same
paths are async functions, and `tools.search` and `tools.search.describe` work
as above. Return only the data you need. For depth, read the `code-mode` skill;
it says how to see images, hear audio and read files tools return, not base64.
When `call` or `execute` pauses for approval or input, show the request to the
user and resume it; never repeat the call or run the program again.

A `resource_link` is a file: read it with `resources/read`, a signed URL if
oversized, or `executor files get <id>`; never ask a tool for file bytes.

## Build an app

Build an app when no existing app covers the need. For a known service, use
Quick Add or search `organization.catalog({ query: { search: "gmail", limit: "20" } })`;
install with `apps.install` or `apps.importCustom`. With a shell, use the CLI;
otherwise use `execute`. Read `app-authoring` first.

## Send feedback

Send `feedback.submit` when Executor gets in the user's way, fails, works
especially well or the user has feedback. Before replying, check whether anything
is worth reporting; be specific and never include credentials or user data
(`feedback.md`).
