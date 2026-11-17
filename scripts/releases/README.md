# Release build tools

This folder retains the local build and archive tools. This fork has no tracked
release workflow, no GitHub releases, and no confirmed npm package, Homebrew
tap, container image or publishing domain. These tools do not establish that
any artifact has been published. See [RELEASING.md](../../RELEASING.md) for the
verified configuration and required ownership checks.

## Local build

The build commands produce local artifacts only:

```sh
bun run release:cli
bun run release:wrapper
bun run release:desktop
```

The wrapper remains a private local package until `EXECUTOR_NPM_PACKAGE` names
a confirmed fork-owned npm package. The executable remains `executor`, and
versioned runtime archive names and desktop update-feed filenames stay stable
for compatibility.

A macOS notarizing build requires operator-owned Developer ID and notary
credentials. This repository has none configured. Do not add them to local
files or run a publication flow without confirming ownership and the target.

## Build resources

`release:cli` and `release:desktop` enforce the repository's disk-space floor.
The CLI build prunes stale release outputs for the same platform while keeping
files a running process has open. The desktop build writes platform-specific
installers into `.local/releases`; it does not upload them.

The native telemetry collector is built as part of the platform archive. The
archive and Docker build retain the collector's own licenses and notices. See
[the self-host guide](../../apps/hosted/self-host/README.md) for source-based
container builds.
