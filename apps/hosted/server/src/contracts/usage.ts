import { AppId } from "@executor-js/sdk/core";
import { Context, Effect, Schema } from "effect";
import { HttpApiEndpoint, HttpApiGroup, OpenApi } from "effect/http-api";
import {
  OrganizationForbidden,
  OrganizationReference,
  RequireOrganization,
} from "./organization.ts";

export const CurrentApiKey = Context.Reference<string | undefined>("hosted/CurrentApiKey", {
  defaultValue: () => undefined,
});

export const CurrentToolArguments = Context.Reference<unknown>("hosted/CurrentToolArguments", {
  defaultValue: () => undefined,
});

export const UsageRange = Schema.Literals(["24h", "7d", "30d"]);
export type UsageRange = typeof UsageRange.Type;

export const UsageScope = Schema.Literals(["organization", "self"]);
export type UsageScope = typeof UsageScope.Type;

export type UsageOutcome = "success" | "failure" | "cancelled";

export interface UsageToolCall {
  readonly at: Date;
  readonly organizationId: string;
  readonly userId: string;

  readonly agentKey: string;

  readonly agentLabel: string;
  readonly source: string;
  readonly appId: string;
  readonly toolName: string;
  readonly outcome: UsageOutcome;
  readonly errorType?: string;
  readonly durationMs: number;

  readonly taskId?: string;

  readonly mcpSessionId?: string;

  readonly runId?: string;

  readonly arguments?: string;

  readonly response?: string;

  readonly resultCount?: number;
}

export const UsageTotals = Schema.Struct({
  calls: Schema.Number,
  failures: Schema.Number,
  successRate: Schema.Number,
  activeAgents: Schema.Number,
  activeApps: Schema.Number,
  avgDurationMs: Schema.Number,
});
export const UsageDay = Schema.Struct({
  date: Schema.String,
  calls: Schema.Number,
  failures: Schema.Number,
});
export const UsageApp = Schema.Struct({
  appId: AppId,
  appName: Schema.optional(Schema.String),
  calls: Schema.Number,
  failures: Schema.Number,
});
export const UsageAgentTool = Schema.Struct({
  appId: AppId,
  toolName: Schema.String,
  calls: Schema.Number,
});
export const UsageAgent = Schema.Struct({
  agentKey: Schema.String,
  label: Schema.String,
  calls: Schema.Number,
  failures: Schema.Number,

  lastUsedAt: Schema.String,
  topTools: Schema.Array(UsageAgentTool),
});
export const UsageFailureType = Schema.Struct({
  errorType: Schema.String,
  count: Schema.Number,
});

export const UsageAggregates = Schema.Struct({
  totals: UsageTotals,
  daily: Schema.Array(UsageDay),
  topApps: Schema.Array(UsageApp),
  agents: Schema.Array(UsageAgent),
  failureTypes: Schema.Array(UsageFailureType),
});
export type UsageAggregates = typeof UsageAggregates.Type;

export const UsageReport = Schema.Struct({
  available: Schema.Boolean,
  scope: UsageScope,
  range: UsageRange,
  ...UsageAggregates.fields,
});
export type UsageReport = typeof UsageReport.Type;

export interface ScrubFields {
  readonly arguments?: boolean;
  readonly response?: boolean;
}

export interface ArgumentRetention {
  readonly defaultDays?: number;
  readonly byOrganization: ReadonlyMap<string, number>;
}

export interface TaskSummary {
  readonly key: string;

  readonly firstAt: number;
  readonly lastAt: number;
  readonly calls: number;
  readonly failures: number;
  readonly appIds: ReadonlyArray<string>;
  readonly totalDurationMs: number;
}

export interface TaskListQuery {
  readonly organization: string;
  readonly range: UsageRange;
  readonly limit: number;

  readonly after?: { readonly lastAt: number; readonly key: string };
}

export interface TaskCallRecord {
  readonly at: number;
  readonly appId: string;
  readonly toolName: string;
  readonly outcome: UsageOutcome;
  readonly errorType: string | null;
  readonly durationMs: number;
  readonly taskId: string | null;
  readonly sessionId: string | null;
  readonly runId: string | null;
  readonly arguments: string | null;
  readonly response: string | null;
}

export interface TaskCallsQuery {
  readonly organization: string;
  readonly range: UsageRange;
  readonly key: string;
  readonly limit: number;
}

export interface UsageQuery {
  readonly organization: string;

  readonly userId?: string;
  readonly range: UsageRange;
}

export const UsageStore = Context.Reference<{
  readonly available: boolean;
  readonly record: (call: UsageToolCall) => Effect.Effect<void>;

  readonly withRecordingLock: <A, E, R>(
    organization: string,
    effect: Effect.Effect<A, E, R>,
  ) => Effect.Effect<A, E, R>;
  readonly query: (query: UsageQuery) => Effect.Effect<UsageAggregates>;

  readonly tasks: (query: TaskListQuery) => Effect.Effect<ReadonlyArray<TaskSummary>>;

  readonly taskCalls: (query: TaskCallsQuery) => Effect.Effect<ReadonlyArray<TaskCallRecord>>;

  readonly scrubArguments: (
    retention: ArgumentRetention,
    fields?: ScrubFields,
  ) => Effect.Effect<void, unknown>;

  readonly prune: Effect.Effect<void, unknown>;
}>("hosted/UsageStore", {
  defaultValue: () => ({
    available: false,
    record: () => Effect.void,
    withRecordingLock: (_organization, effect) => effect,
    query: () => Effect.succeed(emptyUsage),
    tasks: () => Effect.succeed([]),
    taskCalls: () => Effect.succeed([]),
    scrubArguments: () => Effect.void,
    prune: Effect.void,
  }),
});

export const emptyUsage: UsageAggregates = {
  totals: {
    calls: 0,
    failures: 0,
    successRate: 0,
    activeAgents: 0,
    activeApps: 0,
    avgDurationMs: 0,
  },
  daily: [],
  topApps: [],
  agents: [],
  failureTypes: [],
};

export const HostedUsage = HttpApiGroup.make("usage")
  .add(
    HttpApiEndpoint.get("get", "/api/organizations/:organization/usage", {
      params: { organization: OrganizationReference },
      query: { range: Schema.optional(UsageRange) },
      success: UsageReport,
      error: OrganizationForbidden,
    })
      .annotate(OpenApi.Summary, "Get tool usage")
      .annotate(
        OpenApi.Description,
        "Tool-call counts for the organization over the last 24 hours, 7 days (the default), or 30 days: totals, calls per day, the most used apps, and per-agent activity. Administrators see the whole organization; members see only their own calls. Returns available false when this instance keeps no usage records.",
      ),
  )
  .middleware(RequireOrganization);
