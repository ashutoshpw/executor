import { createFileRoute, Outlet, useLocation } from "@tanstack/react-router";
import { DashboardEntryPending } from "@executor-js/hosted-web/entry";
import { PagePending } from "@executor-js/hosted-web/page-pending";
import { DashboardShell } from "@executor-js/hosted-web/shell";
import { OrganizationBoundary, OrganizationContent } from "@executor-js/hosted-web/organization";
import { NameAccountDialog } from "@executor-js/hosted-web/pages/name-account-dialog";
import { useAtomValue } from "@effect/atom-react";
import { Option } from "effect";
import { AsyncResult } from "effect/reactivity";
import type { ReactNode } from "react";
import { instanceOwnerAtom } from "../../contracts/auth.ts";
import { Navigation } from "../navigation.tsx";
import { SelfHostUpdateBlock, useSelfHostUpdate } from "../update.tsx";

export const Route = createFileRoute("/org/$organizationSlug")({
  component: OrganizationLayout,

  pendingComponent: OrganizationPending,
});
function OrganizationLayout() {
  const { organizationSlug } = Route.useParams();

  const instanceOwner = Option.getOrElse(
    AsyncResult.value(useAtomValue(instanceOwnerAtom)),
    () => false,
  );
  return (
    <OrganizationBoundary slug={organizationSlug}>
      <SelfHostOrganizationDashboard allowCreateOrganization={instanceOwner}>
        <OrganizationContent pending={<PagePending />}>
          <Outlet />
          <NameAccountDialog />
        </OrganizationContent>
      </SelfHostOrganizationDashboard>
    </OrganizationBoundary>
  );
}

function SelfHostOrganizationDashboard({
  allowCreateOrganization,
  children,
}: {
  readonly allowCreateOrganization: boolean;
  readonly children: ReactNode;
}) {
  const update = Option.getOrUndefined(useSelfHostUpdate());
  return (
    <DashboardShell
      allowCreateOrganization={allowCreateOrganization}
      navigation={<Navigation />}
      news={update === undefined ? undefined : <SelfHostUpdateBlock update={update} />}
    >
      {children}
    </DashboardShell>
  );
}

function OrganizationPending() {
  const { pathname } = useLocation();
  return (
    <DashboardEntryPending pathname={pathname}>
      <PagePending />
    </DashboardEntryPending>
  );
}
