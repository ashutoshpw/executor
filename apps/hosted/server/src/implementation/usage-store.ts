import { AppId } from "@executor-js/sdk/core";
import { Cause, Clock, Effect, Semaphore } from "effect";
import type { SqlClient } from "effect/sql";
import { taskArgumentRetention } from "./task-insights-settings.ts";
import {
  UsageStore,
  type ArgumentRetention,
  type ScrubFields,
  type TaskCallRecord,
  type TaskCallsQuery,
  type TaskListQuery,
  type TaskSummary,
  type UsageAggregates,
  type UsageQuery,
  type UsageRange,
  type UsageToolCall,
} from "../contracts/usage.ts";

export const usageRetentionDays = 90;

const dayMillis = 24 * 60 * 60 * 1000;
const rangeMillis: Record<UsageRange, number> = {
  "24h": dayMillis,
  "7d": 7 * dayMillis,
  "30d": 30 * dayMillis,
};
const maxDuration = 2_147_483_647;
const separator = "\u001f";

const taskKey = `case when task_id is not null then 'task:' || task_id
  when mcp_session_id is not null then 'session:' || mcp_session_id
  when run_id is not null then 'run:' || run_id end`;

const epochMillis = (column: string) => `floor(extract(epoch from ${column}) * 1000)::bigint`;

const iso = (millis: number) => new Date(millis).toISOString();

const nullable = (value: unknown) => (value === null || value === undefined ? null : String(value));

interface TotalsRow {
  readonly calls: unknown;
  readonly failures: unknown;
  readonly successes: unknown;
  readonly agents: unknown;
  readonly apps: unknown;
  readonly avg_duration: unknown;
}
interface DayRow {
  readonly day: unknown;
  readonly calls: unknown;
  readonly failures: unknown;
}
interface AppRow {
  readonly app_id: unknown;
  readonly calls: unknown;
  readonly failures: unknown;
}
interface AgentRow {
  readonly agent_key: unknown;
  readonly label: unknown;
  readonly calls: unknown;
  readonly failures: unknown;
  readonly last_used: unknown;
}
interface ToolRow {
  readonly agent_key: unknown;
  readonly app_id: unknown;
  readonly tool_name: unknown;
  readonly calls: unknown;
}
interface FailureRow {
  readonly error_type: unknown;
  readonly total: unknown;
}
interface TaskRow {
  readonly task_key: unknown;
  readonly first_at: unknown;
  readonly last_at: unknown;
  readonly calls: unknown;
  readonly failures: unknown;
  readonly apps: unknown;
  readonly total_ms: unknown;
}
interface CallRow {
  readonly at: unknown;
  readonly app_id: unknown;
  readonly tool_name: unknown;
  readonly outcome: unknown;
  readonly error_type: unknown;
  readonly duration_ms: unknown;
  readonly task_id: unknown;
  readonly mcp_session_id: unknown;
  readonly run_id: unknown;
  readonly arguments: unknown;
  readonly response: unknown;
}

const keyCondition = (sql: SqlClient.SqlClient, key: string) => {
  if (key.startsWith("task:")) return sql`task_id = ${key.slice("task:".length)}`;
  if (key.startsWith("session:"))
    return sql`task_id is null and mcp_session_id = ${key.slice("session:".length)}`;
  if (key.startsWith("run:"))
    return sql`task_id is null and mcp_session_id is null and run_id = ${key.slice("run:".length)}`;
  return undefined;
};

