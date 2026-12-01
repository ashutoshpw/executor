import { parseArgs } from "node:util";
import * as NodeRuntime from "@effect/platform-node/NodeRuntime";
import { Array as Arr, Console, DateTime, Effect, Option } from "effect";
import { FetchHttpClient } from "effect/http";
import {
  DeployOutcome,
  deployEventsDataset,
  ingestDeployEvents,
} from "../src/infrastructure/deploy-events.ts";
import {
  deployEventOf,
  listSpansBetween,
  makeDeployHistory,
} from "../src/infrastructure/deploy-history.ts";
import { requireDeployEventsWriteScope } from "./deploy-events-scope.ts";

const repository = process.env.EXECUTOR_BACKFILL_REPOSITORY || "ashutoshpw/executor";
const concurrency = 8;

const program = Effect.gen(function* () {
  const { values } = parseArgs({
    options: {
      "dry-run": { type: "boolean", default: false },
      days: { type: "string", default: "90" },
      branch: { type: "string", default: process.env.EXECUTOR_BACKFILL_BRANCH || "v2" },
    },
  });
  if (!/^[1-9]\d*$/u.test(values.days)) return yield* Effect.die("Pass --days <whole days>");
  const now = yield* DateTime.now;
  const since = DateTime.subtract(now, { days: Number(values.days) });

  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository))
    return yield* Effect.die("EXECUTOR_BACKFILL_REPOSITORY must be owner/repo.");
  if (!/^[A-Za-z0-9_.-]+$/u.test(values.branch))
    return yield* Effect.die("Pass --branch <branch name>.");
  if (!values["dry-run"]) yield* Effect.sync(() => requireDeployEventsWriteScope(repository));

  const history = yield* makeDeployHistory(repository);
  const listed = yield* Effect.forEach(listSpansBetween(since, now), history.runsCreatedIn, {
    concurrency,
  });
  const runs = listed
    .flat()
    .filter((run) => run.head_branch === values.branch)
    .filter((run) => DateTime.isGreaterThanOrEqualTo(run.created_at, since));
  const attempts = runs.flatMap((run) =>
    Arr.makeBy(run.run_attempt, (index) => ({ run, number: index + 1 })),
  );
  const events = (yield* Effect.forEach(
    attempts,
    ({ run, number }) => deployEventOf(history, run, number),
    { concurrency },
  ))
    .filter(Option.isSome)
    .map((event) => event.value)
    .toSorted((a, b) => a.finishedAt.localeCompare(b.finishedAt));

  const outcomes = DeployOutcome.literals
    .map((outcome) => `${events.filter((event) => event.outcome === outcome).length} ${outcome}`)
    .join(", ");
  yield* Console.error(
    `${events.length} deploy attempts (${outcomes}) from ${runs.length} runs created since ${DateTime.formatIsoDate(since)}.`,
  );
  if (values["dry-run"]) {
    for (const event of events) yield* Console.log(JSON.stringify(event));
    return;
  }
  const dataset = yield* deployEventsDataset;
  for (const batch of Arr.chunksOf(events, 1000)) yield* ingestDeployEvents(batch);
  yield* Console.error(`Sent ${events.length} events to ${dataset}.`);
});

NodeRuntime.runMain(program.pipe(Effect.provide(FetchHttpClient.layer)));
