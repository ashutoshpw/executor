import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup } from "effect/http-api";
import { ApiError } from "@executor-js/utils/api-error";
import { GroupsUnavailable } from "./groups.ts";
import {
  OrganizationForbidden,
  OrganizationReference,
  RequireOrganization,
} from "./organization.ts";

export const TaskArgumentRetentionDays = Schema.Literals([7, 30, 90]);
export type TaskArgumentRetentionDays = typeof TaskArgumentRetentionDays.Type;
export const defaultTaskArgumentRetentionDays: TaskArgumentRetentionDays = 30;
export const maxExtraMaskedKeys = 50;
export const maxExtraMaskedKeyLength = 64;

export const TaskInsightsSettingsFields = Schema.Struct({
  recordArguments: Schema.Boolean,

  recordResponses: Schema.Boolean,
  retentionDays: TaskArgumentRetentionDays,

  extraMaskedKeys: Schema.Array(Schema.String),
});
export type TaskInsightsSettingsFields = typeof TaskInsightsSettingsFields.Type;

export const TaskInsightsSettingsUpdate = Schema.Struct({
  ...TaskInsightsSettingsFields.fields,
  recordResponses: Schema.optional(Schema.Boolean),
});
export type TaskInsightsSettingsUpdate = typeof TaskInsightsSettingsUpdate.Type;

export const TaskInsightsSettings = Schema.Struct({
  ...TaskInsightsSettingsFields.fields,

  available: Schema.Boolean,
});
export type TaskInsightsSettings = typeof TaskInsightsSettings.Type;

export const defaultTaskInsightsSettings: TaskInsightsSettingsFields = {
  recordArguments: true,
  recordResponses: true,
  retentionDays: defaultTaskArgumentRetentionDays,
  extraMaskedKeys: [],
};

export const TaskInsightsSettingsInvalid = ApiError.define({
  tag: "TaskInsightsSettingsInvalid",
  status: 400,
  message: `Use up to ${maxExtraMaskedKeys} names to mask, each 1 to ${maxExtraMaskedKeyLength} characters.`,
});
export type TaskInsightsSettingsInvalid = typeof TaskInsightsSettingsInvalid.Type;

const organization = { organization: OrganizationReference };
const errors = [OrganizationForbidden, GroupsUnavailable];

export const HostedTaskInsightsSettings = HttpApiGroup.make("taskInsightsSettings")
  .add(
    HttpApiEndpoint.get("get", "/api/organizations/:organization/task-insights-settings", {
      params: organization,
      success: TaskInsightsSettings,
      error: errors,
    }),
  )
  .add(
    HttpApiEndpoint.put("update", "/api/organizations/:organization/task-insights-settings", {
      params: organization,
      payload: TaskInsightsSettingsUpdate,
      success: TaskInsightsSettings,
      error: [...errors, TaskInsightsSettingsInvalid],
    }),
  )
  .middleware(RequireOrganization);
