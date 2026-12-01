import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, HttpApiSchema } from "effect/http-api";
import { ApiError } from "@executor-js/utils/api-error";
import { AppId, StorageError } from "@executor-js/sdk/core";
import { FileNotFound, FilesUnavailable } from "@executor-js/app-management/contracts";
import { RequiredAction } from "./authorization.ts";
import {
  OrganizationForbidden,
  OrganizationReference,
  RequireOrganization,
} from "./organization.ts";

export { FileNotFound, FilesUnavailable };

export const FilesCursorInvalid = ApiError.define({
  tag: "FilesCursorInvalid",
  status: 400,
  message: "This page cursor is not valid. Start again from the first page.",
});
export type FilesCursorInvalid = typeof FilesCursorInvalid.Type;

export const maxFilesPageSize = 100;
export const defaultFilesPageSize = 50;

export const FileApp = Schema.Struct({ id: AppId, name: Schema.NullOr(Schema.String) });

export const FileEntry = Schema.Struct({
  id: Schema.String,
  contentType: Schema.String,
  size: Schema.Int,
  sha256: Schema.String,
  createdAt: Schema.String,
  expiresAt: Schema.String,

  app: Schema.NullOr(FileApp),
});
export type FileEntry = typeof FileEntry.Type;

export const FilesPage = Schema.Struct({
  files: Schema.Array(FileEntry),

  next: Schema.NullOr(Schema.String),

  apps: Schema.Array(Schema.Struct({ id: AppId, name: Schema.String })),

  canDelete: Schema.Boolean,
});
export type FilesPage = typeof FilesPage.Type;

const organization = { organization: OrganizationReference };
const errors = [OrganizationForbidden, FilesUnavailable, StorageError];

export const HostedOrganizationFiles = HttpApiGroup.make("organizationFiles")
  .add(
    HttpApiEndpoint.get("list", "/api/organizations/:organization/files", {
      params: organization,
      query: {
        limit: Schema.optional(
          Schema.FiniteFromString.check(
            Schema.isInt(),
            Schema.isBetween({ minimum: 1, maximum: maxFilesPageSize }),
          ),
        ),
        after: Schema.optional(Schema.NonEmptyString),
        app: Schema.optional(AppId),
      },
      success: FilesPage,
      error: [...errors, FilesCursorInvalid],
    }).annotate(RequiredAction, "read"),
  )
  .add(
    HttpApiEndpoint.get("get", "/api/organizations/:organization/files/:handle/details", {
      params: { ...organization, handle: Schema.NonEmptyString },
      success: FileEntry,
      error: [...errors, FileNotFound],
    }).annotate(RequiredAction, "read"),
  )
  .add(
    HttpApiEndpoint.delete("delete", "/api/organizations/:organization/files/:handle", {
      params: { ...organization, handle: Schema.NonEmptyString },
      success: HttpApiSchema.NoContent,
      error: [...errors, FileNotFound],
    }).annotate(RequiredAction, "manage"),
  )
  .middleware(RequireOrganization);
