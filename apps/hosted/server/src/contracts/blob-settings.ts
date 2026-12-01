import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { ApiError } from "@executor-js/utils/api-error";
import {
  defaultBlobTtlSeconds,
  maxBlobTtlSeconds,
  minBlobTtlSeconds,
} from "@executor-js/sdk/blobs";
import { GroupsUnavailable } from "./groups.ts";
import {
  OrganizationForbidden,
  OrganizationReference,
  RequireOrganization,
} from "./organization.ts";

export { defaultBlobTtlSeconds, maxBlobTtlSeconds, minBlobTtlSeconds };

export const BlobSettings = Schema.Struct({
  ttlSeconds: Schema.Int,
  defaultTtlSeconds: Schema.Int,
  minTtlSeconds: Schema.Int,
  maxTtlSeconds: Schema.Int,

  canEdit: Schema.Boolean,
});
export type BlobSettings = typeof BlobSettings.Type;

export const BlobSettingsUpdate = Schema.Struct({ ttlSeconds: Schema.Int });

export const BlobTtlOutOfRange = ApiError.define({
  tag: "BlobTtlOutOfRange",
  status: 400,
  message: "File lifetime must be between 1 hour and 365 days.",
});
export type BlobTtlOutOfRange = typeof BlobTtlOutOfRange.Type;

const organization = { organization: OrganizationReference };
const errors = [OrganizationForbidden, GroupsUnavailable];

export const HostedBlobSettings = HttpApiGroup.make("blobSettings")
  .add(
    HttpApiEndpoint.get("get", "/api/organizations/:organization/blob-settings", {
      params: organization,
      success: BlobSettings,
      error: errors,
    }),
  )
  .add(
    HttpApiEndpoint.put("update", "/api/organizations/:organization/blob-settings", {
      params: organization,
      payload: BlobSettingsUpdate,
      success: BlobSettings,
      error: [...errors, BlobTtlOutOfRange],
    }),
  )
  .middleware(RequireOrganization);
