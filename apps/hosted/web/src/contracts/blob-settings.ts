import { hydrated } from "@executor-js/ui/contracts/http";
import { revalidated } from "@executor-js/ui/contracts/refresh";
import { settles } from "@executor-js/ui/hooks/settle";
import { Atom } from "effect/reactivity";
import { Effect } from "effect";
import type { OrganizationReference } from "@executor-js/hosted-server/organization";
import { acknowledge, acknowledgedQuery } from "@executor-js/ui/contracts/mutations";
import { HostedClient } from "./api.ts";

export const blobSettingsAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.query("blobSettings", "get", hydrated({ params: { organization } })).pipe(
    revalidated,
    settles,
    acknowledgedQuery,
  ),
);

export const saveBlobSettingsAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn((ttlSeconds: number, get) =>
    Effect.flatMap(HostedClient, (client) =>
      client.blobSettings.update({ params: { organization }, payload: { ttlSeconds } }),
    ).pipe(
      Effect.tap((saved) =>
        Effect.sync(() => acknowledge(get, blobSettingsAtom(organization), () => saved)),
      ),
    ),
  ),
);
