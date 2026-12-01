import { Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api";
import { ApiError } from "@executor-js/utils/api-error";
import { AppId } from "@executor-js/sdk/core";
import {
  OrganizationForbidden,
  OrganizationReference,
  RequireOrganization,
} from "./organization.ts";
import { UsageRange } from "./usage.ts";

export const maxTasksPageSize = 100;
export const defaultTasksPageSize = 25;

export const maxTaskCallFiles = 20;

export const maxTaskCalls = 1000;

export const TasksCursorInvalid = ApiError.define({
  tag: "TasksCursorInvalid",
  status: 400,
  message: "This page cursor is not valid. Start again from the first page.",
});
export type TasksCursorInvalid = typeof TasksCursorInvalid.Type;

export const TaskNotFound = ApiError.define({
  tag: "TaskNotFound",
  status: 404,
  message: "No calls were recorded for this task in the selected range.",
});
export type TaskNotFound = typeof TaskNotFound.Type;

export const TaskKind = Schema.Literals(["task", "session", "run"]);
export type TaskKind = typeof TaskKind.Type;

export const TaskApp = Schema.Struct({
  appId: AppId,
  appName: Schema.optional(Schema.String),
});

export const TaskSummary = Schema.Struct({
  key: Schema.String,
  kind: TaskKind,

  label: Schema.String,

  firstAt: Schema.String,
  lastAt: Schema.String,
  calls: Schema.Number,
  failures: Schema.Number,
  apps: Schema.Array(TaskApp),
  totalDurationMs: Schema.Number,
});
export type TaskSummary = typeof TaskSummary.Type;

export const TaskList = Schema.Struct({
  available: Schema.Boolean,
  range: UsageRange,
  tasks: Schema.Array(TaskSummary),

  next: Schema.NullOr(Schema.String),
});
export type TaskList = typeof TaskList.Type;

export const TaskCallFile = Schema.Struct({
  id: Schema.String,

  uri: Schema.String,
  contentType: Schema.NullOr(Schema.String),
  size: Schema.NullOr(Schema.Number),

  available: Schema.Boolean,
});
export type TaskCallFile = typeof TaskCallFile.Type;

export const TaskCall = Schema.Struct({
  at: Schema.String,
  appId: AppId,
  appName: Schema.optional(Schema.String),
  toolName: Schema.String,
  outcome: Schema.Literals(["success", "failure", "cancelled"]),
  errorType: Schema.NullOr(Schema.String),
  durationMs: Schema.Number,
  sessionId: Schema.NullOr(Schema.String),
  runId: Schema.NullOr(Schema.String),

  arguments: Schema.NullOr(Schema.String),

  response: Schema.NullOr(Schema.String),

  files: Schema.Array(TaskCallFile),
});
export type TaskCall = typeof TaskCall.Type;

export const TaskDetail = Schema.Struct({
  available: Schema.Boolean,
  range: UsageRange,
  key: Schema.String,
  kind: TaskKind,
  label: Schema.String,

  calls: Schema.Array(TaskCall),

  truncated: Schema.Boolean,
});
export type TaskDetail = typeof TaskDetail.Type;

const organization = { organization: OrganizationReference };
const errors = [OrganizationForbidden];

export const HostedTasks = HttpApiGroup.make("tasks")
  .add(
    HttpApiEndpoint.get("list", "/api/organizations/:organization/tasks", {
      params: organization,
      query: {
        range: Schema.optional(UsageRange),
        limit: Schema.optional(
          Schema.FiniteFromString.check(
            Schema.isInt(),
            Schema.isBetween({ minimum: 1, maximum: maxTasksPageSize }),
          ),
        ),
        after: Schema.optional(Schema.NonEmptyString),
      },
      success: TaskList,
      error: [...errors, TasksCursorInvalid],
    })
      .annotate(OpenApi.Summary, "List tasks")
      .annotate(
        OpenApi.Description,
        "Tool calls grouped by task, newest first, over the last 24 hours, 7 days (the default), or 30 days. Owners and admins only. Returns available false when this instance keeps no usage records.",
      ),
  )
  .add(
    HttpApiEndpoint.get("get", "/api/organizations/:organization/tasks/detail", {
      params: organization,
      query: { key: Schema.NonEmptyString, range: Schema.optional(UsageRange) },
      success: TaskDetail,
      error: [...errors, TaskNotFound],
    })
      .annotate(OpenApi.Summary, "Get a task")
      .annotate(
        OpenApi.Description,
        "The calls of one task in the order they were made, with masked arguments and responses when the organization records them, and the files they name. Owners and admins only.",
      ),
  )
  .middleware(RequireOrganization);
