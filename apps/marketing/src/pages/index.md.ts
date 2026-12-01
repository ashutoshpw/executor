import type { APIRoute } from "astro";

import {
  capabilities,
  faqs,
  GITHUB_URL,
  markdownResponse,
  tagline,
  introduction,
  taglineBuild,
  heroSubhead,
  homepageStory,
  gmailLadder,
  moreExamples,
  differences,
  appParts,
  appDefinition,
} from "../content/site-copy";
import { appStructure } from "../content/app-structure";
import { siteOrigin } from "../content/site-origin.ts";
import { docsOverviewMarkdown, setupLinksMarkdown } from "../content/docs-overview.ts";

const machineSummaries = [
  ["Docs", `${siteOrigin}/docs`],
  ["Setup prompt", `${siteOrigin}/setup-prompt.md`],
  ["Pricing", `${siteOrigin}/pricing.md`],
  ["llms.txt", `${siteOrigin}/llms.txt`],
  ["GitHub", GITHUB_URL],
] as const;

const capabilityLines = capabilities.map(
  ({ title, body, comingSoon }, i) =>
    `${i + 1}. **${title}**${comingSoon ? " _(coming soon)_" : ""} — ${body}`,
);

const faqLines = faqs.map(({ question, answer }) => `### ${question}\n\n${answer}`);

const body = (overview: string) => `# Executor

> ${tagline}

${setupLinksMarkdown}

## Machine summaries

${machineSummaries.map(([label, href]) => `- [${label}](${href})`).join("\n")}

${taglineBuild}

${introduction}

${heroSubhead}

${overview}

## ${homepageStory.everything.title}

${homepageStory.everything.body}

## ${homepageStory.connected.title}

${homepageStory.connected.body}

## ${homepageStory.build.title}

${homepageStory.build.body}

${gmailLadder.map(({ piece, prompt, result }, i) => `${i + 1}. **${piece}:** "${prompt}" ${result}`).join("\n")}

${homepageStory.more.title}:

${moreExamples.map(({ prompt, pieces, result }) => `- "${prompt}" ${result} (${pieces.join(", ")})`).join("\n")}

## ${homepageStory.apps.title}

${appDefinition}

${appParts.map(({ title, body }) => `- **${title}:** ${body}`).join("\n")}

## What it is, and isn't

${differences.map(({ question, answer }) => `### ${question}\n\n${answer}`).join("\n\n")}

## ${appStructure.title}

${appStructure.subtitle}

${appStructure.files.map(({ path, description }) => `- **${path}:** ${description}`).join("\n")}

${appStructure.note}

${appStructure.caption}

## Deploying

This fork does not publish a hosted Cloud service. Run the software locally or
on infrastructure you control, and review the self-hosting docs before exposing
an instance to users.

## What you get

${capabilityLines.join("\n\n")}

## Accounts and approvals

Credentials are stored separately from app source. Executor supplies the selected
credentials to trusted app server code when it runs. OAuth refresh tokens and
client secrets remain with the host. Apps can require approval before a tool runs.

## Ways to run it

- **Desktop:** run Executor on your computer, with local apps and private app pages.
- **CLI:** run the local server from your terminal.
- **Self-hosted:** run the hosted server on infrastructure you control.

Private app pages and saved app data work locally. Self-hosted supports private
app pages. Cloud app pages and hosted app data are still in development.

## Pricing

This fork does not publish hosted plans or pricing. See ${siteOrigin}/pricing.md for status.

## FAQ

${faqLines.join("\n\n")}

## Source

The existing Executor project: ${GITHUB_URL}
`;

export const GET: APIRoute = async () => markdownResponse(body(await docsOverviewMarkdown()));
