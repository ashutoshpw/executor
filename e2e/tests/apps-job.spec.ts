/** `apps-job.ts` must stop before querying GitHub because this fork has no hosted release job. */
import { expect, layer } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Effect, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

layer(NodeServices.layer)("fork deploy protection", (it) => {
  it.effect("an unconfigured hosted deploy refuses before a GitHub API request", () =>
    Effect.gen(function* () {
      let requests = 0;
      const server = createServer((_request, response) => {
        requests += 1;
        response.writeHead(404);
        response.end();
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
      const child = yield* processes.spawn(
        ChildProcess.make("node", ["scripts/releases/apps-job.ts"], {
          env: {
            GITHUB_API_URL: api,
            GITHUB_REPOSITORY: "ashutoshpw/executor",
            GITHUB_RUN_ID: "4242",
            GITHUB_RUN_ATTEMPT: "1",
            GH_TOKEN: "synthetic-token",
          },
          extendEnv: true,
        }),
      );
      const [output, exitCode] = yield* Effect.all(
        [child.all.pipe(Stream.decodeText(), Stream.mkString), child.exitCode],
        { concurrency: "unbounded" },
      );
      expect(exitCode, output).not.toBe(0);
      expect(output).toContain("Hosted deployment is not configured for this fork");
      expect(output).toContain("no apps publication job was queried");
      expect(requests).toBe(0);
    }).pipe(Effect.scoped),
  );
});
