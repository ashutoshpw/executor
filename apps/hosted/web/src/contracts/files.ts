import { hydrated } from "@executor-js/ui/contracts/http";
import { revalidated } from "@executor-js/ui/contracts/refresh";
import { settles } from "@executor-js/ui/hooks/settle";
import { acknowledgedQuery } from "@executor-js/ui/contracts/mutations";
import { Atom } from "effect/reactivity";
import { Data, Effect } from "effect";
import type { AppId } from "@executor-js/sdk/core";
import type { OrganizationReference } from "@executor-js/hosted-server/organization";
import { HostedClient } from "./api.ts";

class FilesKey extends Data.Class<{
  readonly organization: OrganizationReference;
  readonly app: AppId | undefined;
  readonly after: string | undefined;

  readonly generation: number;
}> {}

const pages = Atom.family((key: FilesKey) =>
  HostedClient.query(
    "organizationFiles",
    "list",
    hydrated({
      params: { organization: key.organization },
      query: {
        ...(key.app === undefined ? {} : { app: key.app }),
        ...(key.after === undefined ? {} : { after: key.after }),
      },
    }),
  ).pipe(revalidated, settles, acknowledgedQuery),
);
export const filesAtom = (key: ConstructorParameters<typeof FilesKey>[0]) =>
  pages(new FilesKey(key));

class FileKey extends Data.Class<{
  readonly organization: OrganizationReference;
  readonly handle: string;
}> {}

const singles = Atom.family((key: FileKey) =>
  HostedClient.query(
    "organizationFiles",
    "get",
    hydrated({ params: { organization: key.organization, handle: key.handle } }),
  ).pipe(revalidated, settles, acknowledgedQuery),
);
export const fileAtom = (key: ConstructorParameters<typeof FileKey>[0]) =>
  singles(new FileKey(key));

export const deleteFileAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn((handle: string) =>
    Effect.flatMap(HostedClient, (client) =>
      client.organizationFiles.delete({ params: { organization, handle } }),
    ),
  ),
);

export const downloadLinkAtom = Atom.family((organization: OrganizationReference) =>
  HostedClient.runtime.fn(
    (input: { readonly handle: string; readonly expiresInSeconds?: number }) =>
      Effect.flatMap(HostedClient, (client) =>
        client.files.downloadUrl({
          params: { organization, handle: input.handle },
          payload:
            input.expiresInSeconds === undefined
              ? {}
              : { expiresInSeconds: input.expiresInSeconds },
        }),
      ),
  ),
);
