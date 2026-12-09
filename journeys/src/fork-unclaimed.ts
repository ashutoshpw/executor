import type { Unclaimed } from "./contracts/feature.ts";
import { unclaimed } from "./implementation/build.ts";

const fileLinks =
  "The signed download and upload links a file's link endpoint mints, answered without any other credential; apps.fork-files is the feature.";
const organizationMcpMetadata =
  "OAuth metadata an MCP client reads before signing in to an organization's own MCP URL; connections.authorize-client is the feature.";

export const forkUnclaimedEntrypoints: ReadonlyArray<Unclaimed> = [
  ...unclaimed("http local", "protocol", fileLinks, ["* /api/file-links/*"]),
  ...unclaimed("http self-host", "protocol", fileLinks, ["* /api/file-links/*"]),
  ...unclaimed("http cloud", "protocol", fileLinks, ["* /api/file-links/*"]),
  ...unclaimed("http self-host", "discovery", organizationMcpMetadata, [
    "GET /.well-known/oauth-protected-resource/org/:organization/mcp",
  ]),
  ...unclaimed("http cloud", "discovery", organizationMcpMetadata, [
    "GET /.well-known/oauth-protected-resource/org/:organization/mcp",
  ]),
  ...unclaimed(
    "http self-host",
    "protocol",
    "The browser's CORS preflight before it reads the server's public registry; publishing.fork-own-catalog is the feature.",
    ["OPTIONS /api/registry/*"],
  ),
  ...unclaimed(
    "http self-host",
    "asset",
    "A listing's icon as an image, read from the server's public registry; publishing.fork-own-catalog is the feature.",
    ["GET /api/registry/icon"],
  ),
  ...unclaimed(
    "cli",
    "internal",
    "A command group that only prints its subcommands; each subcommand is claimed.",
    ["executor files"],
  ),
];
