import { Effect, Option, Schema } from "effect";
import { HttpApiBuilder } from "effect/http-api";
import { SqlClient, type Statement } from "effect/sql";
import { HostedApi } from "../contracts/api.ts";
import { CurrentPrincipal, CurrentUserId } from "../contracts/auth.ts";
import { GroupDatabase } from "../contracts/groups.ts";
import {
  agentKey,
  maxMemoriesPerOwner,
  maxPendingSuggestions,
  maxSimilarMemories,
  maxTopicsListed,
  MemoryAgentRequired,
  memoryBrief,
  MemoryChanged,
  MemoryHasSecret,
  MemoryId,
  MemoryLimitReached,
  MemoryNotFound,
  memoryPage,
  MemoryReviewRequired,
  MemoryScope,
  MemorySource,
  MemoryStatus,
  MemoryType,
  MemoryUnavailable,
  OrganizationMemoryOff,
  profileTopic,
  topicKey,
  type Memory,
  type MemoryBrief,
  type MemoryPage,
  type SavedMemory,
  type MemoryVersion,
} from "../contracts/memories.ts";
import { CurrentOrganization, OrganizationForbidden } from "../contracts/organization.ts";
import { browserOnly } from "./access.ts";
import { mostSimilar, wordsToLookUp } from "./memory-similarity.ts";
import { maskText } from "./task-arguments.ts";

const maxSearchWords = 10;
const maxSimilarCandidates = 50;

interface Caller {
  readonly sql: SqlClient.SqlClient;
  readonly user: string;
  readonly organization: string;
  readonly dashboard: boolean;
  readonly reviewer: boolean;
}

const caller = Effect.gen(function* () {
  const sql = yield* Effect.flatten(GroupDatabase).pipe(
    Effect.mapError(() => new MemoryUnavailable()),
  );
  const access = yield* CurrentOrganization;
  const user = yield* CurrentUserId;
  if (user === undefined) return yield* new OrganizationForbidden();
  const dashboard = Option.isSome(yield* Effect.serviceOption(CurrentPrincipal));
  const found: Caller = {
    sql,
    user,
    organization: access.organization,
    dashboard,
    reviewer: dashboard && access.role !== "member",
  };
  return found;
});

const reviewer = Effect.gen(function* () {
  yield* browserOnly;
  const found = yield* caller;
  if (!found.reviewer) return yield* new OrganizationForbidden();
  return found;
});

const rowsOf =
  <A, I>(row: Schema.Codec<A, I>) =>
  <E, R>(statement: Effect.Effect<ReadonlyArray<unknown>, E, R>) =>
    statement.pipe(
      Effect.flatMap(Schema.decodeUnknownEffect(Schema.Array(row))),
      Effect.mapError(() => new MemoryUnavailable()),
    );
const written = <A, E, R>(statement: Effect.Effect<A, E, R>) =>
  Effect.mapError(statement, () => new MemoryUnavailable());
const inTransaction = <A, E, R>(sql: SqlClient.SqlClient, work: Effect.Effect<A, E, R>) =>
  sql
    .withTransaction(work)
    .pipe(Effect.catchTag("SqlError", () => Effect.fail(new MemoryUnavailable())));

const organizationMemoryOn = ({ sql, organization }: Caller) =>
  sql`exists (select 1 from hosted_organization_memory_settings
    where organization_id = ${organization} and enabled)`;

const reachable = (who: Caller, agent: string | undefined): Statement.Fragment => {
  const { sql, user, organization } = who;
  const agents = who.dashboard
    ? sql`true`
    : agent === undefined
      ? sql`m.scope <> 'agent'`
      : sql`(m.scope <> 'agent' or m.agent = ${agent})`;
  const suggestions = who.reviewer ? sql`true` : sql`m.author_user_id = ${user}`;
  return sql`(
    (m.owner_user_id = ${user}
      and (m.only_organization_id is null or m.only_organization_id = ${organization})
      and ${agents})
    or (m.scope = 'organization' and m.only_organization_id = ${organization}
      and ${organizationMemoryOn(who)}
      and (m.status = 'active' or ${suggestions}))
  )`;
};

