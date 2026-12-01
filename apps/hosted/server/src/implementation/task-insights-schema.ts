import { Effect } from "effect";
import { SqlClient } from "effect/sql";

export const migrateTaskInsights = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`create table if not exists hosted_organization_task_settings (
    organization_id text primary key references organization(id) on delete cascade,
    record_arguments boolean not null default false,
    retention_days integer not null default 30 check (retention_days in (7, 30, 90)),
    extra_masked_keys text not null default '[]',
    updated_at timestamptz not null default now()
  )`;

  yield* sql`create table if not exists hosted_organization_setting_audit (
    id text primary key,
    organization_id text not null,
    actor_user_id text not null,
    setting text not null,
    change text not null,
    created_at timestamptz not null default now()
  )`;
  yield* sql`create index if not exists hosted_organization_setting_audit_organization
    on hosted_organization_setting_audit (organization_id, created_at desc)`;
});

export const migrateTaskInsightsResponses = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`alter table hosted_organization_task_settings
    add column if not exists record_responses boolean not null default false`;
});

export const migrateTaskInsightsDefaultOn = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`alter table hosted_organization_task_settings
    alter column record_arguments set default true`;
  yield* sql`alter table hosted_organization_task_settings
    alter column record_responses set default true`;
  yield* sql`update hosted_organization_task_settings as settings
    set record_responses = true
    where settings.record_arguments = true and settings.record_responses = false
      and not exists (
        select 1 from hosted_organization_setting_audit as audit
        where audit.organization_id = settings.organization_id
          and audit.setting = 'task_insights'
          and audit.change like '%"recordResponses"%'
      )`;
});
