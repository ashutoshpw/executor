import {
  compareReleaseVersions,
  newerRelease,
  releaseChannel,
  ReleaseVersion,
} from "@executor-js/utils/release-version";
import { releaseRepository as defaultReleaseRepository } from "@executor-js/utils/release-notes";
import { SessionAuthentication } from "@executor-js/hosted-server/auth";
import { OrganizationReference } from "@executor-js/hosted-server/organization";
import { Clock, Config, Duration, Effect, Option, Ref, Schedule, Schema } from "effect";
import { HttpClient, HttpClientResponse, HttpServerRequest, HttpServerResponse } from "effect/http";

export class UpdateCheckNotRecorded extends Schema.TaggedError<UpdateCheckNotRecorded>()(
  "UpdateCheckNotRecorded",
  { reason: Schema.String },
) {}

export interface UpdateCheckStore {
  readonly location: string;
  readonly read: Effect.Effect<Option.Option<string>>;
  readonly write: (value: string) => Effect.Effect<void, UpdateCheckNotRecorded>;
}

export const UpdateAvailable = Schema.Struct({
  current: ReleaseVersion,
  available: ReleaseVersion,
  repository: Schema.String,
  image: Schema.optionalKey(Schema.String),
});
export type UpdateAvailable = typeof UpdateAvailable.Type;

const GitHubRelease = Schema.Struct({
  tag_name: Schema.String,
  draft: Schema.Boolean,
  prerelease: Schema.Boolean,
});
const GitHubReleases = Schema.Array(GitHubRelease);

const LastCheck = Schema.fromJsonString(
  Schema.Struct({
    checkedAt: Schema.Number,
    source: Schema.optionalKey(Schema.String),
    beta: Schema.optional(ReleaseVersion),
    latest: Schema.optional(ReleaseVersion),
  }),
);

const checkInterval = Duration.days(1);
const requestTimeout = Duration.seconds(5);

export const updateCheckDisabled = Config.Boolean("EXECUTOR_NO_UPDATE_CHECK").pipe(
  Config.withDefault(false),
);

const releaseRepository = Config.String("EXECUTOR_RELEASE_REPOSITORY").pipe(
  Config.withDefault(defaultReleaseRepository),
  Config.map((repository) => repository.replace(/\.git$/u, "").replace(/\/$/u, "")),
);
const releaseApiUrl = Config.String("EXECUTOR_RELEASE_API_URL").pipe(
  Config.withDefault("https://api.github.com"),
  Config.map((url) => url.replace(/\/+$/u, "")),
);
const containerImage = Config.String("EXECUTOR_CONTAINER_IMAGE").pipe(Config.option);

const validReleaseRepository = (repository: string) =>
  /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository) &&
  !["usefulsoftwareco/executor", "usefulsoftwareco/executor-next"].includes(
    repository.toLowerCase(),
  );

const validContainerImage = (image: string) =>
  /^ghcr\.io\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/u.test(image) &&
  !image.toLowerCase().startsWith("ghcr.io/usefulsoftwareco/");

const releasesFromGitHub = (releases: typeof GitHubReleases.Type) => {
  let beta: typeof ReleaseVersion.Type | undefined;
  let latest: typeof ReleaseVersion.Type | undefined;
  for (const release of releases) {
    if (release.draft || !release.tag_name.startsWith("executor@")) continue;
    const version = Option.getOrUndefined(
      Schema.decodeUnknownOption(ReleaseVersion)(release.tag_name.slice("executor@".length)),
    );
    if (version === undefined) continue;
    if (releaseChannel(version) === "beta" && release.prerelease) {
      if (beta === undefined || compareReleaseVersions(version, beta) > 0) beta = version;
    } else if (releaseChannel(version) === "latest" && !release.prerelease) {
      if (latest === undefined || compareReleaseVersions(version, latest) > 0) latest = version;
    }
  }
  return { beta, latest };
};

const askForReleases = (client: HttpClient.HttpClient, api: string, repository: string) =>
  client.get(`${api}/repos/${repository}/releases?per_page=100`).pipe(
    Effect.flatMap(HttpClientResponse.filterStatusOk),
    Effect.flatMap((response) => response.json),
    Effect.flatMap(Schema.decodeUnknownEffect(GitHubReleases)),
    Effect.timeout(requestTimeout),
    Effect.map(releasesFromGitHub),
  );

