/**
 * The fork-only `apps` framework build is served from each host's source checkout. These process
 * cases prove that release tooling refuses to publish or await the upstream `apps` package before
 * it can contact a registry.
 */
import { expect, layer } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { Effect, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

const registry = () => {
  let requests = 0;
  const server = createServer((_request, response) => {
    requests += 1;
    response.writeHead(404);
    response.end();
  });
  return Effect.acquireRelease(
    Effect.callback<{ url: string; requests: () => number }>((resume) => {
      server.listen(0, "127.0.0.1", () =>
        resume(
          Effect.succeed({
            url: `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
            requests: () => requests,
          }),
        ),
      );
    }),
    () =>
      Effect.callback<void>((resume) => {
        server.close(() => resume(Effect.void));
      }),
  );
};

const check = (url: string, flag: "" | "--allow-unpublished" | "--await" | "--publish") =>
  Effect.gen(function* () {
    const processes = yield* ChildProcessSpawner.ChildProcessSpawner;
    const child = yield* processes.spawn(
      ChildProcess.make(
        "node",
        ["scripts/releases/apps-published.ts", ...(flag === "" ? [] : [flag])],
        { env: { APPS_REGISTRY: url }, extendEnv: true },
      ),
    );
    const [output, exitCode] = yield* Effect.all(
      [child.all.pipe(Stream.decodeText(), Stream.mkString), child.exitCode],
      { concurrency: "unbounded" },
    );
    return { output, exitCode };
  }).pipe(Effect.scoped);

layer(NodeServices.layer)("fork apps release protection", (it) => {
  it.effect("every apps package mode stops before contacting npm", () =>
    Effect.gen(function* () {
      for (const flag of ["", "--allow-unpublished", "--publish", "--await"] as const) {
        const npm = yield* registry();
        const result = yield* check(npm.url, flag);
        expect(result.exitCode, flag).not.toBe(0);
        expect(result.output, flag).toContain("framework from this checkout");
        expect(result.output, flag).toContain("no npm request was made");
        if (flag === "--publish" || flag === "--await")
          expect(result.output, flag).toContain(
            "does not publish or await the upstream apps package",
          );
        else expect(result.output, flag).toContain("does not check the upstream apps package");
        expect(npm.requests(), flag).toBe(0);
      }
    }).pipe(Effect.scoped),
  );
});
