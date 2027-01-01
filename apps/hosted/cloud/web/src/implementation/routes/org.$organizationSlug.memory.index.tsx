import { createFileRoute } from "@tanstack/react-router";
import { parseMemorySearch } from "@executor-js/hosted-web/contracts/navigation";
import { MemoryPage } from "@executor-js/hosted-web/pages/memory";

export const Route = createFileRoute("/org/$organizationSlug/memory/")({
  validateSearch: parseMemorySearch,
  component: Memory,
});
function Memory() {
  const { tab } = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <MemoryPage
      tab={tab}
      onTabChange={(next) => void navigate({ search: { tab: next }, replace: true })}
    />
  );
}
