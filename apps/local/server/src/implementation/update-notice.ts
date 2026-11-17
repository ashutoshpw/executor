/**
 * Tell a person running the CLI that a newer fork release is available, and how this copy was
 * installed. The lookup uses this repository's GitHub Releases, never the upstream npm package.
 * `executor upgrade` installs on request. The desktop app updates itself.
 */
import {
  compareReleaseVersions,
  releaseChannel,
  ReleaseVersion,
} from "@executor-js/utils/release-version";
import { Clock, Config, Console, Duration, Effect, FileSystem, Option, Path, Schema } from "effect";
import * as NodeHttpClient from "@effect/platform-node/NodeHttpClient";
import { HttpClient, HttpClientResponse } from "effect/http";

const checkInterval = Duration.days(1);
const requestTimeout = Duration.seconds(5);

const GithubRelease = Schema.Struct({
  tag_name: Schema.String,
  draft: Schema.Boolean,
  prerelease: Schema.Boolean,
});
const GithubReleases = Schema.Array(GithubRelease);
const LastCheck = Schema.fromJsonString(
  Schema.Struct({
    checkedAt: Schema.Number,
    beta: Schema.optional(ReleaseVersion),
    latest: Schema.optional(ReleaseVersion),
  }),
);
type LastCheck = typeof LastCheck.Type;

/** Package managers whose global install replaces this copy; `executor upgrade` runs them. */
export const GlobalInstaller = Schema.Literals(["npm", "pnpm", "bun", "yarn"]);
export type GlobalInstaller = typeof GlobalInstaller.Type;
/** Runners that fetch the release each time instead of keeping an installed copy. */
export type OneShotRunner = "npx" | "bunx" | "pnpm dlx";
/**
 * How this copy was installed: a package manager, a one-shot runner, the install script's
 * standalone layout, Homebrew, or `unknown` when its location matches none of them.
 */
export type InstallMethod = GlobalInstaller | OneShotRunner | "standalone" | "brew" | "unknown";

