#!/bin/sh
# Install a versioned Executor release on macOS or Linux, with no Node.js needed:
#
#   curl -fsSL https://raw.githubusercontent.com/ashutoshpw/executor/v2/apps/docs/public/install.sh | sh -s -- 2.0.0-beta.N
#
# It downloads the release archive for this machine from the public GitHub release, checks it
# against the release's SHA256SUMS, unpacks it into ~/.executor/v2/runtime/versions/<version>,
# points ~/.executor/v2/runtime/current at it and links ~/.local/bin/executor to
# current/executor. The version it replaces stays as `previous`, so `executor upgrade --rollback`
# can switch back. A running background Executor is stopped first; the next `executor` command
# starts it on the new version. Your shell profile is never edited: if ~/.local/bin is not on
# PATH, the script prints the line to add.
#
# Set an explicit version until this fork publishes release-channel metadata. Settings:
# EXECUTOR_VERSION (or the first argument), EXECUTOR_RELEASE_REPOSITORY (default
# ashutoshpw/executor), EXECUTOR_INSTALL_DIR (default ~/.executor/v2/runtime), EXECUTOR_BIN_DIR
# (default ~/.local/bin), and EXECUTOR_DOWNLOAD_URL for a mirror.
set -eu

fail() {
  printf 'executor install: %s\n' "$*" >&2
  exit 1
}

repository="${EXECUTOR_RELEASE_REPOSITORY:-ashutoshpw/executor}"
owner="${repository%%/*}"
name="${repository#*/}"
case "$owner:$name" in
  :*|*:|*:*/*|*:*:*|*/*) fail "EXECUTOR_RELEASE_REPOSITORY must be owner/repo." ;;
esac
case "$owner" in *[!A-Za-z0-9_.-]*) fail "EXECUTOR_RELEASE_REPOSITORY must be owner/repo." ;; esac
case "$name" in *[!A-Za-z0-9_.-]*) fail "EXECUTOR_RELEASE_REPOSITORY must be owner/repo." ;; esac
case "$(printf '%s' "$repository" | tr '[:upper:]' '[:lower:]')" in
  usefulsoftwareco/executor | usefulsoftwareco/executor-next)
    fail "EXECUTOR_RELEASE_REPOSITORY must name the fork, not a UsefulSoftwareCo upstream repository."
    ;;
esac
download="${EXECUTOR_DOWNLOAD_URL:-https://github.com/$repository/releases/download}"
download="${download%/}"
root="${EXECUTOR_INSTALL_DIR:-$HOME/.executor/v2/runtime}"
bin="${EXECUTOR_BIN_DIR:-$HOME/.local/bin}"
version="${1:-${EXECUTOR_VERSION:-}}"
version="${version#v}"

fetch() {
  if command -v curl >/dev/null 2>&1; then
    curl --fail --silent --show-error --location --retry 3 --output "$2" "$1"
  elif command -v wget >/dev/null 2>&1; then
    wget --quiet --tries=3 --output-document="$2" "$1"
  else
    fail "curl or wget is needed to download Executor."
  fi
}

sha256() {
  if command -v sha256sum >/dev/null 2>&1; then
    sha256sum "$1" | cut -d ' ' -f 1
  elif command -v shasum >/dev/null 2>&1; then
    shasum -a 256 "$1" | cut -d ' ' -f 1
  else
    fail "sha256sum or shasum is needed to check the download."
  fi
}

case "$(uname -s)" in
  Darwin) platform=darwin ;;
  Linux) platform=linux ;;
  *) fail "this script installs on macOS and Linux. On Windows, run the PowerShell script from https://raw.githubusercontent.com/ashutoshpw/executor/v2/apps/docs/public/install.ps1." ;;
esac
case "$(uname -m)" in
  x86_64 | amd64) arch=x64 ;;
  arm64 | aarch64) arch=arm64 ;;
  *) fail "Executor has no build for $(uname -m)." ;;
esac
# A shell under Rosetta reports x86_64 on Apple silicon; the native build is faster.
if [ "$platform" = darwin ] && [ "$arch" = x64 ] &&
  [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = 1 ]; then
  arch=arm64
fi
# The Linux builds need glibc, as Executor's bundled workerd and Git do.
if [ "$platform" = linux ] && { [ -f /etc/alpine-release ] || ldd --version 2>&1 | grep -qi musl; }; then
  fail "Executor needs a glibc Linux; musl distributions such as Alpine are not supported."
fi

temporary="$(mktemp -d "${TMPDIR:-/tmp}/executor-install.XXXXXX")"
trap 'rm -rf "$temporary"' EXIT INT TERM

