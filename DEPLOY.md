# Deploying Lightrek

Target: **https://lightrek.danidajay.com** on the VPS at `168.231.73.185`, behind
the same nginx container and `portfolio-net` network as Moodify and Softspace.

## What's different from Moodify

Worth reading once, because most of the deploy files diverge here.

| | Moodify | Lightrek |
|---|---|---|
| What runs | Next server (Node) | **nginx** serving the static export. Node only exists in the build stage |
| Port | 3000 | **8080**: unprivileged nginx, never root |
| Build args | none | `GIT_SHA` only. Not a secret: it's what `/health` reports |
| `.env` on the VPS | keys, database, auth | **none**: no keys, no database, nothing to rotate |
| Health | `/api/health` | **`/health`**: reports the commit it was built from |
| CI verify | waits for a `200` | waits for **this commit** in `/health`. The old container answers `200` too |
| Outside setup | Spotify app, Atlas allowlist | **none** |
| Nginx upstream | `moodify:3000`, looked up at startup | `lightrek:8080`, looked up **per request** |

The practical consequences:

- **Nothing to leak.** The image holds the site and nothing else, and the VPS
  holds no Lightrek secrets. There's no `.env` step.
- **Version, not status.** With a static site, the container you're replacing
  serves the old version just as well. A green run means `/health` reported the
  pushed commit, and the page, `stars.bin`, the Basis decoder and a texture all
  answered `200`.
- **The upstream is looked up per request.** `lightrek.conf` reaches the container
  through Docker's DNS on each request rather than once at startup. nginx
  doesn't fail to start when the container is down (only this site 502s, not
  Moodify and Softspace), and it never needs a restart after a deploy.

When the gift link needs a server (see the comment in `next.config.ts`), this
becomes Moodify's shape: `output: 'standalone'`, a Node runtime stage, port 3000,
and the upstream in `lightrek.conf` changes to match.

## Files

```
.github/workflows/deploy.yml   Check → build → push to GHCR → restart VPS → verify this commit is live
.dockerignore                  Repo root, so every Docker version finds it
DEPLOY.md                      This file
deploy/Dockerfile              Node builds out/, nginx serves it; precompressed, non-root, healthcheck
deploy/nginx.conf              nginx inside the container: caching, gzip, /health
deploy/docker-compose.yml      → /root/lightrek/docker-compose.yml
deploy/lightrek.conf           → /root/nginx/conf.d/lightrek.conf
deploy/build-and-upload.sh     Manual fallback when CI isn't an option
```

### What the container's nginx does

- **Caching.** `/_next/static/*` is content-hashed, so it's cached for a year as
  `immutable`. Everything else (the page, textures, `stars.bin`, the Basis
  decoder) keeps its name across builds, so browsers revalidate it and an unchanged
  file costs a `304`. Caching those by age could pair a new page with an old
  `stars.bin`.
- **Compression.** Text, `.wasm` and `.bin` are gzipped once at build time and served
  with `gzip_static`, as `scripts/serve.ts` does in tests. The decoder drops from
  515 KB to 239 KB. KTX2 textures are already compressed and are sent as they are.
- **Types.** `.ktx2` goes out as `image/ktx2` and `.wasm` as `application/wasm`.

---

## First deploy

The order matters more than it did for Moodify: nginx is shared, and a config that
points at a certificate that doesn't exist yet stops it from starting, which
takes Moodify and Softspace down too. Certificate first, then config.

### 1. DNS

`lightrek.danidajay.com` → `168.231.73.185` (A record). Confirm before asking
certbot for a certificate, or the challenge fails:

```bash
dig +short lightrek.danidajay.com     # → 168.231.73.185
```

### 2. GitHub secrets

Repo (`DanidaJ/Lightrek`) → Settings → Secrets and variables → Actions. Same
values as Moodify's; repository secrets don't carry across repos.

| Secret | Value |
|---|---|
| `VPS_HOST` | `168.231.73.185` |
| `VPS_USER` | `root` |
| `VPS_SSH_KEY` | Private key with access to the VPS |
| `GHCR_PAT` | GitHub PAT with `read:packages`, used by the VPS to pull |

`GITHUB_TOKEN` is provided automatically and pushes the image; `GHCR_PAT` is
separate because the VPS pulls as itself, outside the Actions run. Moodify's PAT
works if it hasn't expired: `read:packages` covers every package you own.

### 3. Server setup

```bash
ssh root@168.231.73.185 mkdir -p /root/lightrek
scp deploy/docker-compose.yml root@168.231.73.185:/root/lightrek/
```

No `.env`. That's the whole server setup.

### 4. SSL certificate

nginx has to release port 80 for the standalone challenge, so Moodify and
Softspace are offline for the few seconds this takes:

```bash
ssh root@168.231.73.185
cd /root/nginx && docker compose stop
certbot certonly --standalone -d lightrek.danidajay.com
cd /root/nginx && docker compose up -d
```

If certbot fails, nginx still comes back up as before, because `lightrek.conf`
isn't there yet. Fix DNS and run it again.

### 5. Nginx config

Only now that the certificate exists:

```bash
scp deploy/lightrek.conf root@168.231.73.185:/root/nginx/conf.d/
ssh root@168.231.73.185 'docker exec nginx nginx -t && docker exec nginx nginx -s reload'
```

