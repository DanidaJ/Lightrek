#!/usr/bin/env bash
# Manual fallback when CI isn't an option: build the image here, copy it to the
# VPS over SSH, restart, and wait for /health to report this commit.
#
#   deploy/build-and-upload.sh
#   VPS=root@other-host deploy/build-and-upload.sh
#
# Builds whatever is in the working tree, committed or not; /health marks an
# uncommitted build with "-dirty". The next push to main replaces it.
set -euo pipefail

VPS="${VPS:-root@168.231.73.185}"
SITE="https://lightrek.danidajay.com"
IMAGE="ghcr.io/danidaj/lightrek:latest"

cd "$(dirname "$0")/.."

sha="$(git rev-parse HEAD)"
[ -z "$(git status --porcelain)" ] || sha="${sha}-dirty"

# The VPS is x86. On Apple Silicon this runs under emulation: expect minutes.
echo "▸ Building ${sha}"
docker buildx build \
  --platform linux/amd64 \
  --file deploy/Dockerfile \
  --build-arg "GIT_SHA=${sha}" \
  --tag "$IMAGE" \
  --load \
  .

# compose doesn't pull an image it already has, so `up -d` uses this one.
echo "▸ Uploading to ${VPS}"
docker save "$IMAGE" | gzip | ssh "$VPS" 'gunzip | docker load && cd /root/lightrek && docker compose up -d'

echo "▸ Waiting for ${SITE}/health to report ${sha}"
for i in $(seq 1 12); do
  body="$(curl -fsS "${SITE}/health" 2>/dev/null || true)"
  if [[ "$body" == *"\"version\":\"${sha}\""* ]]; then
    echo "Live: ${body}"
    exit 0
  fi
  echo "  attempt ${i}: ${body:-no answer}"
  sleep 5
done
echo "Never saw ${sha}. Check: ssh ${VPS} docker logs --tail 50 lightrek"
exit 1
