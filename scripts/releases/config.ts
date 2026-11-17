/** One release identity shared by builders, publishers, infrastructure and install links. */
import { Schema } from "effect";
import {
  ReleaseVersion,
  releaseChannel,
  type ReleaseChannel,
} from "@executor-js/utils/release-version";
import manifest from "../../apps/cli/package.json" with { type: "json" };

export {
  compareReleaseVersions,
  ReleaseVersion,
  type ReleaseChannel,
} from "@executor-js/utils/release-version";

/**
 * Native platforms supported by the packaged runtime. The full CLI suite runs against the packaged
 * archive on linux x64 and on Windows, which no other workflow tests; CI runs it from source on
 * every push to main. The other targets run only the checks specific to them: the OS credential
 * store and the desktop app. Intel macOS builds under Rosetta on an Apple Silicon runner and gets
 * a start-up smoke test, since GitHub's Intel runners take most of an hour for the suite.
 *
 * `runner` runs the `local` job, which packages the platform and runs the desktop, install and
 * credential store checks; on Linux it also runs the `docker` job. Those jobs mostly wait on the
 * product: on 16 vCPUs their CPU p95 was 19-33%, so they run on 8. `cli.runner` runs the installed
 * CLI suite, whose parallel workers kept 16 vCPUs at a 58-66% p95.
 *
 * `cli.workers` is how many spec files each part of the suite runs at once, and `cli.parts` how
 * many runners share the suite (`e2e/run.ts --part`). In beta.44 its files added up to about 50
 * minutes on Linux and 78 on Windows, and the longest, `local-service-recovery.spec.ts`, took about
 * 4 and 6: two parts of eight workers each finish in about that, and a third finishes no sooner.
 *
 * Each target with `packagedTests` also runs the desktop crash recovery scenarios in
 * `recoveryParts` jobs of their own (`e2e/desktop-recovery.config.ts`), on its `runner`.
 */
export const recoveryParts = 3;
export const platforms = [
  {
    platform: "darwin",
    arch: "arm64",
    cli: undefined,
    packagedTests: true,
    runner: "blacksmith-6vcpu-macos-15",
    desktopOs: "mac",
    extension: "dmg",
  },
  {
    platform: "darwin",
    arch: "x64",
    cli: undefined,
    packagedTests: false,
    runner: "blacksmith-6vcpu-macos-15",
    desktopOs: "mac",
    extension: "dmg",
  },
  {
    platform: "linux",
    arch: "x64",
    cli: { workers: 8, parts: 2, runner: "blacksmith-16vcpu-ubuntu-2404" },
    packagedTests: true,
    runner: "blacksmith-8vcpu-ubuntu-2404",
    desktopOs: "linux",
    extension: "AppImage",
  },
  {
    platform: "linux",
    arch: "arm64",
    cli: undefined,
    packagedTests: true,
    runner: "blacksmith-8vcpu-ubuntu-2404-arm",
    desktopOs: "linux",
    extension: "AppImage",
  },
  {
    platform: "win32",
    arch: "x64",
    cli: { workers: 8, parts: 2, runner: "blacksmith-16vcpu-windows-2025" },
    packagedTests: true,
    runner: "blacksmith-8vcpu-windows-2025",
    desktopOs: "win",
    extension: "exe",
  },
] as const;

/** A supported native build target. */
export type Platform = (typeof platforms)[number];

const version = Schema.decodeUnknownSync(ReleaseVersion)(manifest.version);
const channel = releaseChannel(version);
const repository = process.env.EXECUTOR_RELEASE_REPOSITORY?.trim() || "ashutoshpw/executor";
if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(repository))
  throw new Error("EXECUTOR_RELEASE_REPOSITORY must name a GitHub repository as owner/repo.");
if (
  ["usefulsoftwareco/executor", "usefulsoftwareco/executor-next"].includes(repository.toLowerCase())
)
  throw new Error(
    "EXECUTOR_RELEASE_REPOSITORY must not target the upstream UsefulSoftwareCo repository.",
  );