`nginx -t` checks the config before anything changes, and the reload doesn't drop
Moodify's or Softspace's connections. This works before the Lightrek container
exists: the upstream is looked up per request, so until step 6 the site answers
502 and nothing else notices.

Worth a glance: `moodify.conf` is the config that already works on this nginx.
If its TLS lines differ (certificate paths, a shared `ssl_*` include), copy them
across:

```bash
ssh root@168.231.73.185 'diff /root/nginx/conf.d/moodify.conf /root/nginx/conf.d/lightrek.conf'
```

### 6. Ship it

```bash
git push origin main
```

The workflow typechecks, runs the unit tests in four time zones, builds the
image, pushes it to GHCR, restarts the VPS, and polls `/health` until it reports
the pushed commit. A red run means that release isn't what's being served. The
log shows what `/health` said instead.

### 7. Verify

```bash
curl https://lightrek.danidajay.com/health
```

Expected:

```json
{"status":"ok","version":"<the commit you pushed>","built":"2026-12-23T10:00:00Z"}
```

Compression and caching, through the whole chain:

```bash
curl -sI -H 'Accept-Encoding: gzip' https://lightrek.danidajay.com/basis/basis_transcoder.wasm \
  | grep -iE 'content-(type|encoding)|cache-control'
# content-type: application/wasm
# content-encoding: gzip
# cache-control: no-cache
```

Then open the site in a real browser, on a laptop and a phone, and follow a day
all the way out. The server can't tell you whether WebGL starts, the KTX2
textures decode, or the sound plays. Only a browser can.

---

## Routine updates

Push to `main`. That's the whole flow.

To redeploy the current `main` without a commit: Actions → *CI/CD Deploy Lightrek*
→ Run workflow.

CI doesn't run the Playwright suite: it needs a real GPU and installed Chrome,
which hosted runners don't have. For a visual change, run it locally first:

```bash
npm run build && npm run e2e
```

### Rolling back

Every build is also tagged with its commit SHA. Pin it and restart:

```bash
cd /root/lightrek
nano docker-compose.yml       # image: ghcr.io/danidaj/lightrek:<sha>
docker compose up -d
```

`/health` now reports that SHA. Set it back to `:latest` once the fix is out.
Until you do, every deploy goes green on the build but red on the verify step,
because the VPS keeps running the pinned image.

### Without CI

```bash
deploy/build-and-upload.sh
```

Builds the working tree for `linux/amd64`, streams the image to the VPS over
SSH, restarts, and waits for `/health` to report it. Uncommitted work is marked
`-dirty`. On Apple Silicon the build runs under emulation and takes a few minutes.
The next push to `main` replaces it.

---

## Troubleshooting

**502 Bad Gateway**: nginx can't reach the container.

```bash
docker ps | grep lightrek
docker network inspect portfolio-net | grep lightrek
docker exec nginx wget -qO- http://lightrek:8080/health
```

The last command asks from inside nginx's own network, which is exactly the
path a request takes. Renaming the container in `docker-compose.yml` breaks it.

**Verify step fails but `/health` answers**: look at the version it reports.
The site is up but still serving the old release. Usually the VPS didn't pull:
the *Deploy to VPS* step log shows `docker login` failing on an expired
`GHCR_PAT`, or `docker-compose.yml` is still pinned to a SHA from a rollback.

```bash
docker inspect --format '{{.Config.Image}}' lightrek
```

**`nginx -t` fails on `http2`**: the shared nginx is older than 1.25.1. In
`lightrek.conf`, drop `http2 on;` and change the listen line to
`listen 443 ssl http2;`.

**`nginx -t` fails with `cannot load certificate`**: step 4 didn't finish.
Move `lightrek.conf` out of `conf.d` before anything restarts nginx, then get
the certificate.

**The page loads but space stays dark**: open devtools → Network. Either a
`.ktx2` or the decoder 404'd, or the `.wasm` came back as something other than
`application/wasm`. Check directly:

```bash
curl -sI https://lightrek.danidajay.com/textures/earth-a-2k.ktx2
curl -sI https://lightrek.danidajay.com/basis/basis_transcoder.wasm
```

**Container is `unhealthy`**: the healthcheck fetches `/health` from inside the
container, so nginx itself isn't serving. `docker logs --tail 50 lightrek`
shows why.

**`exec format error` after a manual upload**: the image was built for the
wrong CPU. `build-and-upload.sh` forces `linux/amd64`. A plain `docker build`
on a Mac doesn't.

### Useful commands

```bash
docker logs -f lightrek                   # live access log
docker compose restart                    # from /root/lightrek
docker inspect --format '{{.State.Health.Status}}' lightrek
docker exec nginx wget -qO- http://lightrek:8080/health
certbot certificates                      # cert expiry
```

---

## Checklist

- [ ] `lightrek.danidajay.com` → `168.231.73.185`
- [ ] `VPS_HOST` / `VPS_USER` / `VPS_SSH_KEY` / `GHCR_PAT` set on the Lightrek repo
- [ ] `/root/lightrek/docker-compose.yml` uploaded
- [ ] Certificate issued **before** the nginx config goes in
- [ ] `/root/nginx/conf.d/lightrek.conf` uploaded, `nginx -t` clean, reloaded
- [ ] Workflow green: `/health` reports the pushed commit
- [ ] `.wasm` arrives gzipped with `application/wasm`
- [ ] Followed a day out to the stars in a real browser, on a laptop and a phone
