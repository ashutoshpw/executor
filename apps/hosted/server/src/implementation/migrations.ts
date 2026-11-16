/** Schema ownership is separate even though auth and product share one Postgres database. */
import type { BetterAuthOptions } from "better-auth";
import { getMigrations } from "better-auth/db/migration";
import { createDataStepJournal } from "@executor-js/app-management/data-steps";
import { makeExecutorStorage, StorageMigrationFailed } from "@executor-js/sdk/core";
import { Effect, Schema } from "effect";
import { SqlClient } from "effect/sql";
import * as Migrator from "effect/sql/Migrator";
import { migrateProvisioning } from "./provisioning-schema.ts";
import { migrateGroups } from "./group-schema.ts";
import { migrateResourceAccess, removeGroupAccountConnections } from "./resource-schema.ts";
import { migrateOAuthClientAccess } from "./oauth-client-schema.ts";
import { migrateOrganizationRemovals } from "./organization-removal-schema.ts";
import { migrateApiKeyMemberships } from "./api-key-membership-schema.ts";
import { queueExecutorAppUpgrades } from "./executor-app-upgrades.ts";
import { migrateAppAccountLinks } from "./app-account-schema.ts";
import { migrateToolCallLog } from "./tool-call-log.ts";
import {
  migratePersonalAccountCompatibility,
  migratePersonalAccounts,
} from "./personal-account-schema.ts";
import { migrateFileHandleListing, migrateFileHandles } from "./file-handle-schema.ts";
import {
  migrateTaskInsights,
  migrateTaskInsightsDefaultOn,
  migrateTaskInsightsResponses,
} from "./task-insights-schema.ts";

/**
 * Migration failures stop startup; callers must not log the driver's secret-bearing cause. The
 * error keeps only what is safe to log from it: the tags along its cause chain and the first
 * Postgres SQLSTATE.
 */
export class HostedMigrationFailed extends Schema.TaggedError<HostedMigrationFailed>()(
  "HostedMigrationFailed",
  {
    stage: Schema.Literals(["auth", "product"]),
    causeTags: Schema.optionalKey(Schema.Array(Schema.String)),
    sqlState: Schema.optionalKey(Schema.String),
    migrationVersion: Schema.optionalKey(Schema.String),
  },
) {
  override get message() {
    const tags = this.causeTags?.join(" > ") ?? "unknown cause";
    return `${this.stage} migration failed${this.migrationVersion ? ` at executor version ${this.migrationVersion}` : ""}: ${tags}${this.sqlState ? ` (SQLSTATE ${this.sqlState})` : ""}`;
  }
}

/** A {@link HostedMigrationFailed} carrying only the safe parts of `cause`. */
export const migrationFailed =
  (stage: HostedMigrationFailed["stage"]) =>
  (cause: unknown): HostedMigrationFailed => {
    if (cause instanceof StorageMigrationFailed)
      return new HostedMigrationFailed({
        stage,
        causeTags: ["StorageMigrationFailed", ...cause.causeTags],
        ...(cause.sqlState === undefined ? {} : { sqlState: cause.sqlState }),
        ...(cause.migrationVersion === undefined
          ? {}
          : { migrationVersion: cause.migrationVersion }),
      });
    const causeTags: Array<string> = [];
    let sqlState: string | undefined;
    let current: unknown = cause;
    for (let depth = 0; depth < 8 && typeof current === "object" && current !== null; depth++) {
      const tag = Reflect.get(current, "_tag") ?? Reflect.get(current, "name");
      if (typeof tag === "string") causeTags.push(tag);
      const code = Reflect.get(current, "code");
      if (sqlState === undefined && typeof code === "string" && /^[0-9A-Z]{5}$/.test(code))
        sqlState = code;
      current = Reflect.get(current, "cause");
    }
    return new HostedMigrationFailed({
      stage,
      ...(causeTags.length > 0 ? { causeTags } : {}),
      ...(sqlState === undefined ? {} : { sqlState }),
    });
  };

/**
 * Apply an append-only list once, with completion recorded in the same SQL
 * transaction. The caller owns startup access or the hosted migration lock.
 */
export const migrateProductSteps = (
  table: "private_hosted_migrations" | "private_cloud_migrations" | "private_self_host_migrations",
  steps: Record<string, Effect.Effect<void, unknown, SqlClient.SqlClient>>,
) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    // Effect's Postgres migrator probes with ::regclass. Bootstrap explicitly
    // so a missing journal cannot abort the caller's enclosing transaction.
    yield* sql`create table if not exists ${sql(table)} (
      migration_id integer primary key,
      created_at timestamp with time zone not null default now(),
      name text not null
    )`;
    yield* Migrator.make({})({ table, loader: Migrator.fromRecord(steps) });
  }).pipe(
    Effect.catchDefect((error) =>
      error instanceof Migrator.MigrationError
        ? Effect.fail(migrationFailed("product")(error))
        : Effect.die(error),
    ),
    Effect.mapError(migrationFailed("product")),
  );