const MemoryRow = Schema.Struct({
  id: MemoryId,
  scope: MemoryScope,
  agent: Schema.NullOr(Schema.String),
  status: MemoryStatus,
  type: MemoryType,
  topic: Schema.NullOr(Schema.String),
  content: Schema.String,
  review_on: Schema.NullOr(Schema.String),
  needs_checking: Schema.Boolean,
  only_here: Schema.Boolean,
  saved_id: Schema.NullOr(Schema.String),
  saved_name: Schema.NullOr(Schema.String),
  source: MemorySource,
  source_agent: Schema.NullOr(Schema.String),
  author_id: Schema.NullOr(Schema.String),
  author_name: Schema.NullOr(Schema.String),
  version: Schema.Int,
  created_ms: Schema.Number,
  updated_ms: Schema.Number,
});
const VersionRow = Schema.Struct({
  version: Schema.Int,
  type: MemoryType,
  topic: Schema.NullOr(Schema.String),
  content: Schema.String,
  review_on: Schema.NullOr(Schema.String),
  source: MemorySource,
  source_agent: Schema.NullOr(Schema.String),
  editor_id: Schema.NullOr(Schema.String),
  editor_name: Schema.NullOr(Schema.String),
  created_ms: Schema.Number,
});

const person = (id: string | null, name: string | null) =>
  id === null ? null : { id, name: name ?? "" };

const memoryOf = (row: typeof MemoryRow.Type): Memory => ({
  id: row.id,
  scope: row.scope,
  agent: row.agent,
  status: row.status,
  type: row.type,
  topic: row.topic,
  content: row.content,
  reviewOn: row.review_on,
  needsChecking: row.needs_checking,
  thisOrganizationOnly: row.only_here,
  savedIn: person(row.saved_id, row.saved_name),
  source: row.source,
  sourceAgent: row.source_agent,
  author: person(row.author_id, row.author_name),
  version: row.version,
  createdAt: new Date(row.created_ms),
  updatedAt: new Date(row.updated_ms),
});
const versionOf = (row: typeof VersionRow.Type): MemoryVersion => ({
  version: row.version,
  type: row.type,
  topic: row.topic,
  content: row.content,
  reviewOn: row.review_on,
  source: row.source,
  sourceAgent: row.source_agent,
  editor: person(row.editor_id, row.editor_name),
  createdAt: new Date(row.created_ms),
});

const needsChecking = (sql: SqlClient.SqlClient) =>
  sql`coalesce(m.review_on <= (now() at time zone 'utc')::date, false)`;

const memoriesWhere = ({ sql }: Caller, where: Statement.Fragment, rest: Statement.Fragment) =>
  sql`select m.id, m.scope, m.agent, m.status, m.type, m.topic, m.content, m.review_on::text as review_on,
      ${needsChecking(sql)} as needs_checking, m.only_organization_id is not null as only_here,
      saved.id as saved_id, saved.name as saved_name, m.source, m.source_agent,
      author.id as author_id, author.name as author_name, m.version,
      floor(extract(epoch from m.created_at) * 1000)::float8 as created_ms,
      floor(extract(epoch from m.updated_at) * 1000)::float8 as updated_ms
    from hosted_memories m
    left join organization saved on saved.id = m.saved_organization_id
    left join "user" author on author.id = m.author_user_id
    where ${where} ${rest}`.pipe(
    rowsOf(MemoryRow),
    Effect.map((rows) => rows.map(memoryOf)),
  );

const findMemory = (who: Caller, id: MemoryId, agent: string | undefined, lock = false) =>
  memoriesWhere(
    who,
    who.sql`m.id = ${id} and ${reachable(who, agent)}`,
    lock ? who.sql`for update of m` : who.sql``,
  ).pipe(
    Effect.flatMap(([memory]) =>
      memory === undefined ? Effect.fail(new MemoryNotFound()) : Effect.succeed(memory),
    ),
  );

