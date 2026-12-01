import { BlobUnavailable } from "apps/contracts";
import { FileTransferHost } from "@executor-js/sdk/blobs";
import { fileTransferError, redeemFileLink } from "@executor-js/sdk/file-transfer";
import { Effect, Schema } from "effect";
import { HttpRouter } from "effect/http";
import { HostedExecutor } from "../contracts/executor.ts";
import { OrganizationId } from "../contracts/organization.ts";
import { OrganizationTombstones } from "../contracts/organization-removal.ts";
import { resourceAuthority } from "./resource-policy.ts";

const organizationOwner = "organization:";
const userSubject = "user:";
const appSubject = "app:";

const stillAuthorized = (claims: { readonly owner: string; readonly subject: string }) => {
  const isApp = claims.subject.startsWith(appSubject);
  if (
    !claims.owner.startsWith(organizationOwner) ||
    (!isApp && !claims.subject.startsWith(userSubject))
  )
    return Effect.succeed(false);
  return Schema.decodeUnknownEffect(OrganizationId)(
    claims.owner.slice(organizationOwner.length),
  ).pipe(
    Effect.flatMap((organization) =>
      Effect.flatMap(OrganizationTombstones, (removed) => removed(organization)).pipe(
        Effect.flatMap((gone) =>
          gone
            ? Effect.succeed(false)
            : isApp
              ? Effect.succeed(true)
              : resourceAuthority(organization, claims.subject.slice(userSubject.length)).pipe(
                  Effect.as(true),
                  Effect.catchTag("OrganizationForbidden", () => Effect.succeed(false)),
                ),
        ),
      ),
    ),
    Effect.catch(() => Effect.fail(new BlobUnavailable())),
  );
};

export const hostedFileLink = Effect.gen(function* () {
  const params = yield* HttpRouter.params;
  const executor = yield* Effect.flatten(HostedExecutor);
  const transfer = executor[FileTransferHost];
  if (transfer === undefined) return fileTransferError(new BlobUnavailable());
  return yield* redeemFileLink({
    transfer,
    token: params["*"] ?? "",
    authorize: stillAuthorized,
  });
}).pipe(
  Effect.catch(() =>
    Effect.logWarning("A file link could not be served").pipe(
      Effect.as(fileTransferError(new BlobUnavailable())),
    ),
  ),
);
