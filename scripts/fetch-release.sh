#!/usr/bin/env bash
set -euo pipefail

if [ "$#" -ne 2 ]; then
  echo "usage: $0 <version> <directory>" >&2
  exit 64
fi

version="${1#v}"
target="$2"
image="ghcr.io/lnls-sirius/archiver-viewer:${version}"

if [ -e "$target" ]; then
  echo "$target already exists, remove it to extract $image again" >&2
  exit 73
fi

if [ -n "${CONTAINER_ENGINE:-}" ]; then
  engine="$CONTAINER_ENGINE"
elif command -v docker >/dev/null 2>&1; then
  engine=docker
elif command -v podman >/dev/null 2>&1; then
  engine=podman
else
  echo "docker or podman is required" >&2
  exit 69
fi

"$engine" pull --quiet "$image" >/dev/null
container="$("$engine" create "$image")"
staging="$(mktemp -d)"
remove_leftovers() {
  "$engine" rm "$container" >/dev/null
  rm -rf "$staging"
}
trap remove_leftovers EXIT

"$engine" cp "$container:/usr/share/nginx/html" "$staging/"
mkdir -p "$(dirname "$target")"
mv "$staging/html" "$target"
echo "$image extracted to $target"