const mayChange = (who: Caller, memory: Memory) =>
  memory.scope !== "organization" || memory.status === "suggested" || who.reviewer
    ? Effect.void
    : Effect.fail(new MemoryReviewRequired());

const refuseSecrets = (content: string) =>
  maskText(content) === content ? Effect.void : Effect.fail(new MemoryHasSecret());

const containing = (word: string) =>
  `%${word.replace(/[\\%_]/gu, (character) => `\\${character}`)}%`;
const searchWords = (search: string | undefined) =>
  [...new Set((search ?? "").toLowerCase().split(/\s+/u))]
    .filter((word) => word !== "")
    .slice(0, maxSearchWords)
    .map(containing);
const wordsFound = ({ sql }: Caller, words: ReadonlyArray<string>) =>
  sql`(${words
    .map((word) => sql`(case when m.content ilike ${word} then 1 else 0 end)`)
    .reduce((total, match) => sql`${total} + ${match}`)})`;

const count = (sql: SqlClient.SqlClient, where: Statement.Fragment) =>
  sql`select count(*)::int as total from hosted_memories where ${where}`.pipe(
    rowsOf(Schema.Struct({ total: Schema.Int })),
    Effect.map(([row]) => row?.total ?? 0),
  );

const readSettings = (who: Caller) =>
  who.sql`select ${organizationMemoryOn(who)} as enabled`.pipe(
    rowsOf(Schema.Struct({ enabled: Schema.Boolean })),
    Effect.map(([row]) => ({ organizationMemory: row?.enabled === true })),
  );

const recordVersion = (who: Caller, id: MemoryId, source: { readonly agent: string | null }) =>
  written(who.sql`insert into hosted_memory_versions
    (memory_id, version, type, topic, content, review_on, source, source_agent, editor_user_id)
    select id, version, type, topic, content, review_on,
      ${who.dashboard ? "dashboard" : "agent"}, ${source.agent}, ${who.user}
    from hosted_memories where id = ${id}`);

const keyOf = (agent: string | undefined) => (agent === undefined ? undefined : agentKey(agent));
const topicOf = (topic: string | null | undefined) =>
  topic === null || topic === undefined ? null : topicKey(topic);

const listable = (who: Caller, agent: string | undefined) => {
  const { sql } = who;
  const key = keyOf(agent);
  return who.dashboard && key !== undefined
    ? sql`(${reachable(who, key)} and (m.scope <> 'agent' or m.agent = ${key}))`
    : reachable(who, key);
};

const groups = ({ sql }: Caller) => ({
  preferences: sql`(m.type = 'preference' and m.topic is null)`,
  other: sql`(m.type <> 'preference' and m.topic is null)`,
  profile: sql`m.topic = ${profileTopic}`,
  "needs-checking": needsChecking(sql),
});

const topicsWhere = ({ sql }: Caller, where: Statement.Fragment, limit: number) =>
  sql`select m.topic as name, count(*)::int as memories from hosted_memories m
    where m.topic is not null and m.status = 'active' and ${where}
    group by m.topic order by max(m.updated_at) desc, m.topic limit ${limit + 1}`.pipe(
    rowsOf(Schema.Struct({ name: Schema.String, memories: Schema.Int })),
    Effect.map((rows) => ({ topics: rows.slice(0, limit), more: rows.length > limit })),
  );

const briefPart = (who: Caller, where: Statement.Fragment) =>
  memoriesWhere(
    who,
    who.sql`m.status = 'active' and ${where}`,
    who.sql`order by m.updated_at desc, m.id limit ${memoryBrief.memories + 1}`,
  ).pipe(
    Effect.map((found) => {
      const kept: Array<Pick<Memory, "scope" | "content" | "needsChecking">> = [];
      let characters = 0;
      for (const { scope, content, needsChecking } of found.slice(0, memoryBrief.memories)) {
        characters += content.length;
        if (characters > memoryBrief.characters) break;
        kept.push({ scope, content, needsChecking });
      }
      return { memories: kept, more: found.length > kept.length };
    }),
  );

