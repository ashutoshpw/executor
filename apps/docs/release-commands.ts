import { Schema } from "effect";
import { release } from "../../scripts/releases/config.ts";

export const ReleaseCommandProduct = Schema.Literals([
  "cli",
  "cli-script",
  "cli-windows",
  "cli-homebrew",
  "docker",
  "docker-channel",
  "docker-image",
  "source",
]);

const source = `git clone --depth 1 --branch v2 https://github.com/${release.repository}.git executor-v2\ncd executor-v2`;
const buildSelfHost = `${source}\nEXECUTOR_BUILD_VERSION="$(git rev-parse HEAD)" docker compose -f apps/hosted/self-host/compose.yaml up --build --detach`;
const buildCli = `${source}\nbun install --frozen-lockfile\nbun run ci products build --version "$(node -p "require('./apps/cli/package.json').version")" \\\n  --product "cli-archive@$(node -p 'process.platform + "-" + process.arch')" --output .local/releases`;

export const releaseCommands = {
  cli: {
    description:
      "This fork has not published an npm package or CLI release archive. Build the release archive for your machine from the public v2 source:",
    command: buildCli,
  },
  "cli-script": {
    description:
      "The standalone installer needs published GitHub release assets, which this fork does not have yet. Build the CLI archive from source:",
    command: buildCli,
  },
  "cli-windows": {
    description:
      "The Windows installer needs published GitHub release assets, which this fork does not have yet. Build the CLI archive from source:",
    command: buildCli,
  },
  "cli-homebrew": {
    description:
      "This fork has no configured Homebrew tap. Build the CLI archive from the public v2 source:",
    command: buildCli,
  },
  docker: {
    description:
      "This fork has not published a container image. Build and start the self-host image from the public v2 source:",
    command: buildSelfHost,
  },
  "docker-channel": {
    description:
      "No fork container channel is published. Build the self-host image from source, or set an explicit image reference that you control:",
    command: [
      'image="${EXECUTOR_CONTAINER_IMAGE:?Set an image reference you control}"',
      'docker pull "$image"',
      "docker run --detach --name executor-v2 --init --restart unless-stopped \\",
      "  --publish 127.0.0.1:4400:4400 --volume executor-v2-data:/app/data \\",
      '  "$image"',
    ].join("\n"),
  },
  "docker-image": {
    description:
      "The fork has not published a Railway image. Build and push an image to a registry you control before creating an image service.",
    command: buildSelfHost,
  },
  source: {
    description: "Build the self-host image from the public v2 source:",
    command: buildSelfHost,
  },
};

export const releaseCommandLanguage = (_product: typeof ReleaseCommandProduct.Type) => "bash";

export const releaseCommandMarkdown = (product: unknown): string => {
  const name = Schema.decodeUnknownSync(ReleaseCommandProduct)(product);
  const snippet = releaseCommands[name];
  return `${snippet.description}\n\n\`\`\`${releaseCommandLanguage(name)}\n${snippet.command}\n\`\`\``;
};
