import { Effect } from "effect";
import { SqlClient } from "effect/sql";

export const migrateUsageRecords = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`create table if not exists hosted_usage_tool_calls (
    id bigint generated always as identity primary key,
    at timestamptz not null,
    organization_id text not null references organization(id) on delete cascade,
    user_id text not null,
    agent_key text not null,
    agent_label text not null,
    source text not null,
    app_id text not null,
    tool_name text not null,
    outcome text not null check (outcome in ('success', 'failure', 'cancelled')),
    error_type text,
    duration_ms integer not null,
    task_id text,
    mcp_session_id text,
    run_id text,
    arguments text,
    response text
  )`;
  yield* sql`create index if not exists hosted_usage_tool_calls_organization_at
    on hosted_usage_tool_calls (organization_id, at desc)`;
  yield* sql`create index if not exists hosted_usage_tool_calls_user_at
    on hosted_usage_tool_calls (organization_id, user_id, at desc)`;
  yield* sql`create index if not exists hosted_usage_tool_calls_task
    on hosted_usage_tool_calls (organization_id, task_id) where task_id is not null`;
  yield* sql`create index if not exists hosted_usage_tool_calls_session
    on hosted_usage_tool_calls (organization_id, mcp_session_id) where mcp_session_id is not null`;
  yield* sql`create index if not exists hosted_usage_tool_calls_run
    on hosted_usage_tool_calls (organization_id, run_id) where run_id is not null`;
  yield* sql`create index if not exists hosted_usage_tool_calls_at
    on hosted_usage_tool_calls (at)`;
});
