import { expect } from "@effect/vitest";
import { property, tests } from "@executor-js/lab";
import { NodeServices } from "@effect/platform-node";
import { Cause, Effect, Layer, Path, Schema, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import { destinations, type Destination } from "../src/contracts/release.ts";
import type { ProductManifest } from "../src/contracts/products.ts";
import { PublishFailed, publisher } from "../src/implementation/publish.ts";
import declarations from "./release-destinations.verifies.ts";

const repositoryRoot = Effect.flatMap(Path.Path, (path) =>
  path.fromFileUrl(new URL("../..", import.meta.url)),
).pipe(
  Effect.map((root) => root.replace(/\/$/u, "")),
  Effect.orDie,
);

const commands = {
  decide: ["decide", "--mode", "candidate"],
  finish: ["finish", "--version", "2.0.0-beta.1", "--work", "work"],
  publish: [
    "publish",
    "--manifest",
    "manifest.json",
    "--assets",
    "assets",
    "--work",
    "work",
    "--notes",
    "notes.md",
  ],
  "job-report": ["job-report", "--run", "run-1", "--job", "linux"],
  record: [
    "record",
    "--run",
    "run-1",
    "--path",
    "inline",
    "--version",
    "2.0.0-beta.1",
    "--commit",
    "a".repeat(40),
    "--outcome",
    "failed",
  ],
  records: ["records"],
  due: ["due", "--event", "push"],
  unlock: ["unlock", "--run", "run-1"],
  "next-version": ["next-version"],
} as const;

const runRelease = (command: keyof typeof commands, destination: string) =>
  Effect.gen(function* () {
    const root = yield* repositoryRoot;
    const processes = yield* ChildProcessSpawner.ChildProcessSpawner;
    const child = yield* processes.spawn(
      ChildProcess.make(
        process.execPath,
        [
          `${root}/ci/src/cli.ts`,
          "release",
          ...commands[command].slice(0, 1),
          "--destination",
          destination,
          ...commands[command].slice(1),
        ],
        {
          cwd: root,
          env: { PATH: process.env.PATH ?? "", HOME: root, NO_COLOR: "1" },
          extendEnv: false,
          stdin: "ignore",
          stdout: "pipe",
          stderr: "pipe",
        },
      ),
    );
    const [stdout, stderr, exitCode] = yield* Effect.all(
      [
        child.stdout.pipe(Stream.decodeText(), Stream.mkString),
        child.stderr.pipe(Stream.decodeText(), Stream.mkString),
        child.exitCode,
      ],
      { concurrency: "unbounded" },
    );
    return { output: `${stdout}${stderr}`, exitCode: Number(exitCode) };
  }).pipe(Effect.scoped);

const forkOwned: Destination = {
  ...destinations.public,
  releaseRepository: "ashutoshpw/executor",
  feedRepository: "ashutoshpw/executor",
  feedUrl: "https://github.com/ashutoshpw/executor/releases/download/executor-v2-desktop-updates",
  tapRepository: "ashutoshpw/homebrew-tap",
  image: "ghcr.io/ashutoshpw/executor-selfhost",
  exportRepository: "ashutoshpw/executor",
  npmRegistry: "https://registry.npmjs.org",
  npmPublishes: true,
};

const upstreamTargets = [
  "UsefulSoftwareCo/executor",
  "usefulsoftwareco/homebrew-tap",
  "ghcr.io/usefulsoftwareco/executor-selfhost",
  "https://github.com/UsefulSoftwareCo/executor/releases/download/executor-v2-desktop-updates",
  "https://executor.sh/updates",
  "https://registry.executor.sh",
] as const;
const forkTargets = [
  "ashutoshpw/executor",
  "ghcr.io/ashutoshpw/executor-selfhost",
  "https://github.com/ashutoshpw/executor/releases/download/executor-v2-desktop-updates",
  "https://registry.npmjs.org",
] as const;
const surfaces = [
  "releaseRepository",
  "feedRepository",
  "feedUrl",
  "tapRepository",
  "image",
  "exportRepository",
  "npmRegistry",
] as const;

const emptyManifest: ProductManifest = {
  format: 1,
  commit: "a".repeat(40),
  tree: "clean",
  version: "2.0.0-beta.7",
  products: [],
  missing: [],
  seconds: 0,
};

const attempt = (destination: Destination) =>
  Effect.gen(function* () {
    const root = yield* repositoryRoot.pipe(Effect.provide(NodeServices.layer));
    const spawned: Array<string> = [];
    const claimed: Array<string> = [];
    const refusingSpawner = Layer.succeed(
      ChildProcessSpawner.ChildProcessSpawner,
      ChildProcessSpawner.make((command) =>
        Effect.sync(() => spawned.push(JSON.stringify(command))).pipe(
          Effect.andThen(Effect.die("the publisher ran a command")),
        ),
      ),
    );
    const exit = yield* publisher({
      root,
      destination,
      manifest: emptyManifest,
      assets: "assets",
      images: {},
      commit: "a".repeat(40),
      work: "work",
      interruptAfter: undefined,
      releaseNotes: "",
      feedNotes: undefined,
      claim: Effect.sync(() => void claimed.push("claimed")),
    }).pipe(Effect.provide(refusingSpawner), Effect.provide(NodeServices.layer), Effect.exit);
    return { exit, spawned, claimed };
  });

tests(declarations, {
  "commands-refuse-upstream-destinations": property(
    { destination: Schema.Literals(["public", "rehearsal"]) },
    ({ destination }, { reached }) =>
      Effect.gen(function* () {
        reached(destination);
        const runs = yield* Effect.forEach(
          Object.keys(commands) as Array<keyof typeof commands>,
          (command) =>
            runRelease(command, destination).pipe(Effect.map((run) => [command, run] as const)),
          { concurrency: 5 },
        );
        for (const [command, run] of runs) {
          expect([command, run.exitCode]).toEqual([command, 1]);
          expect(run.output).toContain(
            `Release destination ${destination} targets upstream-owned surfaces (`,
          );
          expect(run.output).toContain("UsefulSoftwareCo/");
          expect(run.output).toContain("This fork publishes nowhere until fork-owned destinations");
          expect(run.output).not.toContain("decide  ");
        }
      }).pipe(Effect.provide(NodeServices.layer)),
    { runs: 6, mustReach: ["public", "rehearsal"] },
  ),
  "publisher-refuses-upstream-destinations": property(
    {
      surface: Schema.Literals(surfaces),
      target: Schema.Literals([...upstreamTargets, ...forkTargets]),
      publishes: Schema.Boolean,
    },
    ({ surface, target, publishes }, { reached }) =>
      Effect.gen(function* () {
        const destination: Destination = {
          ...forkOwned,
          [surface]: target,
          ...(surface === "npmRegistry" ? { npmPublishes: publishes } : {}),
        };
        const upstream = (upstreamTargets as ReadonlyArray<string>).includes(target);
        const refused = upstream && (surface !== "npmRegistry" || publishes);
        reached(refused ? `refuses ${surface}` : `goes on with ${surface}`);
        const { exit, spawned, claimed } = yield* attempt(destination);
        expect(spawned).toEqual([]);
        expect(claimed).toEqual([]);
        expect(exit._tag).toBe("Failure");
        if (exit._tag !== "Failure") return;
        const failure = Cause.squash(exit.cause);
        if (refused) {
          expect(failure).toBeInstanceOf(Error);
          const message = failure instanceof Error ? failure.message : "";
          expect(message).toContain(
            `Release destination ${destination.name} targets upstream-owned surfaces (`,
          );
          expect(message).toContain(target);
          expect(message).toContain("This fork publishes nowhere");
        } else {
          expect(failure).toBeInstanceOf(PublishFailed);
          expect(failure instanceof PublishFailed ? failure.step : "").toBe("preflight");
        }
      }),
    {
      runs: 120,
      mustReach: [
        ...surfaces.map((surface) => `refuses ${surface}`),
        ...surfaces.map((surface) => `goes on with ${surface}`),
      ],
    },
  ),
});
