/** The workspace checker must follow the remote default branch and preserve worktree contents. */
import { expect, layer } from "@effect/vitest";
import * as NodeServices from "@effect/platform-node/NodeServices";
import { Effect, FileSystem, Path, Stream } from "effect";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

const run = (cwd: string, command: string, args: ReadonlyArray<string>) =>
  Effect.gen(function* () {
    const processes = yield* ChildProcessSpawner.ChildProcessSpawner;
    const child = yield* processes.spawn(
      ChildProcess.make(command, [...args], { cwd, extendEnv: true }),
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
  }).pipe(Effect.provide(NodeServices.layer), Effect.scoped);

const git = (cwd: string, ...args: ReadonlyArray<string>) => run(cwd, "git", args);

layer(NodeServices.layer)("Workspace checker", (it) => {
  it.effect("uses origin's v2 default and leaves dirty task work untouched", () =>
    Effect.scoped(
      Effect.gen(function* () {
        const fs = yield* FileSystem.FileSystem;
        const path = yield* Path.Path;
        const root = yield* fs.makeTempDirectoryScoped({ prefix: "executor-workspace-check-" });
        const remote = path.join(root, "origin.git");
        const primary = path.join(root, "primary");
        const linked = path.join(root, "worktrees", "task-config-check");
        const checker = path.resolve("scripts/workspace-check.sh");
        const requireSuccess = (result: ReturnType<typeof run>) =>
          result.pipe(
            Effect.tap((answer) =>
              Effect.sync(() => expect(answer.exitCode, answer.output).toBe(0)),
            ),
          );

        yield* requireSuccess(git(root, "init", "--bare", remote));
        yield* requireSuccess(run(remote, "git", ["symbolic-ref", "HEAD", "refs/heads/v2"]));
        yield* requireSuccess(git(root, "init", `--initial-branch=v2`, primary));
        yield* requireSuccess(git(primary, "config", "user.name", "Workspace Fixture"));
        yield* requireSuccess(git(primary, "config", "user.email", "workspace@example.test"));
        yield* fs.writeFileString(path.join(primary, "README.md"), "fixture\n");
        yield* requireSuccess(git(primary, "add", "-A"));
        yield* requireSuccess(git(primary, "commit", "-m", "fixture"));
        yield* requireSuccess(git(primary, "remote", "add", "origin", remote));
        yield* requireSuccess(git(primary, "push", "-u", "origin", "v2"));

        const defaultCheck = yield* run(primary, "bash", [checker, "--default"]);
        expect(defaultCheck.exitCode, defaultCheck.output).toBe(0);
        expect(defaultCheck.output).toContain("Default branch: v2");

        yield* fs.makeDirectory(path.dirname(linked), { recursive: true });
        yield* requireSuccess(
          git(
            primary,
            "worktree",
            "add",
            "--track",
            "-b",
            "task/config-check",
            linked,
            "origin/v2",
          ),
        );
        const taskCheck = yield* run(linked, "bash", [checker, "--task"]);
        expect(taskCheck.exitCode, taskCheck.output).toBe(0);
        expect(taskCheck.output).toContain("Branch: task/config-check");

        const wrongMode = yield* run(linked, "bash", [checker, "--default"]);
        expect(wrongMode.exitCode).not.toBe(0);
        expect(wrongMode.output).toContain("Use the primary checkout");

        const defaultWithTaskBase = yield* run(primary, "env", [
          "EXECUTOR_WORKSPACE_BASE=origin/task-only-base",
          "bash",
          checker,
          "--default",
        ]);
        expect(defaultWithTaskBase.exitCode, defaultWithTaskBase.output).toBe(0);
        expect(defaultWithTaskBase.output).toContain("Compared with origin/v2: 0 ahead, 0 behind");

        const preserved = path.join(linked, "unfinished.txt");
        yield* fs.writeFileString(preserved, "keep this work\n");
        const dirtyCheck = yield* run(linked, "bash", [checker, "--task"]);
        expect(dirtyCheck.exitCode).not.toBe(0);
        expect(dirtyCheck.output).toContain("Uncommitted work must be assigned");
        expect(yield* fs.readFileString(preserved)).toBe("keep this work\n");
      }),
    ),
  );
});
