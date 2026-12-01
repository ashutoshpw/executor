import type { APIRoute } from "astro";

import { siteOrigin } from "../content/site-origin.ts";
import { docsOverviewMarkdown, setupLinksMarkdown } from "../content/docs-overview.ts";

const body = (overview: string) => `# Executor

> Open-source software for connecting agent apps to tools and accounts.

Deploy personal software for your agents. Start with an MCP server, a tool, or a skill.

${setupLinksMarkdown}

Everything’s an app. Add the Axiom MCP or PostHog MCP and use it from your agent. Add custom approval rules, caching, or a UI when you need them. It is still the same app.

Just want to teach your agent how to do something? Start with a skill. You can add tools or scheduled work later.

An app is a tool, a skill, a UI, or a few pieces working together.

Apps can include:

- Tools: MCP, OpenAPI, GraphQL. It’s all just JavaScript.
- Skills: give your agent instructions it can use again.
- UI: a page for your app, at its own URL.
- Storage: keep data and state between runs.
- Triggers: run on a schedule or respond to webhooks.
- Workflows: durable work across multiple steps.

Build with Claude. Use the same apps from Codex, Cursor, or another connected agent, with the same accounts and rules.

Run the software locally or on infrastructure you control. This fork does not operate an Executor Cloud service.

${overview}

## Product

- [Website](${siteOrigin}): product overview and getting started.
- [Hosted service status](${siteOrigin}/pricing): no hosted plans are published for this fork.
- [Install](${siteOrigin}/#install): install the CLI and connect your first agent.

## For agents

Markdown representations of the pages above, for machines rather than browsers.

- [/index.md](${siteOrigin}/index.md): the homepage as Markdown — what Executor is, how it works, what you get, ways to run it, pricing, and FAQ.
- [/setup-prompt.md](${siteOrigin}/setup-prompt.md): a prompt to paste into a coding agent. It connects over MCP and helps build and deploy a first app.
- [/pricing.md](${siteOrigin}/pricing.md): hosted service status.

## Source

- [GitHub](https://github.com/ashutoshpw/executor): source for the integration layer, plugins, and hosts.

## Support

This repository has no enabled issue tracker or configured support inbox. The source repository is linked above.
`;

export const GET: APIRoute = async () =>
  new Response(body(await docsOverviewMarkdown()), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=300",
    },
  });
