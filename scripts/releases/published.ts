import { Config, Effect, Option, Schedule, Schema } from "effect";
import { FetchHttpClient, HttpClient, HttpClientResponse } from "effect/http";
import { ReleaseVersion, release } from "./config.ts";

const DistTags = Schema.Record(Schema.String, Schema.String);

class PublishedReleaseUnknown extends Schema.TaggedError<PublishedReleaseUnknown>()(
  "PublishedReleaseUnknown",
  { message: Schema.String },
) {}

const v2 = (tags: typeof DistTags.Type, name: string) =>
  Schema.decodeUnknownOption(ReleaseVersion)(tags[name]);

const released = (version: typeof ReleaseVersion.Type, packageName = "executor") => ({
  version,
  imageTag: version,
  tag: `${packageName}@${version}`,
});

export const publishedRelease = Effect.gen(function* () {
  const pinned = yield* Config.String("EXECUTOR_PUBLISHED_RELEASE").pipe(Config.option);
  if (Option.isSome(pinned))
    return released(
      yield* Schema.decodeUnknownEffect(ReleaseVersion)(pinned.value).pipe(
        Effect.mapError(
          () =>
            new PublishedReleaseUnknown({
              message: "EXECUTOR_PUBLISHED_RELEASE is not an Executor 2 release version",
            }),
        ),
      ),
    );
  const packageName = release.npmPackage;
  if (packageName === undefined)
    return yield* new PublishedReleaseUnknown({
      message: "No fork-owned npm package is configured; no npm release was queried.",
    });
  const tags = yield* HttpClient.get(
    `https://registry.npmjs.org/-/package/${encodeURIComponent(packageName)}/dist-tags`,
  ).pipe(
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap((response) => response.json),
    Effect.flatMap(Schema.decodeUnknownEffect(DistTags)),
    Effect.timeout(15_000),
    Effect.retry({ schedule: Schedule.exponential(1_000), times: 4 }),
  );
  const version = Option.orElse(v2(tags, "latest"), () => v2(tags, "beta"));
  if (Option.isNone(version))
    return yield* new PublishedReleaseUnknown({
      message: `npm's ${packageName} dist-tags name no Executor 2 release`,
    });
  return released(version.value, packageName);
}).pipe(Effect.provide(FetchHttpClient.layer));
