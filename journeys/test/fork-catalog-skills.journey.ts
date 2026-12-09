import { expect } from "@effect/vitest";
import type { ApiDriver } from "@executor-js/lab";
import { Effect, Schema } from "effect";
import { greeterIndex } from "../src/implementation/fixtures.ts";
import { deployApp, greetingExamples, greetingSkill } from "../src/implementation/app-fixtures.ts";
import { journey, type HostedPerson } from "../src/implementation/harness.ts";
import { appsSkills, publicRegistry, unknownListing } from "../src/journeys/fork-catalog-skills.ts";
import {
  answers,
  createApp,
  decoded,
  frameworkVersion,
  workingCommit,
} from "./support/api-apps.ts";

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

const Listed = Schema.Array(Schema.Struct({ name: Schema.String, commit: Schema.String }));
const Snapshot = Schema.Struct({
  publication: Schema.Struct({ name: Schema.String, commit: Schema.String }),
  files: Schema.Array(Schema.Struct({ path: Schema.String, content: Schema.String })),
});

const currentClient = { "executor-wire-revision": "1" } as const;
const noSignIn = { credential: "none", headers: currentClient } as const;
const query = (parameters: Readonly<Record<string, string>>) =>
  new URLSearchParams(parameters).toString();

const publishGreeter = (api: ApiDriver, hosted: HostedPerson) =>
  Effect.gen(function* () {
    const slug = hosted.organization?.slug ?? "missing";
    const name = `@${slug}.executor.invalid/greeter`;
    const version = yield* frameworkVersion(api);
    const manifest = `${JSON.stringify({ name, description: "Greets people", private: true, type: "module", dependencies: { apps: version } }, null, 2)}\n`;
    const app = yield* createApp(api, "Greeter", {
      "index.ts": greeterIndex,
      "package.json": manifest,
    });
    const commit = yield* workingCommit(api, app.id);
    const published = yield* api.request("POST", `${api.base}/apps/${app.id}/publication`, {
      body: { commit },
      headers: currentClient,
    });
    yield* answers(published, 200);
    return { slug, name, commit, manifest };
  });

journey(publicRegistry, ({ api, hosted }) =>
  Effect.gen(function* () {
    const before = yield* api.request("GET", "/api/registry/apps", noSignIn);
    yield* answers(before, 200);
    expect(before.body).toEqual([]);

    const { name, commit, manifest } = yield* publishGreeter(api, hosted);

    const listed = yield* api.request("GET", "/api/registry/apps", noSignIn);
    yield* answers(listed, 200);
    const listings = yield* decoded(listed, Listed);
    expect(listings.map((listing) => [listing.name, listing.commit])).toEqual([[name, commit]]);
    const one = yield* api.request("GET", `/api/registry/apps?${query({ name })}`, noSignIn);
    yield* answers(one, 200);
    expect((yield* decoded(one, Listed)).map((listing) => listing.name)).toEqual([name]);

    const source = yield* api.request(
      "GET",
      `/api/registry/source?${query({ name, commit })}`,
      noSignIn,
    );
    yield* answers(source, 200);
    const snapshot = yield* decoded(source, Snapshot);
    expect(snapshot.publication).toEqual({ name, commit });
    expect(Object.fromEntries(snapshot.files.map((file) => [file.path, file.content]))).toEqual({
      "index.ts": greeterIndex,
      "package.json": manifest,
    });
    const file = yield* api.request(
      "GET",
      `/api/registry/file?${query({ name, commit, path: "index.ts" })}`,
      noSignIn,
    );
    yield* answers(file, 200);
    expect(file.text).toBe(greeterIndex);
  }),
);

journey(unknownListing, ({ api, hosted }) =>
  Effect.gen(function* () {
    const { slug, name, commit } = yield* publishGreeter(api, hosted);
    const elsewhere = `@${slug}.executor.invalid/farewell`;
    const probes = [
      [`/api/registry/source?${query({ name: elsewhere, commit })}`, "not-found"],
      [`/api/registry/source?${query({ name, commit: "0".repeat(40) })}`, "changed"],
      [`/api/registry/file?${query({ name, commit, path: "no-such-file.ts" })}`, "not-found"],
      [`/api/registry/file?${query({ name: elsewhere, commit, path: "index.ts" })}`, "not-found"],
    ] as const;
    for (const [probe, reason] of probes) {
      const refused = yield* api.request("GET", probe, noSignIn);
      yield* answers(refused, 400);
      expect(refused.body).toMatchObject({ _tag: "RegistryError", reason });
      expect(refused.body).not.toHaveProperty("files");
    }
    const none = yield* api.request(
      "GET",
      `/api/registry/apps?${query({ name: elsewhere })}`,
      noSignIn,
    );
    yield* answers(none, 200);
    expect(none.body).toEqual([]);
  }),
);
