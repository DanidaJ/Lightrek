# syntax=docker/dockerfile:1
#
# Lightrek is a static export (`output: 'export'`), so Node is only needed to
# build it. The image that ships is nginx and the files in `out/`.

# ---- build ---------------------------------------------------------------
# Debian rather than Alpine: the CI check job runs on glibc too, so both use the
# same SWC, Tailwind and TypeScript binaries from the lockfile.
FROM node:26-slim AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

# Dependencies first, so a source-only change reuses this layer.
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

COPY . .
# `build` packs data/stars.json into public/data/stars.bin, checks that it
# decodes back, then runs `next build` into out/.
RUN npm run build

# Declared this late so a new commit only reruns what follows.
ARG GIT_SHA=unknown
RUN printf '{"status":"ok","version":"%s","built":"%s"}\n' "$GIT_SHA" "$(date -u +%Y-%m-%dT%H:%M:%SZ)" > out/health.json

# Compress once here rather than on every request; nginx serves the .gz copies
# with gzip_static. KTX2 textures and images are left alone: they are already
# compressed and gzip saves less than 0.1%.
RUN find out -type f \( -name '*.html' -o -name '*.js' -o -name '*.css' -o -name '*.json' \
      -o -name '*.svg' -o -name '*.txt' -o -name '*.wasm' -o -name '*.bin' \) \
      -exec gzip -9 -k -n {} +

# ---- runtime -------------------------------------------------------------
# Runs as uid 101 and listens on 8080, so nothing in the container is root.
FROM nginxinc/nginx-unprivileged:stable-alpine

ARG GIT_SHA=unknown
LABEL org.opencontainers.image.source="https://github.com/DanidaJ/Lightrek" \
      org.opencontainers.image.revision="${GIT_SHA}"

COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/out /usr/share/nginx/html

EXPOSE 8080

# 127.0.0.1, not localhost: on Alpine localhost can resolve to ::1, which this
# server doesn't listen on.
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/health || exit 1
