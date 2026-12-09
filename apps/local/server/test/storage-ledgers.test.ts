import { expect } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { property, tests } from "@executor-js/lab";
import { Effect, Exit, FileSystem, Schema } from "effect";
import { SqlClient } from "effect/sql";
import { openStorage } from "../src/implementation/storage.ts";
import declarations from "./storage-ledgers.verifies.ts";

const histories = ["fresh", "this-fork", "upstream-first", "current"] as const;

const readLedger = Effect.gen(function* () {
  const sql = yield* SqlClient.SqlClient;
  return yield* sql<{
    readonly migration_id: number;
    readonly name: string;
    readonly created_at: string;
  }>`select migration_id, name, created_at::text as created_at from private_local_migrations order by migration_id`;
});

const rows = (table: "local_file_handles" | "local_tool_calls") =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    return (yield* sql<{ readonly id: string }>`select id from ${sql(table)} order by id`).map(
      (row) => row.id,
    );
  }).pipe(Effect.catch(() => Effect.succeed([`${table} cannot be read`])));

const addFileHandle = (id: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`insert into local_file_handles (id, owner, state, content_type, expires_at)
      values (${id}, 'owner', 'pending', 'text/plain', now() + interval '1 day')`;
  });

const addToolCall = (id: string) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    yield* sql`insert into local_tool_calls (id, source, app_id, app_name, status, started_at)
      values (${id}, 'agent', 'app', 'App', 'succeeded', now())`;
  });

const opened = <A, E>(directory: string, use: Effect.Effect<A, E, SqlClient.SqlClient>) =>
  Effect.scoped(
    openStorage(directory).pipe(
      Effect.flatMap(({ sql }) => use.pipe(Effect.provideService(SqlClient.SqlClient, sql))),
    ),
  );

const leftBehind = (history: (typeof histories)[number]) =>
  Effect.gen(function* () {
    const sql = yield* SqlClient.SqlClient;
    if (history === "this-fork") {
      yield* sql`drop table local_tool_call_accounts`;
      yield* sql`drop table local_tool_calls`;
      yield* sql`delete from private_local_migrations where migration_id = 4`;
      yield* addFileHandle("handle-kept");
    }
    if (history === "upstream-first") {
      yield* sql`drop table local_file_handles`;
      yield* sql`delete from private_local_migrations where migration_id in (3, 4)`;
      yield* sql`insert into private_local_migrations (migration_id, name) values (3, 'tool_calls')`;
      yield* addToolCall("call-kept");
    }
    if (history === "current") {
      yield* addFileHandle("handle-kept");
      yield* addToolCall("call-kept");
    }
  });

const kept = (history: (typeof histories)[number]) => ({
  handles: history === "this-fork" || history === "current" ? ["handle-kept"] : [],
  calls: history === "upstream-first" || history === "current" ? ["call-kept"] : [],
});

const snapshot = Effect.gen(function* () {
  return {
    ledger: yield* readLedger,
    handles: yield* rows("local_file_handles"),
    calls: yield* rows("local_tool_calls"),
  };
});

const succeeds = (effect: Effect.Effect<unknown, unknown, SqlClient.SqlClient>) =>
  effect.pipe(Effect.exit, Effect.map(Exit.isSuccess));

const withNodeServices = <A, E, R>(effect: Effect.Effect<A, E, R>) =>
  effect.pipe(Effect.provide(NodeServices.layer));

tests(declarations, {
  "every-shipped-store-upgrades-keeping-its-data": property(
    { history: Schema.Literals(histories) },
    ({ history }, { reached, setup }) =>
      withNodeServices(
        Effect.gen(function* () {
          reached(history);
          const fs = yield* FileSystem.FileSystem;
          const directory = yield* fs.makeTempDirectoryScoped({
            prefix: "executor-storage-ledgers-",
          });
          if (history !== "fresh") {
            yield* fs.copy(setup, directory, { overwrite: true });
            yield* opened(directory, leftBehind(history));
          }

          const upgraded = yield* opened(
            directory,
            Effect.gen(function* () {
              const state = yield* snapshot;
              return {
                ...state,
                usable: {
                  handles: yield* succeeds(addFileHandle("handle-new")),
                  calls: yield* succeeds(addToolCall("call-new")),
                },
              };
            }),
          );
          expect(upgraded.ledger.map((row) => `${row.migration_id}_${row.name}`)).toEqual([
            "1_data_steps",
            "2_app_account_links",
            history === "upstream-first" ? "3_tool_calls" : "3_file_handles",
            "4_tool_calls",
          ]);
          expect(upgraded.handles).toEqual(kept(history).handles);
          expect(upgraded.calls).toEqual(kept(history).calls);
          expect(upgraded.usable).toEqual({ handles: true, calls: true });

          const restarted = yield* opened(directory, snapshot);
          expect(restarted.ledger).toEqual(upgraded.ledger);
          expect(restarted.handles).toEqual([...kept(history).handles, "handle-new"].toSorted());
          expect(restarted.calls).toEqual([...kept(history).calls, "call-new"].toSorted());
        }),
      ),
    {
      runs: 6,
      mustReach: [...histories],
      setup: withNodeServices(
        Effect.gen(function* () {
          const fs = yield* FileSystem.FileSystem;
          const template = yield* fs.makeTempDirectoryScoped({
            prefix: "executor-storage-template-",
          });
          yield* opened(template, Effect.void);
          return template;
        }),
      ),
    },
  ),
});