const hostedProductMigrationsBeforeCompatibility = migrateProductSteps(
  "private_hosted_migrations",
  {
    "1_baseline": Effect.gen(function* () {
      yield* migrateGroups;
      yield* migrateResourceAccess;
      yield* migrateProvisioning;
      yield* migrateOrganizationRemovals;
    }),
    "2_api_key_memberships": migrateApiKeyMemberships,
    "3_upgrade_executor_apps": queueExecutorAppUpgrades,
    // Additive: the journal for data steps the new server runs; the running server never reads it.
    "4_data_steps": createDataStepJournal("private_hosted"),
    // The template moved to routers and served framework lookups (#829, #841).
    "5_upgrade_executor_apps": queueExecutorAppUpgrades,
    // Step 5 skipped apps whose only change since deploying was the framework pin commit.
    "6_upgrade_pinned_executor_apps": queueExecutorAppUpgrades,
    // SDK 4.0.8 deleted every connection without a target, and these rows with them. The running
    // server records a target for every connection it creates.
    "7_require_connection_targets": Effect.gen(function* () {
      const sql = yield* SqlClient.SqlClient;
      yield* sql`alter table hosted_connection_access alter column target set not null`;
    }),
    // Additive: who may use each stored OAuth client; the running server never reads it.
    "8_oauth_client_access": migrateOAuthClientAccess,
    // App and user account links; profiles become user links. Runs after SDK 4.0.13, which keeps
    // the profiles.
    "9_app_account_links": migrateAppAccountLinks,
    // Preserve this fork's existing journal identity for installs that recorded it. The schema is
    // additive and older servers do not read these tables.
    "10_file_handles": migrateFileHandles,
    // Preserve the original fork's immutable journal identities. Effect's migrator skips every ID
    // at or below the latest recorded ID without comparing the stored name, so reusing these IDs
    // would silently omit completed file and task-insights steps on original fork installs.
    // Additive: an index for the Files page's newest-first listing; older servers never read it.
    "11_file_handle_listing": migrateFileHandleListing,
    // Additive: settings and their audit trail; no backfill, and older servers never read them.
    "12_task_insights": migrateTaskInsights,
    // Additive: whether tool-call responses are recorded; the running server never reads it.
    "13_task_insights_responses": migrateTaskInsightsResponses,
    // Recording is on by default: new column defaults, and organizations that opted into arguments
    // before responses existed record responses too. The running server writes every column.
    "14_task_insights_default_on": migrateTaskInsightsDefaultOn,
  },
);

// Commit the compatibility bridge before the shared-account backfill. PostgreSQL holds the table
// locks taken by CREATE TRIGGER until its transaction commits; this short step keeps those locks
// out of the bulk conversion and leaves the bridge installed if a later migration must retry.
const hostedPersonalAccountCompatibility = migrateProductSteps("private_hosted_migrations", {
  "15_personal_account_compatibility": migratePersonalAccountCompatibility,
});

// New upstream steps follow the immutable fork journal and the compatibility bridge.
const hostedProductMigrationsAfterCompatibility = migrateProductSteps("private_hosted_migrations", {
  // Accounts are no longer shared with groups; pending sign-ins for one are refused.
  "16_group_account_connections": removeGroupAccountConnections,
  // Additive: two tool-call tables, no backfill; the running server never reads them.
  "17_tool_call_log": migrateToolCallLog,
  // Convert the one-time shared-account snapshot after the online bridge is committed.
  "18_personal_accounts": migratePersonalAccounts,
});

/**
 * Explicit, serialized migration job. Better Auth owns its tables; FumaDB owns executor_*.
 * Auth additions commit independently. If product migration fails, rerun the job after repair.
 * This creates/upgrades Postgres schemas, never transfers data from SQLite or D1.
 */
export const migrateHostedDatabase = (
  options: BetterAuthOptions,
  additional: Effect.Effect<void, HostedMigrationFailed, SqlClient.SqlClient> = Effect.void,
) => migrateHostedSchemas(options, additional);

/**
 * Run both migrators and the caller's product steps under short, serialized transactions. The
 * compatibility bridge commits between the original fork journal and the incoming conversion.
 */
export const migrateHostedSchemas = (
  options: BetterAuthOptions,
  additional: Effect.Effect<void, HostedMigrationFailed, SqlClient.SqlClient> = Effect.void,
) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    const storage = yield* makeExecutorStorage({ provider: "postgresql" });
    const migrations = yield* Effect.tryPromise({
      try: () => getMigrations(options),
      catch: migrationFailed("auth"),
    });
    // Better Auth cannot repair unexpected required columns. Check that verdict
    // before applying migrations rather than discovering it on the next login.
    if (migrations.schemaProblems.length > 0)
      return yield* new HostedMigrationFailed({ stage: "auth" });
    // Better Auth runs against its own adapter. Keep it outside the product SQL transaction; in
    // self-host both adapters share PGlite, so holding a product transaction while Auth migrates
    // would make the independent adapter wait on that same database.
    yield* storage.checkMigration.pipe(Effect.mapError(migrationFailed("product")));
    yield* Effect.tryPromise({
      try: () => migrations.runMigrations(),
      catch: migrationFailed("auth"),
    });
    const migrationTransaction = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
      sql.withTransaction(
        Effect.gen(function* () {
          // Fail a deployment instead of waiting indefinitely behind live work.
          yield* sql`set local lock_timeout = '5s'`;
          yield* sql`set local statement_timeout = '60s'`;
          yield* sql`select pg_advisory_xact_lock(641028113)`;
          return yield* effect;
        }),
      );

    yield* migrationTransaction(
      Effect.gen(function* () {
        yield* storage.migrateTables.pipe(Effect.mapError(migrationFailed("product")));
        yield* hostedProductMigrationsBeforeCompatibility;
      }),
    );

    // CREATE TRIGGER takes write-conflicting table locks. Commit this small append-only step
    // before the account snapshot and its bulk updates, so the old server keeps writing while the
    // conversion runs and any later migration failure leaves the bridge in place.
    yield* migrationTransaction(hostedPersonalAccountCompatibility);

    yield* migrationTransaction(
      Effect.gen(function* () {
        yield* hostedProductMigrationsAfterCompatibility;
        yield* additional;
        // Index builds block writes to their tables until the enclosing transaction commits, and
        // runtime writers set no lock timeout. Build them last so they hold that lock only for
        // themselves, the version update and the commit.
        yield* storage.migrate.pipe(Effect.mapError(migrationFailed("product")));
      }),
    );
  });
