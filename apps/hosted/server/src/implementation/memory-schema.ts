import { Effect } from "effect";
import { SqlClient } from "effect/sql";

export const migrateMemories = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  yield* sql`create table if not exists hosted_organization_memory_settings (
    organization_id text primary key references organization(id) on delete cascade,
    enabled boolean not null default false,
    updated_at timestamptz not null default now()
  )`;
  yield* sql`create table if not exists hosted_memories (
    id text primary key,
    scope text not null check (scope in ('personal', 'agent', 'organization')),
    owner_user_id text references "user"(id) on delete cascade,
    agent text,
    only_organization_id text references organization(id) on delete cascade,
    saved_organization_id text references organization(id) on delete set null,
    status text not null default 'active' check (status in ('active', 'suggested')),
    type text not null check (type in ('preference', 'fact', 'decision', 'procedure')),
    content text not null,
    topic text,
    review_on date,
    source text not null check (source in ('dashboard', 'agent')),
    source_agent text,
    author_user_id text references "user"(id) on delete set null,
    version integer not null default 1,
    created_at timestamptz not null default now(),
    updated_at timestamptz not null default now(),
    check ((scope = 'organization') = (owner_user_id is null)),
    check ((scope = 'agent') = (agent is not null)),
    check (scope <> 'organization' or only_organization_id is not null),
    check (scope = 'organization' or status = 'active')
  )`;
  yield* sql`create index if not exists hosted_memories_owner
    on hosted_memories (owner_user_id, updated_at desc) where owner_user_id is not null`;
  yield* sql`create index if not exists hosted_memories_only_organization
    on hosted_memories (only_organization_id, updated_at desc)
    where only_organization_id is not null`;
  yield* sql`create index if not exists hosted_memories_saved_organization
    on hosted_memories (saved_organization_id) where saved_organization_id is not null`;
  yield* sql`create index if not exists hosted_memories_author
    on hosted_memories (author_user_id) where author_user_id is not null`;
  yield* sql`create table if not exists hosted_memory_versions (
    memory_id text not null references hosted_memories(id) on delete cascade,
    version integer not null,
    type text not null,
    content text not null,
    topic text,
    review_on date,
    source text not null,
    source_agent text,
    editor_user_id text references "user"(id) on delete set null,
    created_at timestamptz not null default now(),
    primary key (memory_id, version)
  )`;
  yield* sql`create index if not exists hosted_memory_versions_editor
    on hosted_memory_versions (editor_user_id) where editor_user_id is not null`;
  yield* sql`alter table hosted_usage_tool_calls add column if not exists result_count integer`;
});