/** Classify a CLI file's location by the directory layout each package manager uses. */
const classify = (location: string, npmPackage: string | undefined): InstallMethod => {
  const file = location.replaceAll("\\", "/").toLowerCase();
  const npmPackageBase = npmPackage?.split("/").at(-1)?.toLowerCase();
  if (/\/runtime\/versions\/[^/]+\/executor(?:\.exe)?$/u.test(file)) return "standalone";
  if (/\/cellar\/executor(?:-beta)?\//u.test(file)) return "brew";
  if (file.includes("/_npx/")) return "npx";
  if (
    /\/bunx-[^/]*executor@/u.test(file) ||
    (npmPackageBase !== undefined && file.includes("/bunx-") && file.includes(`${npmPackageBase}@`))
  )
    return "bunx";
  if (file.includes("/dlx/") && file.includes("/.pnpm/")) return "pnpm dlx";
  if (file.includes("/install/global/node_modules/")) return "bun";
  if (file.includes("/.pnpm/")) return "pnpm";
  if (/\/yarn\/(data\/)?global\/node_modules\//u.test(file)) return "yarn";
  // npm's global prefix: lib/node_modules on macOS and Linux, npm/node_modules on Windows.
  const npmPackagePath = npmPackage?.toLowerCase();
  if (
    npmPackagePath !== undefined &&
    file.includes(`/node_modules/${npmPackagePath}/`) &&
    /\/(lib|npm)\/node_modules\//u.test(file)
  )
    return "npm";
  return "unknown";
};

/**
 * How this CLI was installed, read from the file that started it: the npm launcher, the release
 * executable, or the script Node started. Command shims are often symlinks into the package, so
 * the real path is the one that shows the layout.
 */
export const installMethod = (entry: string | undefined) =>
  Effect.gen(function* () {
    if (entry === undefined) return "unknown" as const;
    const fs = yield* FileSystem.FileSystem;
    const real = yield* fs.realPath(entry).pipe(Effect.orElseSucceed(() => entry));
    const npmPackage = Option.getOrUndefined(yield* npmPackageName);
    return classify(real, npmPackage);
  });

export const isOneShot = (method: InstallMethod): method is OneShotRunner =>
  method === "npx" || method === "bunx" || method === "pnpm dlx";

/** The fork's release repository. Installers and the CLI share this override. */
export const releaseRepository = Config.schema(
  Schema.String.check(
    Schema.makeFilter(
      (repository) =>
        /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository) &&
        !["usefulsoftwareco/executor", "usefulsoftwareco/executor-next"].includes(
          repository.toLowerCase(),
        ),
      {
        message:
          "EXECUTOR_RELEASE_REPOSITORY must name an owned GitHub repository, not a UsefulSoftwareCo upstream repository.",
      },
    ),
  ),
  "EXECUTOR_RELEASE_REPOSITORY",
).pipe(
  Config.withDefault("ashutoshpw/executor"),
  Config.map((repository) => repository.replace(/\.git$/u, "").replace(/\/$/u, "")),
);

/** API base for GitHub Enterprise or a compatible read-only release mirror. */
const releaseApiUrl = Config.String("EXECUTOR_RELEASE_API_URL").pipe(
  Config.withDefault("https://api.github.com"),
  Config.map((url) => url.replace(/\/+$/u, "")),
);

/**
 * Package-manager updates are available only after an operator explicitly configures the fork's
 * package. The fork does not assume ownership of npm's `executor` package.
 */
export const npmPackageName = Config.schema(
  Schema.String.check(
    Schema.makeFilter(
      (value) =>
        value !== "executor" &&
        value !== "apps" &&
        value !== "@executor-js/apps" &&
        /^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/u.test(value),
      {
        message:
          "EXECUTOR_NPM_PACKAGE must name a fork-owned npm package, not the upstream executor or apps package.",
      },
    ),
  ),
  "EXECUTOR_NPM_PACKAGE",
).pipe(Config.option);

/** A Homebrew tap is also opt-in until the fork has an evidenced owned tap. */
export const homebrewTap = Config.schema(
  Schema.String.check(
    Schema.makeFilter(
      (value) =>
        /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(value) &&
        value.toLowerCase() !== "usefulsoftwareco/tap",
      {
        message:
          "EXECUTOR_HOMEBREW_TAP must name a fork-owned repository, not UsefulSoftwareCo/tap.",
      },
    ),
  ),
  "EXECUTOR_HOMEBREW_TAP",
).pipe(Config.option);

const installFromRelease = (repository: string) =>
  `install a versioned release from https://github.com/${repository}/releases`;

/** What to tell a person whose CLI is older than `version`. */
const updateCommand = (
  method: InstallMethod,
  version: typeof ReleaseVersion.Type,
  repository: string,
  packageName: Option.Option<string>,
  tap: Option.Option<string>,
) => {
  if (method === "standalone") return "Run: executor upgrade";
  if (isOneShot(method))
    return Option.match(packageName, {
      onSome: (name) => `Run it with: ${method} ${name}@${releaseChannel(version)}`,
      onNone: () => `No fork npm package is configured; ${installFromRelease(repository)}.`,
    });
  if (method === "brew")
    return Option.match(tap, {
      onSome: (name) =>
        `Run: brew upgrade ${name}/${releaseChannel(version) === "beta" ? "executor-beta" : "executor"}`,
      onNone: () => `No fork Homebrew tap is configured; ${installFromRelease(repository)}.`,
    });
  if (method === "npm" || method === "pnpm" || method === "bun" || method === "yarn")
    return Option.isSome(packageName)
      ? "Run: executor upgrade"
      : `No fork npm package is configured; ${installFromRelease(repository)}.`;
  return installFromRelease(repository);
};

const decodedTag = (tag: string) =>
  tag.startsWith("executor@")
    ? Schema.decodeUnknownOption(ReleaseVersion)(tag.slice("executor@".length))
    : Option.none();

const newest = (
  previous: typeof ReleaseVersion.Type | undefined,
  candidate: typeof ReleaseVersion.Type,
) =>
  previous === undefined || compareReleaseVersions(candidate, previous) > 0 ? candidate : previous;

/** Read this fork's published beta and stable releases from the GitHub Releases API. */
export const fetchReleases = (timeout: Duration.Input) =>
  Effect.gen(function* () {
    const repository = yield* releaseRepository;
    const api = yield* releaseApiUrl;
    if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository))
      return yield* Effect.fail(new Error("EXECUTOR_RELEASE_REPOSITORY must be owner/repo."));
    const releases = yield* HttpClient.get(`${api}/repos/${repository}/releases?per_page=100`).pipe(
      Effect.flatMap(HttpClientResponse.filterStatusOk),
      Effect.flatMap((response) => response.json),
      Effect.flatMap(Schema.decodeUnknownEffect(GithubReleases)),
      Effect.timeout(timeout),
      // node:http destroys an unanswered connection on timeout; an aborted fetch keeps the
      // process alive until the operating system gives up on connecting.
      Effect.provide(NodeHttpClient.layerNodeHttp),
    );
    let beta: typeof ReleaseVersion.Type | undefined;
    let latest: typeof ReleaseVersion.Type | undefined;
    for (const release of releases) {
      if (release.draft) continue;
      const version = Option.getOrUndefined(decodedTag(release.tag_name));
      if (version === undefined) continue;
      if (releaseChannel(version) === "beta" && release.prerelease) beta = newest(beta, version);
      else if (releaseChannel(version) === "latest" && !release.prerelease)
        latest = newest(latest, version);
    }
    return { beta, latest };
  });

