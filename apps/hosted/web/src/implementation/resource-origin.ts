import { useAtomValue } from "@effect/atom-react";
import type { ResourceOrigins } from "@executor-js/mcp-auth/grants";
import { resourceOriginsAtom } from "../contracts/mcp.ts";
import { useOrganizationRoute } from "./components/organization.tsx";

export function useResourceOrigins(): ResourceOrigins {
  const origins = useAtomValue(resourceOriginsAtom);
  if (origins === null) throw new Error("This page was rendered without its resource origins");
  return origins;
}

export const useMcpOrigin = (): string => useResourceOrigins().mcp[0];

export const organizationMcpUrl = (mcpOrigin: string, slug: string): string =>
  `${mcpOrigin}/org/${encodeURIComponent(slug)}/mcp`;

export function useOrganizationMcp() {
  const mcpOrigin = useMcpOrigin();
  const { slug, name } = useOrganizationRoute();
  return {
    endpoint: organizationMcpUrl(mcpOrigin, slug),
    organization: { name: name ?? slug, slug },
  };
}
