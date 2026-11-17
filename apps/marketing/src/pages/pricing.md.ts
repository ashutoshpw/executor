import type { APIRoute } from "astro";

import { markdownResponse } from "../content/site-copy";
import { siteOrigin } from "../content/site-origin.ts";

const body = `# Hosted service status

This fork does not operate an Executor Cloud service or publish hosted pricing.
The source is available at https://github.com/ashutoshpw/executor. See the
self-hosting guide before exposing an instance to users:
${siteOrigin}/docs/run/self-host
`;

export const GET: APIRoute = () => markdownResponse(body);