const configuredNpmPackage = process.env.EXECUTOR_NPM_PACKAGE?.trim() || undefined;
if (
  configuredNpmPackage !== undefined &&
  (!/^(?:@[a-z0-9][a-z0-9._-]*\/)?[a-z0-9][a-z0-9._-]*$/u.test(configuredNpmPackage) ||
    ["executor", "apps", "@executor-js/apps"].includes(configuredNpmPackage))
)
  throw new Error(
    "EXECUTOR_NPM_PACKAGE must name a valid fork-owned package other than executor or apps.",
  );
const configuredHomebrewTap = process.env.EXECUTOR_HOMEBREW_TAP?.trim() || undefined;
if (configuredHomebrewTap !== undefined) {
  if (!/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/u.test(configuredHomebrewTap))
    throw new Error("EXECUTOR_HOMEBREW_TAP must name an owned GitHub repository as owner/repo.");
  if (configuredHomebrewTap.toLowerCase() === "usefulsoftwareco/tap")
    throw new Error("EXECUTOR_HOMEBREW_TAP must not target the upstream UsefulSoftwareCo tap.");
}
const containerImage = process.env.EXECUTOR_CONTAINER_IMAGE?.trim() || undefined;
if (containerImage !== undefined) {
  if (!/^ghcr\.io\/[a-z0-9][a-z0-9._-]*\/[a-z0-9][a-z0-9._-]*$/u.test(containerImage))
    throw new Error(
      "EXECUTOR_CONTAINER_IMAGE must be an explicit GHCR image name such as ghcr.io/owner/repository.",
    );
  const repositoryPath = containerImage.replace(/^ghcr\.io\//iu, "").toLowerCase();
  if (repositoryPath.startsWith("usefulsoftwareco/"))
    throw new Error(
      "EXECUTOR_CONTAINER_IMAGE must not target the upstream UsefulSoftwareCo namespace.",
    );
}
const publicSite = process.env.EXECUTOR_PUBLIC_SITE_URL?.trim();
if (publicSite !== undefined) {
  let url: URL;
  try {
    url = new URL(publicSite);
  } catch {
    throw new Error("EXECUTOR_PUBLIC_SITE_URL must be an HTTPS origin.");
  }
  if (url.protocol !== "https:" || url.origin !== publicSite)
    throw new Error("EXECUTOR_PUBLIC_SITE_URL must be an HTTPS origin without a trailing slash.");
  if (
    [
      "executor.sh",
      "executor.community",
      "executor.engineering",
      "executor.website",
      "executor.app",
    ].some((domain) => url.hostname === domain || url.hostname.endsWith(`.${domain}`))
  )
    throw new Error(
      "EXECUTOR_PUBLIC_SITE_URL must be an operator-owned domain, not an upstream Executor domain.",
    );
}
const tag = `executor@${version}`;
const nodeEngine = Schema.decodeUnknownSync(
  Schema.String.check(Schema.isPattern(/^>=\d+\.\d+\.\d+$/u)),
)(manifest.engines.node);

/** Durable v2 identities stay fixed when the version moves from beta to stable. */
export const release = {
  version,
  channel,
  repository,
  tag,
  npmPackage: configuredNpmPackage,
  homebrewTap: configuredHomebrewTap,
  minimumNodeVersion: nodeEngine.slice(2),
  npmInstall: configuredNpmPackage
    ? `npm i -g ${configuredNpmPackage}${channel === "beta" ? "@beta" : ""}`
    : undefined,
  image: containerImage,
  imageTag: version,
  cloudOrigin: publicSite,
  homepage: `https://github.com/${repository}`,
  desktop: {
    // Keep this legacy value for unsigned developer builds. A signed fork build
    // must name its own bundle identifier explicitly; it must not claim the
    // upstream app's macOS identity by inheriting this default.
    appId: process.env.EXECUTOR_DESKTOP_APP_ID?.trim() || "com.usefulsoftware.executor.v2",
    productName: "Executor 2",
    dataName: "Executor v2",
    artifactPrefix: "executor-desktop",
    executableName: "executor-v2",
  },
} as const;

/** Require the operator to choose a bundle identifier before signing a fork desktop app. */
export const requireForkDesktopAppId = (): string => {
  const appId = process.env.EXECUTOR_DESKTOP_APP_ID?.trim();
  if (appId === undefined || appId.length === 0)
    throw new Error(
      "Set EXECUTOR_DESKTOP_APP_ID to a confirmed fork-owned bundle identifier before signing or notarizing the desktop app.",
    );
  if (appId.toLowerCase() === "com.usefulsoftware.executor.v2")
    throw new Error(
      "EXECUTOR_DESKTOP_APP_ID must not reuse the upstream desktop bundle identifier.",
    );
  const labels = appId.split(".");
  if (
    labels.length < 2 ||
    labels.some((label) => !/^[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?$/u.test(label))
  )
    throw new Error("EXECUTOR_DESKTOP_APP_ID must be a valid reverse-DNS bundle identifier.");
  return appId;
};

/** Fail before any npm request or publication when the fork package has not been confirmed. */
export const requireNpmPackage = (): string => {
  if (release.npmPackage === undefined)
    throw new Error(
      "Set EXECUTOR_NPM_PACKAGE to a confirmed fork-owned package before using npm release tooling; this fork does not publish executor or apps.",
    );
  return release.npmPackage;
};

/**
 * Executor 1 reads GitHub's release list in the same public repository, so v2
 * never uses its feed file names. One published prerelease holds the current
 * update metadata per channel, pointing at the versioned release assets.
 */
export const desktopUpdateFeed = {
  tag: "executor-v2-desktop-updates",
  url: `https://github.com/${repository}/releases/download/executor-v2-desktop-updates`,
  channel: (channel: ReleaseChannel) => `executor-v2-${channel}`,
} as const;

/** electron-updater's metadata file name for one channel on one platform. */
export const desktopUpdateFile = (target: Platform, channel: ReleaseChannel): string => {
  const name = desktopUpdateFeed.channel(channel);
  if (target.platform === "darwin") return `${name}-mac.yml`;
  if (target.platform === "win32") return `${name}.yml`;
  return target.arch === "x64" ? `${name}-linux.yml` : `${name}-linux-${target.arch}.yml`;
};

/**
 * The version one native runtime's package.json carries. The runtime is not published to npm:
 * its archive is a release asset, which the `executor` launcher downloads.
 */
export const platformVersion = (target: Platform): string =>
  `${release.version}-${target.platform}-${target.arch}`;

/** The platform's release archive, as npm pack names it. */
export const platformArchive = (target: Platform): string =>
  `executor-${platformVersion(target)}.tgz`;

/** The version-free end of a primary download, following electron-builder's architecture names. */
export const desktopAssetSuffix = (target: Platform): string => {
  const arch = target.extension === "AppImage" && target.arch === "x64" ? "x86_64" : target.arch;
  return `-${target.desktopOs}-${arch}.${target.extension}`;
};

export const desktopAsset = (target: Platform): string =>
  `${release.desktop.artifactPrefix}-${release.version}${desktopAssetSuffix(target)}`;

/**
 * The website resolves desktop downloads in the browser from the public
 * release list, as GitHub only lists a release once it is published. A merged
 * version bump therefore never links to installers that are not public yet.
 * GitHub's `latest` release belongs to Executor 1 and skips prereleases, so the
 * list is filtered by this major version's tag prefix instead.
 */
export const desktopDownloads = {
  releasesApi: `https://api.github.com/repos/${repository}/releases?per_page=100`,
  releasesPage: `https://github.com/${repository}/releases`,
  tagPrefix: `executor@${version.split(".")[0]}.`,
  stableOnly: channel === "latest",
} as const;

/** Refuse external publication until an operator supplies the fork-owned target. */
export const requireReleaseImage = (): string => {
  if (release.image === undefined)
    throw new Error(
      "Set EXECUTOR_CONTAINER_IMAGE to a registry image you control before building a release image.",
    );
  if (/^(?:ghcr\.io\/)?usefulsoftwareco\//iu.test(release.image))
    throw new Error(
      "EXECUTOR_CONTAINER_IMAGE must not target the upstream UsefulSoftwareCo namespace.",
    );
  return release.image;
};

/** Fail at the build boundary if the host cannot produce a supported native artifact. */
export const nativePlatform = (platform: string, arch: string): Platform => {
  const target = platforms.find((target) => target.platform === platform && target.arch === arch);
  if (target === undefined) throw new Error(`Unsupported Executor platform: ${platform}/${arch}`);
  return target;
};