if [ -z "$version" ]; then
  fail "pass a release version or set EXECUTOR_VERSION. This fork does not use npm dist-tags to select releases."
fi
case "$version" in
  *[!0-9A-Za-z.-]* | "") fail "$version is not an Executor version." ;;
esac

file="executor-$version-$platform-$arch.tgz"
base="$download/executor@$version"
printf 'Downloading Executor %s for %s/%s\n' "$version" "$platform" "$arch"
fetch "$base/SHA256SUMS" "$temporary/SHA256SUMS" ||
  fail "could not download SHA256SUMS for $version from $base."
expected="$(sed -n "s|^\([0-9a-f]\{64\}\) [ *]\(\./\)\{0,1\}$file\$|\1|p" "$temporary/SHA256SUMS" | head -n 1)"
[ -n "$expected" ] || fail "release $version has no $file."
fetch "$base/$file" "$temporary/$file" || fail "could not download $file from $base."
actual="$(sha256 "$temporary/$file")"
[ "$actual" = "$expected" ] ||
  fail "$file does not match the release's SHA256SUMS (expected $expected, got $actual). Nothing was installed."

mkdir -p "$temporary/unpacked" "$root/versions"
tar -xzf "$temporary/$file" -C "$temporary/unpacked"
reported="$("$temporary/unpacked/package/executor" --version 2>/dev/null || true)"
[ "$reported" = "executor v$version" ] ||
  fail "the downloaded Executor did not start on this machine. Nothing was installed."
printf '{"repository":"%s","digest":"%s","target":"%s-%s"}\n' \
  "$(printf '%s' "$repository" | tr '[:upper:]' '[:lower:]')" "$actual" "$platform" "$arch" \
  > "$temporary/unpacked/package/.executor-runtime-source.json"

# A background Executor may run from a version this replaces or removes, so the installed
# Executor stops it first, as `executor upgrade` does. A version from before the background
# service has no `executor service` and runs none; a development build's runs from its checkout
# and is left alone. One that does not stop stops by itself if this removes its executable.
installed="$root/current/executor"
if [ -x "$installed" ]; then
  case "$("$installed" service status </dev/null 2>/dev/null || true)" in
    *"(version 0.0.0-dev,"*) ;;
    *"http://"*" (version "*", process "*")") # Registered, whether it answers or not.
      if "$installed" service stop </dev/null >/dev/null 2>&1; then
        printf 'Stopped the background Executor; the next executor command starts it on %s.\n' "$version"
      else
        printf 'The background Executor did not stop. Run executor service restart once the install is done.\n'
      fi
      ;;
  esac
fi

# The version directory is complete before anything points at it.
staged="$root/versions/.$version.$$"
rm -rf "$staged"
mv "$temporary/unpacked/package" "$staged"
rm -rf "$root/versions/$version"
mv "$staged" "$root/versions/$version"

replaced=""
if [ -L "$root/current" ]; then
  replaced="$(basename "$(readlink "$root/current")")"
fi
ln -sfn "versions/$version" "$root/current"
if [ -n "$replaced" ] && [ "$replaced" != "$version" ] && [ -d "$root/versions/$replaced" ]; then
  ln -sfn "versions/$replaced" "$root/previous"
fi
# Keep only the current and previous versions.
kept_previous=""
if [ -L "$root/previous" ]; then kept_previous="$(basename "$(readlink "$root/previous")")"; fi
for directory in "$root/versions"/*; do
  name="$(basename "$directory")"
  if [ "$name" != "$version" ] && [ "$name" != "$kept_previous" ]; then rm -rf "$directory"; fi
done

mkdir -p "$bin"
ln -sfn "$root/current/executor" "$bin/executor"

printf 'Installed Executor %s in %s\n' "$version" "$root/versions/$version"
if [ -n "$replaced" ] && [ "$replaced" != "$version" ]; then
  printf 'Executor %s stays installed: run executor upgrade --rollback to switch back.\n' "$replaced"
fi
case ":$PATH:" in
  *":$bin:"*) printf 'Run: executor\n' ;;
  *)
    printf '\n%s is not on your PATH. Add it, then open a new terminal:\n' "$bin"
    case "$(basename "${SHELL:-sh}")" in
      fish) printf '  fish_add_path %s\n' "$bin" ;;
      zsh) printf "  echo 'export PATH=\"%s:\$PATH\"' >> ~/.zshrc\n" "$bin" ;;
      bash) printf "  echo 'export PATH=\"%s:\$PATH\"' >> ~/.bashrc\n" "$bin" ;;
      *) printf "  export PATH=\"%s:\$PATH\"\n" "$bin" ;;
    esac
    printf 'Or run it now: %s\n' "$bin/executor"
    ;;
esac
