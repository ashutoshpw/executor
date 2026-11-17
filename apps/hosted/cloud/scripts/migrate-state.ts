/**
 * Copy one stage's Alchemy state from the local store into the shared Cloudflare state store.
 * Run once per stack when a stage moves from a laptop to shared ownership, then delete the local
 * records so nothing applies against stale state.
 *
 *   bun run with:cloud node apps/hosted/cloud/scripts/migrate-state.ts \
 *     --stack executor-next-hosted --stage v2 --confirm-fork-state-migration [--delete-local]
 *
 * The fork's Cloudflare credentials come from .env.fork-production.op. The script
 * refuses to overwrite a stage that already has records in the shared store.
 */
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { layer } from "alchemy/Alchemist/Runtime";
import { store } from "alchemy/Alchemist/routes/state";
import { Config, Effect } from "effect";
import { parseArgs } from "node:util";
import { forkDeploymentScope } from "../src/infrastructure/fork-config.ts";

const { values } = parseArgs({
  options: {
    stack: { type: "string" },
    stage: { type: "string" },
    "delete-local": { type: "boolean", default: false },
    "confirm-fork-state-migration": { type: "boolean", default: false },
  },
});
const stack = values.stack;
const stage = values.stage;
if (!stack || !stage) throw new Error("--stack and --stage are required");

const program = Effect.gen(function* () {
  yield* forkDeploymentScope.pipe(Effect.orDie);
  const migrationScope = yield* Config.String("EXECUTOR_FORK_ALLOW_STATE_MIGRATION").pipe(
    Config.withDefault(""),
  );
  if (!values["confirm-fork-state-migration"] || migrationScope !== "ashutoshpw/executor")
    return yield* Effect.die(
      new Error(
        "State migration requires --confirm-fork-state-migration and EXECUTOR_FORK_ALLOW_STATE_MIGRATION=ashutoshpw/executor after the fork state store is verified.",
      ),
    );
  const local = yield* store({ backend: "local" });
  const shared = yield* store({ backend: "cloudflare" });
  const target = { stack, stage };

  const existing = yield* shared.list(target);
  if (existing.length > 0)
    return yield* Effect.fail(
      new Error(`${stack}/${stage} already has ${existing.length} records in the shared store`),
    );

  const fqns = yield* local.list(target);
  if (fqns.length === 0)
    return yield* Effect.fail(new Error(`${stack}/${stage} has no local state`));

  for (const fqn of fqns) {
    const value = yield* local.get({ ...target, fqn });
    if (value === undefined) continue;
    yield* shared.set({ ...target, fqn, value });
  }
  const output = yield* local.getOutput(target);
  if (output !== undefined) yield* shared.setOutput({ ...target, value: output });

  const copied = yield* shared.list(target);
  if (copied.length !== fqns.length)
    return yield* Effect.fail(
      new Error(`copied ${copied.length} of ${fqns.length} records; local state kept`),
    );
  yield* Effect.log(`${stack}/${stage}: copied ${copied.length} records to the shared store`);

  if (values["delete-local"]) {
    yield* local.deleteStack(target);
    yield* Effect.log(`${stack}/${stage}: deleted local records`);
  }
});

NodeRuntime.runMain(program.pipe(Effect.provide(layer()), Effect.scoped));