export const selfHostUpdateCheck = (client: HttpClient.HttpClient, store: UpdateCheckStore) =>
  Effect.gen(function* () {
    const found = yield* Ref.make(Option.none<UpdateAvailable>());
    const current = Option.flatMap(
      yield* Config.String("EXECUTOR_BUILD_VERSION").pipe(Config.option),
      Schema.decodeUnknownOption(ReleaseVersion),
    );
    if (Option.isNone(current) || (yield* updateCheckDisabled)) return Ref.get(found);
    const repository = yield* releaseRepository;
    if (!validReleaseRepository(repository)) {
      yield* Effect.logWarning(
        "Self-host update check is off: EXECUTOR_RELEASE_REPOSITORY must name a fork-owned GitHub repository.",
      );
      return Ref.get(found);
    }
    const api = yield* releaseApiUrl;
    const configuredImage = yield* containerImage;
    const image = Option.filter(configuredImage, validContainerImage);
    if (Option.isSome(configuredImage) && Option.isNone(image))
      yield* Effect.logWarning(
        "EXECUTOR_CONTAINER_IMAGE is not a fork-owned GHCR image; update instructions omit the pull command.",
      );
    const ask = askForReleases(client, api, repository);
    const unrecorded = yield* Ref.make(false);
    const record = (value: typeof LastCheck.Type) =>
      store.write(Schema.encodeSync(LastCheck)(value)).pipe(
        Effect.tapError((error) =>
          Ref.getAndSet(unrecorded, true).pipe(
            Effect.flatMap((already) =>
              already
                ? Effect.void
                : Effect.logWarning(
                    `Self-host update check is off: it cannot write its record to ${store.location} (${error.reason}), and checks for releases only once it can.`,
                  ),
            ),
          ),
        ),
        Effect.tap(() =>
          Ref.getAndSet(unrecorded, false).pipe(
            Effect.flatMap((was) =>
              was
                ? Effect.logInfo(
                    `Self-host update check is on again: it wrote its record to ${store.location}.`,
                  )
                : Effect.void,
            ),
          ),
        ),
      );
    const check = Effect.gen(function* () {
      const now = yield* Clock.currentTimeMillis;
      const saved = yield* store.read.pipe(
        Effect.flatMap((value) =>
          Option.isNone(value)
            ? Effect.succeedNone
            : Schema.decodeUnknownEffect(LastCheck)(value.value).pipe(Effect.option),
        ),
      );
      const last = Option.getOrUndefined(saved);
      const source = `${api}/repos/${repository}`;
      const sameSource = last !== undefined && last.source === source;
      const due =
        last === undefined ||
        last.source !== source ||
        now - last.checkedAt >= Duration.toMillis(checkInterval);
      const kept = {
        checkedAt: now,
        source,
        ...(sameSource && last?.beta !== undefined ? { beta: last.beta } : {}),
        ...(sameSource && last?.latest !== undefined ? { latest: last.latest } : {}),
      };
      const known = due
        ? yield* record(kept).pipe(
            Effect.andThen(ask),
            Effect.map((releases) => ({ checkedAt: now, source, ...releases })),
            Effect.tap(record),
            Effect.catchTag("UpdateCheckNotRecorded", () => Effect.succeed(kept)),
            Effect.catchCause(() =>
              Effect.logDebug("Self-host update check did not answer").pipe(Effect.as(kept)),
            ),
          )
        : last;
      const newer = newerRelease(current.value, known);
      yield* Ref.set(
        found,
        newer === undefined
          ? Option.none()
          : Option.some({
              current: current.value,
              available: newer,
              repository,
              ...(Option.isSome(image) ? { image: image.value } : {}),
            }),
      );
    }).pipe(Effect.catchCause(() => Effect.logDebug("Self-host update check did not answer")));
    yield* check.pipe(Effect.repeat(Schedule.spaced("1 hour")), Effect.forkScoped);
    return Ref.get(found);
  });

export const selfHostUpdateStatus = (found: Effect.Effect<Option.Option<UpdateAvailable>>) =>
  Effect.gen(function* () {
    const request = yield* HttpServerRequest.HttpServerRequest;
    const auth = yield* SessionAuthentication;
    const reference = Schema.decodeUnknownOption(OrganizationReference)(
      new URL(request.url, "http://localhost").searchParams.get("organization"),
    );
    const principal = yield* auth.current(new Headers(request.headers));
    if (principal === null || Option.isNone(reference))
      return HttpServerResponse.empty({ status: 401 });
    const organization = yield* auth.organization(reference.value);
    const { role } = yield* auth.membership(principal, organization.id);
    if (role === "member") return HttpServerResponse.empty({ status: 403 });
    return HttpServerResponse.jsonUnsafe(
      { update: Option.getOrNull(yield* found) },
      { headers: { "cache-control": "private, no-store" } },
    );
  }).pipe(Effect.catch(() => Effect.succeed(HttpServerResponse.empty({ status: 403 }))));
