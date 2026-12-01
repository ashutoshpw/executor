import { Schema } from "effect";
import {
  ReleaseVersion,
  releaseChannel,
  type ReleaseChannel,
} from "@executor-js/utils/release-version";
import manifest from "../../apps/cli/package.json" with { type: "json" };
import {
  desktopDownloadTargets,
  desktopReleaseSource,
} from "../../packages/ui/src/contracts/desktop-download.ts";

export {
  compareReleaseVersions,
  ReleaseVersion,
  type ReleaseChannel,
} from "@executor-js/utils/release-version";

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
    appId: process.env.EXECUTOR_DESKTOP_APP_ID?.trim() || "com.usefulsoftware.executor.v2",
    productName: "Executor 2",
    dataName: "Executor v2",
    artifactPrefix: "executor-desktop",
    executableName: "executor-v2",
  },
} as const;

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

export const requireNpmPackage = (): string => {
  if (release.npmPackage === undefined)
    throw new Error(
      "Set EXECUTOR_NPM_PACKAGE to a confirmed fork-owned package before using npm release tooling; this fork does not publish executor or apps.",
    );
  return release.npmPackage;
};

export const desktopUpdateFeed = {
  tag: "executor-v2-desktop-updates",
  url: `https://github.com/${repository}/releases/download/executor-v2-desktop-updates`,
  channel: (channel: ReleaseChannel) => `executor-v2-${channel}`,
} as const;

export const desktopUpdateFile = (target: Platform, channel: ReleaseChannel): string => {
  const name = desktopUpdateFeed.channel(channel);
  if (target.platform === "darwin") return `${name}-mac.yml`;
  if (target.platform === "win32") return `${name}.yml`;
  return target.arch === "x64" ? `${name}-linux.yml` : `${name}-linux-${target.arch}.yml`;
};

export const platformVersion = (target: Platform): string =>
  `${release.version}-${target.platform}-${target.arch}`;

export const platformArchive = (target: Platform): string =>
  `executor-${platformVersion(target)}.tgz`;

export const desktopAssetSuffix = (target: Platform): string => {
  const arch = target.extension === "AppImage" && target.arch === "x64" ? "x86_64" : target.arch;
  return `-${target.desktopOs}-${arch}.${target.extension}`;
};

const unlisted = platforms.filter(
  (target, index) =>
    desktopDownloadTargets[index]?.os !== `${target.desktopOs}-${target.arch}` ||
    desktopDownloadTargets[index]?.asset !== desktopAssetSuffix(target),
);
if (unlisted.length > 0 || desktopDownloadTargets.length !== platforms.length)
  throw new Error(
    "desktopDownloadTargets in packages/ui/src/contracts/desktop-download.ts must list each desktop platform's installer in the order of platforms.",
  );

export const desktopAsset = (target: Platform): string =>
  `${release.desktop.artifactPrefix}-${release.version}${desktopAssetSuffix(target)}`;

export const desktopDownloads = {
  ...desktopReleaseSource(version.split(".")[0] ?? "", repository),
  releasesPage: `https://github.com/${repository}/releases`,
  stableOnly: channel === "latest",
} as const;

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

export const nativePlatform = (platform: string, arch: string): Platform => {
  const target = platforms.find((target) => target.platform === platform && target.arch === arch);
  if (target === undefined) throw new Error(`Unsupported Executor platform: ${platform}/${arch}`);
  return target;
};
