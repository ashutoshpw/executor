import { expect } from "@effect/vitest";
import { Effect, Schema } from "effect";
import { deployApp, greetingExamples, greetingSkill } from "../src/implementation/app-fixtures.ts";
import { journey } from "../src/implementation/harness.ts";
import { appsSkills } from "../src/journeys/fork-catalog-skills.ts";

const Listing = Schema.Struct({
  catalogs: Schema.Array(
    Schema.Struct({
      skills: Schema.Array(Schema.Struct({ name: Schema.String })),
    }),
  ),
  unavailable: Schema.Array(Schema.String),
});
const Catalog = Schema.Struct({ skills: Schema.Array(Schema.Struct({ name: Schema.String })) });
const Read = Schema.Struct({
  content: Schema.String,
  files: Schema.Array(Schema.String),
});

const skillNames = (
  catalogs: ReadonlyArray<{ readonly skills: ReadonlyArray<{ name: string }> }>,
) => catalogs.flatMap((catalog) => catalog.skills.map((skill) => skill.name)).toSorted();

journey(appsSkills, ({ cli }) =>
  Effect.gen(function* () {
    const everything = yield* cli.run(["apps", "skills"]);
    expect(everything.exitCode).toBe(0);
    const before = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Listing))(
      everything.rawStdout,
    );
    expect(before.unavailable).toEqual([]);
    expect(skillNames(before.catalogs)).toEqual(["app-authoring", "code-mode", "executor"]);

    const greeter = yield* deployApp(cli, "Greeter", { skill: true });
    const listed = yield* cli.run(["apps", "skills", "--app", greeter.id]);
    expect(listed.exitCode).toBe(0);
    const catalog = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Catalog))(
      listed.rawStdout,
    );
    expect(catalog.skills.map((skill) => skill.name)).toEqual(["greeting"]);

    const read = yield* cli.run(["apps", "skills", "--app", greeter.id, "--name", "greeting"]);
    expect(read.exitCode).toBe(0);
    const skill = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Read))(read.rawStdout);
    expect(skill.content).toBe(greetingSkill);
    expect(skill.files.toSorted()).toEqual(["SKILL.md", "examples.md"]);
    const file = yield* cli.run([
      "apps",
      "skills",
      "--app",
      greeter.id,
      "--name",
      "greeting",
      "--file",
      "examples.md",
    ]);
    expect(file.exitCode).toBe(0);
    const examples = yield* Schema.decodeUnknownEffect(Schema.fromJsonString(Read))(file.rawStdout);
    expect(examples.content).toBe(greetingExamples);

    const unknownApp = yield* cli.run(["apps", "skills", "--app", "no-such-app"]);
    expect(unknownApp.exitCode).toBe(1);
    expect(unknownApp.stdout).toContain("No visible app has slug or ID no-such-app");
    expect(unknownApp.stdout).not.toContain("greeting");
    const unknownSkill = yield* cli.run([
      "apps",
      "skills",
      "--app",
      greeter.id,
      "--name",
      "farewell",
    ]);
    expect(unknownSkill.exitCode).toBe(1);
    expect(unknownSkill.stdout).not.toContain(greetingSkill.slice(0, 40));
    const unknownFile = yield* cli.run([
      "apps",
      "skills",
      "--app",
      greeter.id,
      "--name",
      "greeting",
      "--file",
      "no-such-file.md",
    ]);
    expect(unknownFile.exitCode).toBe(1);
    expect(unknownFile.stdout).not.toContain(greetingExamples.slice(0, 20));
  }),
);