const similarTo = (who: Caller, saved: Memory) => {
  const words = wordsToLookUp(saved.content).map(containing);
  const { sql } = who;
  return words.length === 0
    ? Effect.succeed([])
    : memoriesWhere(
        who,
        sql.and([
          reachable(who, saved.agent ?? undefined),
          sql`m.id <> ${saved.id}`,
          sql`m.scope = ${saved.scope}`,
          sql`m.agent is not distinct from ${saved.agent}`,
          sql.or(words.map((word) => sql`m.content ilike ${word}`)),
        ]),
        sql`order by ${wordsFound(who, words)} desc, m.updated_at desc, m.id
          limit ${maxSimilarCandidates}`,
      ).pipe(
        Effect.map((candidates) =>
          mostSimilar(saved.content, candidates, maxSimilarMemories).map(
            ({ id, version, content }) => ({ id, version, content }),
          ),
        ),
      );
};

const newMemoryId = Effect.sync(() =>
  MemoryId.make(`mem_${crypto.randomUUID().replaceAll("-", "")}`),
);

export const hostedMemoryHandlers = HttpApiBuilder.group(HostedApi, "memories", (handlers) =>
  handlers
    .handle("search", ({ query }) =>
      Effect.gen(function* () {
        const who = yield* caller;
        const { sql } = who;
        const words = searchWords(query.search);
        const limit = query.limit ?? memoryPage.default;
        const offset = query.offset ?? 0;
        const found = yield* memoriesWhere(
          who,
          sql.and([
            listable(who, query.agent),
            sql`m.status = ${query.status ?? "active"}`,
            ...(query.scope === undefined ? [] : [sql`m.scope = ${query.scope}`]),
            ...(query.type === undefined ? [] : [sql`m.type = ${query.type}`]),
            ...(query.topic === undefined ? [] : [sql`m.topic = ${topicKey(query.topic)}`]),
            ...(query.group === undefined ? [] : [groups(who)[query.group]]),
            ...(words.length === 0
              ? []
              : [sql.or(words.map((word) => sql`m.content ilike ${word}`))]),
          ]),
          sql`order by ${words.length === 0 ? sql`` : sql`${wordsFound(who, words)} desc,`} ${
            query.group === "needs-checking" ? sql`m.review_on,` : sql``
          } m.updated_at desc, m.id limit ${limit + 1} offset ${offset}`,
        );
        const page: MemoryPage = {
          memories: found.slice(0, limit),
          next: found.length > limit ? offset + limit : null,
        };
        return page;
      }),
    )
    .handle("save", ({ payload }) =>
      Effect.gen(function* () {
        const who = yield* caller;
        const { sql, user, organization } = who;
        const agent = keyOf(payload.agent);
        const shared = payload.scope === "organization";
        if (payload.scope === "agent" && agent === undefined)
          return yield* new MemoryAgentRequired();
        const content = payload.content.trim();
        yield* refuseSecrets(content);
        yield* refuseSecrets(payload.topic ?? "");
        if (shared && !(yield* readSettings(who)).organizationMemory)
          return yield* new OrganizationMemoryOff();
        const suggested = shared && !who.reviewer;
        const id = yield* newMemoryId;
        return yield* inTransaction(
          sql,
          Effect.gen(function* () {
            yield* written(
              sql`select pg_advisory_xact_lock(hashtextextended(${`memories:${shared ? organization : user}`}, 0))`,
            );
            const owned = shared
              ? sql`scope = 'organization' and only_organization_id = ${organization}`
              : sql`owner_user_id = ${user}`;
            if ((yield* count(sql, owned)) >= maxMemoriesPerOwner)
              return yield* new MemoryLimitReached({ limit: maxMemoriesPerOwner });
            if (
              suggested &&
              (yield* count(
                sql,
                sql`${owned} and status = 'suggested' and author_user_id = ${user}`,
              )) >= maxPendingSuggestions
            )
              return yield* new MemoryLimitReached({ limit: maxPendingSuggestions });
            const only = shared || payload.thisOrganizationOnly === true ? organization : null;
            yield* written(sql`insert into hosted_memories
              (id, scope, owner_user_id, agent, only_organization_id, saved_organization_id, status,
                type, topic, content, review_on, source, source_agent, author_user_id)
              values (${id}, ${payload.scope}, ${shared ? null : user},
                ${payload.scope === "agent" ? (agent ?? null) : null}, ${only}, ${organization},
                ${suggested ? "suggested" : "active"}, ${payload.type ?? "fact"},
                ${topicOf(payload.topic)}, ${content},
                ${payload.reviewOn ?? null}::date, ${who.dashboard ? "dashboard" : "agent"},
                ${agent ?? null}, ${user})`);
            yield* recordVersion(who, id, { agent: agent ?? null });
            const memory = yield* findMemory(who, id, agent).pipe(
              Effect.catchTag("MemoryNotFound", () => Effect.fail(new OrganizationMemoryOff())),
            );
            const saved: SavedMemory = { ...memory, similar: yield* similarTo(who, memory) };
            return saved;
          }),
        );
      }),
    )
    .handle("brief", ({ query }) =>
      Effect.gen(function* () {
        const who = yield* caller;
        const { sql } = who;
        const mine = listable(who, query.agent);
        const { preferences, profile, other } = groups(who);
        const listed = yield* topicsWhere(
          who,
          sql`${mine} and m.topic <> ${profileTopic}`,
          memoryBrief.topics,
        );
        const [rest] = yield* sql`select count(*)::int as total from hosted_memories m
          where m.status = 'active' and ${mine} and ${other}`.pipe(
          rowsOf(Schema.Struct({ total: Schema.Int })),
        );
        const brief: MemoryBrief = {
          preferences: yield* briefPart(who, sql`${mine} and ${preferences}`),
          profile: yield* briefPart(who, sql`${mine} and ${profile}`),
          topics: listed.topics,
          moreTopics: listed.more,
          otherMemories: rest?.total ?? 0,
        };
        return brief;
      }),
    )
    .handle("topics", ({ query }) =>
      Effect.gen(function* () {
        const who = yield* caller;
        const { sql } = who;
        return yield* topicsWhere(
          who,
          sql.and([
            listable(who, query.agent),
            ...(query.scope === undefined ? [] : [sql`m.scope = ${query.scope}`]),
          ]),
          maxTopicsListed,
        );
      }),
    )
    .handle("export", ({ query }) =>
      Effect.gen(function* () {
        const who = yield* caller;
        const { sql } = who;
        return {
          memories: yield* memoriesWhere(
            who,
            sql.and([
              reachable(who, keyOf(query.agent)),
              sql`m.status = 'active'`,
              ...(query.scope === undefined ? [] : [sql`m.scope = ${query.scope}`]),
            ]),
            sql`order by m.created_at, m.id`,
          ),
        };
      }),
    )
    .handle("agents", () =>
      Effect.gen(function* () {
        yield* browserOnly;
        const who = yield* caller;
        const { sql } = who;
        return {
          agents: yield* sql`select m.agent, count(*)::int as memories from hosted_memories m
            where m.scope = 'agent' and ${reachable(who, undefined)}
            group by m.agent order by m.agent`.pipe(
            rowsOf(Schema.Struct({ agent: Schema.String, memories: Schema.Int })),
          ),
        };
      }),
    )
    .handle("settings", () => Effect.flatMap(caller, readSettings))
    .handle("updateSettings", ({ payload }) =>
      Effect.gen(function* () {
        const who = yield* reviewer;
        const { sql, organization, user } = who;
        const enabled = payload.organizationMemory;
        yield* inTransaction(
          sql,
          Effect.gen(function* () {
            const before = yield* readSettings(who);
            if (before.organizationMemory === enabled) return;
            yield* written(sql`insert into hosted_organization_memory_settings
              (organization_id, enabled) values (${organization}, ${enabled})
              on conflict (organization_id) do update
                set enabled = excluded.enabled, updated_at = now()`);
            yield* written(sql`insert into hosted_organization_setting_audit
              (id, organization_id, actor_user_id, setting, change)
              values (${crypto.randomUUID()}, ${organization}, ${user}, 'memory',
                ${JSON.stringify({ organizationMemory: { from: !enabled, to: enabled } })})`);
          }),
        );
        return { organizationMemory: enabled };
      }),
    )
    .handle("update", ({ params, payload }) =>
      Effect.gen(function* () {
        const who = yield* caller;
        const { sql, organization } = who;
        const agent = keyOf(payload.agent);
        if (payload.content !== undefined) yield* refuseSecrets(payload.content.trim());
        yield* refuseSecrets(payload.topic ?? "");
        return yield* inTransaction(
          sql,
          Effect.gen(function* () {
            const before = yield* findMemory(who, params.memory, agent, true);
            yield* mayChange(who, before);
            if (before.version !== payload.version) return yield* new MemoryChanged();
            const onlyHere =
              before.scope === "organization" ||
              (payload.thisOrganizationOnly ?? before.thisOrganizationOnly);
            const reviewOn = payload.reviewOn === undefined ? before.reviewOn : payload.reviewOn;
            yield* written(sql`update hosted_memories set
                content = ${payload.content?.trim() ?? before.content},
                type = ${payload.type ?? before.type},
                topic = ${payload.topic === undefined ? before.topic : topicOf(payload.topic)},
                review_on = ${reviewOn}::date,
                only_organization_id = ${onlyHere ? organization : null},
                version = version + 1,
                updated_at = now()
              where id = ${params.memory}`);
            yield* recordVersion(who, params.memory, { agent: agent ?? null });
            return yield* findMemory(who, params.memory, agent);
          }),
        );
      }),
    )
    .handle("delete", ({ params, query }) =>
      Effect.gen(function* () {
        const who = yield* caller;
        const { sql } = who;
        return yield* inTransaction(
          sql,
          Effect.gen(function* () {
            const memory = yield* findMemory(who, params.memory, keyOf(query.agent), true);
            yield* mayChange(who, memory);
            yield* written(sql`delete from hosted_memories where id = ${params.memory}`);
            return { id: params.memory };
          }),
        );
      }),
    )
    .handle("versions", ({ params, query }) =>
      Effect.gen(function* () {
        const who = yield* caller;
        const { sql } = who;
        yield* findMemory(who, params.memory, keyOf(query.agent));
        return {
          versions:
            yield* sql`select v.version, v.type, v.topic, v.content, v.review_on::text as review_on,
              v.source, v.source_agent, editor.id as editor_id, editor.name as editor_name,
              floor(extract(epoch from v.created_at) * 1000)::float8 as created_ms
            from hosted_memory_versions v
            left join "user" editor on editor.id = v.editor_user_id
            where v.memory_id = ${params.memory} order by v.version desc`.pipe(
              rowsOf(VersionRow),
              Effect.map((rows) => rows.map(versionOf)),
            ),
        };
      }),
    )
    .handle("review", ({ params, payload }) =>
      Effect.gen(function* () {
        const who = yield* reviewer;
        const { sql } = who;
        return yield* inTransaction(
          sql,
          Effect.gen(function* () {
            const memory = yield* findMemory(who, params.memory, undefined, true);
            if (memory.scope !== "organization" || memory.status !== "suggested")
              return yield* new MemoryNotFound();
            if (memory.version !== payload.version) return yield* new MemoryChanged();
            if (payload.decision === "reject")
              yield* written(sql`delete from hosted_memories where id = ${params.memory}`);
            else {
              yield* written(sql`update hosted_memories
                set status = 'active', version = version + 1, updated_at = now()
                where id = ${params.memory}`);
              yield* recordVersion(who, params.memory, { agent: null });
            }
            return { id: params.memory, decision: payload.decision };
          }),
        );
      }),
    ),
);
