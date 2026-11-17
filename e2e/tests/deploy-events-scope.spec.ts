/**
 * The event recorder and backfill can write production telemetry. A non-dry run must be explicitly
 * scoped to the repository whose fork-owned Axiom destination the operator confirmed, and must
 * refuse before it reads GitHub history when that scope is absent or mismatched.
 */
import { expect, layer } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Effect, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

const repository = "ashutoshpw/executor";

layer(NodeServices.layer, { excludeTestServices: true })("deploy event write scope", (it) => {
  it.effect(
    "the recorder and backfill refuse missing or mismatched scope before reading GitHub",
    () =>
      Effect.gen(function* () {
        const requests: Array<string> = [];
        const server = createServer((request, response) => {
          requests.push(request.url ?? "");
          response.writeHead(200, { "content-type": "application/json" });
          response.end(JSON.stringify({ total_count: 0, workflow_runs: [] }));
        });
        yield* Effect.acquireRelease(
          Effect.callback<void>((resume) => {
            server.listen(0, "127.0.0.1", () => resume(Effect.void));
          }),
          () =>
            Effect.callback<void>((resume) => {
              server.close(() => resume(Effect.void));
            }),
        );
        const api = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
        const processes = yield* ChildProcessSpawner.ChildProcessSpawner;

        for (const [script, args] of [
          ["apps/hosted/cloud/scripts/deploy-event.ts", []],
          ["apps/hosted/cloud/scripts/deploy-events-backfill.ts", ["--days", "1"]],
        ] as const)
          for (const scope of [undefined, "UsefulSoftwareCo/executor"] as const) {
            const child = yield* processes.spawn(
              ChildProcess.make("node", [script, ...args], {
                env: {
                  PATH: process.env.PATH ?? "",
                  GITHUB_API_URL: api,
                  GITHUB_TOKEN: "synthetic-token",
                  GITHUB_REPOSITORY: repository,
                  DEPLOY_RUN_ID: "4242",
                  DEPLOY_RUN_ATTEMPT: "1",
                  AXIOM_DEPLOY_EVENTS_URL: `${api}/axiom`,
                  AXIOM_TOKEN: "synthetic-token",
                  ...(scope === undefined ? {} : { EXECUTOR_FORK_DEPLOYMENT_SCOPE: scope }),
                },
                extendEnv: false,
              }),
            );
            const [output, exitCode] = yield* Effect.all(
              [child.all.pipe(Stream.decodeText(), Stream.mkString), child.exitCode],
              { concurrency: "unbounded" },
            );
            expect(exitCode, output).not.toBe(0);
            expect(output).toContain(
              `Set EXECUTOR_FORK_DEPLOYMENT_SCOPE=${repository} only after confirming the fork-owned Axiom destination and token`,
            );
            expect(requests).toEqual([]);
          }
      }).pipe(Effect.scoped),
  );
});