/** The newest release this installation should move to, if any. */
export const newerRelease = (
  current: typeof ReleaseVersion.Type,
  known: {
    readonly beta?: typeof ReleaseVersion.Type | undefined;
    readonly latest?: typeof ReleaseVersion.Type | undefined;
  },
) => {
  // Beta installs move to stable once it is newer; stable installs never move to beta.
  const candidates =
    releaseChannel(current) === "beta" ? [known.latest, known.beta] : [known.latest];
  const [newer] = candidates
    .filter((version) => version !== undefined)
    .filter((version) => compareReleaseVersions(version, current) > 0)
    .sort((left, right) => compareReleaseVersions(right, left));
  return newer;
};

/** This build's release version, or none for development and commit builds. */
export const currentRelease = Config.schema(ReleaseVersion, "EXECUTOR_BUILD_VERSION").pipe(
  Config.option,
);
const checksDisabled = Config.Boolean("EXECUTOR_NO_UPDATE_CHECK").pipe(Config.withDefault(false));

/**
 * When a command has failed, say so if this CLI is older than the newest fork release: an old CLI
 * is a common cause. The lookup waits at most two seconds and never fails.
 */
export const outdatedCli = (entry: string | undefined) =>
  Effect.gen(function* () {
    const current = yield* currentRelease;
    if (Option.isNone(current) || (yield* checksDisabled)) return undefined;
    const newer = newerRelease(current.value, yield* fetchReleases(Duration.seconds(2)));
    if (newer === undefined) return undefined;
    return `This CLI (v${current.value}) is out of date; the latest fork release is v${newer}. ${updateCommand(yield* installMethod(entry), newer, yield* releaseRepository, yield* npmPackageName, yield* homebrewTap)}`;
  }).pipe(Effect.orElseSucceed(() => undefined));

/** Check at most daily, remember the answer in the data directory, and never delay or fail startup. */
export const updateNotice = (directory: string, entry: string | undefined) =>
  Effect.gen(function* () {
    const current = yield* currentRelease;
    const disabled = yield* checksDisabled;
    const ci = yield* Config.String("CI").pipe(Config.option);
    // Development and commit builds have no release version to compare.
    if (Option.isNone(current) || disabled || Option.isSome(ci)) return;
    const fs = yield* FileSystem.FileSystem;
    const path = yield* Path.Path;
    const file = path.join(directory, "update-check.json");
    const now = yield* Clock.currentTimeMillis;
    const saved = yield* fs
      .readFileString(file)
      .pipe(Effect.flatMap(Schema.decodeUnknownEffect(LastCheck)), Effect.option);
    const known: LastCheck =
      Option.isSome(saved) && now - saved.value.checkedAt < Duration.toMillis(checkInterval)
        ? saved.value
        : yield* fetchReleases(requestTimeout).pipe(
            Effect.map((tags) => ({ checkedAt: now, ...tags })),
            Effect.tap((check) => fs.writeFileString(file, Schema.encodeSync(LastCheck)(check))),
          );
    const newer = newerRelease(current.value, known);
    if (newer === undefined) return;
    yield* Console.error(
      `Executor ${newer} is available from the fork's GitHub Releases. ${updateCommand(yield* installMethod(entry), newer, yield* releaseRepository, yield* npmPackageName, yield* homebrewTap)}`,
    );
  }).pipe(Effect.ignore);

/** The registry to use only when an owned npm package has been explicitly configured. */
export const npmRegistry = Config.String("EXECUTOR_NPM_REGISTRY").pipe(
  Config.withDefault("https://registry.npmjs.org"),
  Config.map((registry) => registry.replace(/\/+$/u, "")),
);