export const makeSqlUsageStore = (
  database: Effect.Effect<SqlClient.SqlClient, unknown>,
): typeof UsageStore.Service => {
  const recordingLocks = new Map<
    string,
    { lock: ReturnType<typeof Semaphore.makeUnsafe>; users: number }
  >();
  const withRecordingLock = <A, E, R>(organization: string, effect: Effect.Effect<A, E, R>) =>
    Effect.suspend(() => {
      let entry = recordingLocks.get(organization);
      if (entry === undefined) {
        entry = { lock: Semaphore.makeUnsafe(1), users: 0 };
        recordingLocks.set(organization, entry);
      }
      const active = entry;
      active.users += 1;
      return active.lock
        .withPermits(1)(effect)
        .pipe(
          Effect.ensuring(
            Effect.sync(() => {
              active.users -= 1;
              if (active.users === 0) recordingLocks.delete(organization);
            }),
          ),
        );
    });

  const record = (call: UsageToolCall) =>
    Effect.gen(function* () {
      const sql = yield* database;
      yield* sql`insert into hosted_usage_tool_calls
        (at, organization_id, user_id, agent_key, agent_label, source, app_id, tool_name, outcome,
          error_type, duration_ms, task_id, mcp_session_id, run_id, arguments, response, result_count)
        values (${call.at.toISOString()}, ${call.organizationId}, ${call.userId}, ${call.agentKey},
          ${call.agentLabel}, ${call.source}, ${call.appId}, ${call.toolName}, ${call.outcome},
          ${call.errorType ?? null},
          ${Math.min(Math.max(Math.round(call.durationMs), 0), maxDuration)},
          ${call.taskId ?? null}, ${call.mcpSessionId ?? null}, ${call.runId ?? null},
          ${call.arguments ?? null}, ${call.response ?? null}, ${call.resultCount ?? null})`;
    }).pipe(
      Effect.catchCause((cause) =>
        Cause.hasInterrupts(cause)
          ? Effect.interrupt
          : Effect.logWarning("A usage record could not be written", cause),
      ),
    );

  const query = (input: UsageQuery) =>
    Effect.gen(function* () {
      const sql = yield* database;
      const since = iso((yield* Clock.currentTimeMillis) - rangeMillis[input.range]);
      const where = sql`organization_id = ${input.organization} and at >= ${since}${
        input.userId === undefined ? sql`` : sql` and user_id = ${input.userId}`
      }`;
      const [totals, daily, apps, agents, tools, failures] = yield* Effect.all([
        sql<TotalsRow>`select count(*) as calls,
            count(*) filter (where outcome = 'failure') as failures,
            count(*) filter (where outcome = 'success') as successes,
            count(distinct agent_key) as agents, count(distinct app_id) as apps,
            coalesce(avg(duration_ms), 0) as avg_duration
          from hosted_usage_tool_calls where ${where}`,
        sql<DayRow>`select to_char(at at time zone 'UTC', 'YYYY-MM-DD') as day, count(*) as calls,
            count(*) filter (where outcome = 'failure') as failures
          from hosted_usage_tool_calls where ${where} group by day order by day`,
        sql<AppRow>`select app_id, count(*) as calls,
            count(*) filter (where outcome = 'failure') as failures
          from hosted_usage_tool_calls where ${where}
          group by app_id order by calls desc, app_id limit 10`,
        sql<AgentRow>`select agent_key, (array_agg(agent_label order by at desc))[1] as label,
            count(*) as calls, count(*) filter (where outcome = 'failure') as failures,
            ${sql.unsafe(epochMillis("max(at)"))} as last_used
          from hosted_usage_tool_calls where ${where}
          group by agent_key order by calls desc, agent_key limit 25`,
        sql<ToolRow>`select agent_key, app_id, tool_name, calls from (
            select agent_key, app_id, tool_name, count(*) as calls,
              row_number() over (partition by agent_key order by count(*) desc, tool_name, app_id) as tool_rank
            from hosted_usage_tool_calls where ${where}
            group by agent_key, app_id, tool_name
          ) as ranked
          where tool_rank <= 5 order by calls desc, tool_name, app_id`,
        sql<FailureRow>`select error_type, count(*) as total from hosted_usage_tool_calls
          where ${where} and outcome = 'failure' and error_type is not null
          group by error_type order by total desc, error_type limit 10`,
      ]);
      const total = totals[0];
      const calls = total === undefined ? 0 : Number(total.calls);
      return {
        totals: {
          calls,
          failures: total === undefined ? 0 : Number(total.failures),
          successRate: calls === 0 || total === undefined ? 0 : Number(total.successes) / calls,
          activeAgents: total === undefined ? 0 : Number(total.agents),
          activeApps: total === undefined ? 0 : Number(total.apps),
          avgDurationMs: total === undefined ? 0 : Math.round(Number(total.avg_duration)),
        },
        daily: daily.map((row) => ({
          date: String(row.day),
          calls: Number(row.calls),
          failures: Number(row.failures),
        })),
        topApps: apps.map((row) => ({
          appId: AppId.make(String(row.app_id)),
          calls: Number(row.calls),
          failures: Number(row.failures),
        })),
        agents: agents.map((row) => ({
          agentKey: String(row.agent_key),
          label: String(row.label),
          calls: Number(row.calls),
          failures: Number(row.failures),
          lastUsedAt: new Date(Number(row.last_used)).toISOString(),
          topTools: tools
            .filter((tool) => tool.agent_key === row.agent_key)
            .map((tool) => ({
              appId: AppId.make(String(tool.app_id)),
              toolName: String(tool.tool_name),
              calls: Number(tool.calls),
            })),
        })),
        failureTypes: failures.map((row) => ({
          errorType: String(row.error_type),
          count: Number(row.total),
        })),
      } satisfies UsageAggregates;
    }).pipe(Effect.orDie);

  const tasks = (input: TaskListQuery) =>
    Effect.gen(function* () {
      const sql = yield* database;
      const since = iso((yield* Clock.currentTimeMillis) - rangeMillis[input.range]);
      const after = input.after;
      const rows = yield* sql<TaskRow>`select task_key,
          ${sql.unsafe(epochMillis("min(at)"))} as first_at,
          ${sql.unsafe(epochMillis("max(at)"))} as last_at,
          count(*) as calls, count(*) filter (where outcome = 'failure') as failures,
          string_agg(distinct app_id, chr(31) order by app_id) as apps,
          coalesce(sum(duration_ms), 0) as total_ms
        from (
          select *, ${sql.unsafe(taskKey)} as task_key from hosted_usage_tool_calls
          where organization_id = ${input.organization} and at >= ${since}
        ) as keyed
        where task_key is not null
        group by task_key
        ${
          after === undefined
            ? sql``
            : sql`having ${sql.unsafe(epochMillis("max(at)"))} < ${after.lastAt}
                or (${sql.unsafe(epochMillis("max(at)"))} = ${after.lastAt} and task_key > ${after.key})`
        }
        order by last_at desc, task_key
        limit ${input.limit}`;
      return rows.map((row): TaskSummary => ({
        key: String(row.task_key),
        firstAt: Number(row.first_at),
        lastAt: Number(row.last_at),
        calls: Number(row.calls),
        failures: Number(row.failures),
        appIds: String(row.apps).split(separator),
        totalDurationMs: Number(row.total_ms),
      }));
    }).pipe(Effect.orDie);

  const taskCalls = (input: TaskCallsQuery) =>
    Effect.gen(function* () {
      const sql = yield* database;
      const condition = keyCondition(sql, input.key);
      if (condition === undefined) return [] as ReadonlyArray<TaskCallRecord>;
      const since = iso((yield* Clock.currentTimeMillis) - rangeMillis[input.range]);
      const rows = yield* sql<CallRow>`select ${sql.unsafe(epochMillis("at"))} as at, app_id,
          tool_name, outcome, error_type, duration_ms, task_id, mcp_session_id, run_id,
          arguments, response
        from hosted_usage_tool_calls
        where organization_id = ${input.organization} and at >= ${since} and ${condition}
        order by hosted_usage_tool_calls.at, id
        limit ${input.limit}`;
      return rows.map((row): TaskCallRecord => ({
        at: Number(row.at),
        appId: String(row.app_id),
        toolName: String(row.tool_name),
        outcome: String(row.outcome) as TaskCallRecord["outcome"],
        errorType: nullable(row.error_type),
        durationMs: Number(row.duration_ms),
        taskId: nullable(row.task_id),
        sessionId: nullable(row.mcp_session_id),
        runId: nullable(row.run_id),
        arguments: nullable(row.arguments),
        response: nullable(row.response),
      }));
    }).pipe(Effect.orDie);

  const scrubArguments = (retention: ArgumentRetention, fields?: ScrubFields) => {
    const columns = [
      ...(fields === undefined || fields.arguments === true ? ["arguments"] : []),
      ...(fields === undefined || fields.response === true ? ["response"] : []),
    ];
    if (columns.length === 0) return Effect.void;
    const set = columns.map((column) => `${column} = null`).join(", ");
    const present = columns.map((column) => `${column} is not null`).join(" or ");
    return Effect.gen(function* () {
      const sql = yield* database;
      const now = yield* Clock.currentTimeMillis;
      const byDays = new Map<number, Array<string>>();
      for (const [organization, days] of retention.byOrganization)
        byDays.set(days, [...(byDays.get(days) ?? []), organization]);
      for (const [days, organizations] of byDays)
        yield* sql`update hosted_usage_tool_calls set ${sql.unsafe(set)}
          where (${sql.unsafe(present)}) and at < ${iso(now - days * dayMillis)}
            and ${sql.in("organization_id", organizations)}`;
      if (retention.defaultDays !== undefined) {
        const listed = [...retention.byOrganization.keys()];
        yield* sql`update hosted_usage_tool_calls set ${sql.unsafe(set)}
          where (${sql.unsafe(present)}) and at < ${iso(now - retention.defaultDays * dayMillis)}
            ${listed.length === 0 ? sql`` : sql`and not (${sql.in("organization_id", listed)})`}`;
      }
    });
  };

  const prune = Effect.gen(function* () {
    const sql = yield* database;
    const now = yield* Clock.currentTimeMillis;
    yield* sql`delete from hosted_usage_tool_calls
      where at < ${iso(now - usageRetentionDays * dayMillis)}`;
  });

  return {
    available: true,
    withRecordingLock,
    record,
    query,
    tasks,
    taskCalls,
    scrubArguments,
    prune,
  };
};

export const maintainUsageRecords = (store: typeof UsageStore.Service, sql: SqlClient.SqlClient) =>
  taskArgumentRetention(sql).pipe(
    Effect.flatMap((retention) => store.scrubArguments(retention)),
    Effect.andThen(store.prune),
  );
