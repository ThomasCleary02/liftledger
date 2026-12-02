# Hosting

## Web (PWA) — Raspberry Pi (primary)

Push-to-deploy. No separate publish step on the Pi.

### Deploy an update

From this repo (WSL or Windows), after commits are on `main`:

```bash
git push origin main   # GitHub backup / CI
git push pi main       # deploys
```

(`git push` alone only updates whatever `main` tracks — usually `origin`. Deploy needs the `pi` remote.)

Remote: `pi:git/liftledger.git` (bare repo on the Pi). The `post-receive` hook:

1. Checks out `main` into `~/stacks/liftledger/app`
2. Runs `docker compose up -d --build` from `~/stacks/liftledger`

Only `main` deploys. Build output streams back in the push terminal (often 15–30+ minutes on a Pi).

### After push — useful checks (SSH to Pi)

```bash
cd ~/stacks/liftledger && docker compose ps
docker logs liftledger-web --tail 50
```

### URLs

- Tailnet: `https://liftledger.<tailnet>.ts.net` (Tailscale Serve → port 3000)
- Compose lives at `~/stacks/liftledger/compose.yaml` (web shares the Tailscale container network)

### Untracked on the Pi (survive deploys)

| Path | Purpose |
|------|---------|
| `~/stacks/liftledger/.env` | Compose secrets (e.g. `TS_AUTHKEY`) |
| `~/stacks/liftledger/tailscale/state/` | Tailscale state |
| `~/stacks/liftledger/app/web/.env.production.local` | `NEXT_PUBLIC_*` for the Next.js **build** (Firebase + base URL) |

Do not commit those. Changing Firebase / base URL means editing `.env.production.local` on the Pi, then either `git push pi main` or:

```bash
cd ~/stacks/liftledger && docker compose up -d --build --remove-orphans
```

### Rebuild without a new commit

```bash
cd ~/stacks/liftledger && docker compose up -d --build --remove-orphans
```

### Firebase Auth

Add the Tailscale hostname (and any LAN host you use) under Authentication → Settings → **Authorized domains**.

### First-time stack (already done on this Pi)

Bare repo + hook + `~/stacks/liftledger` with Tailscale + web. Re-create only if rebuilding the Pi from scratch; mirror Homebase (`~/git/<app>.git` → `~/stacks/<app>`).

## Web (PWA) — Netlify (historical)

Older production used **Netlify**. Config remains in root [`netlify.toml`](../netlify.toml) for reference.

- Ignore rule: [`scripts/netlify-ignore.sh`](../scripts/netlify-ignore.sh)
- `liftledger.fit` expired; do not assume that domain is live.

## Firebase

Project id: `lift-ledger-8f627`

```bash
npx firebase login
npm run deploy:firestore:rules
npm run deploy:firestore:indexes
npm run deploy:firestore
npm run deploy:storage:rules
```

### Functions (Health ingest + future AI)

Deploy from your **PC**, not via the Pi hook:

```bash
npm install --prefix functions
firebase functions:secrets:set INGEST_SECRET --project lift-ledger-8f627
npm run deploy:functions
```

See [`apple-health-sync.md`](./apple-health-sync.md).

## Release habit

1. Land work on `main` with tests green.
2. Bump / tag when shipping a version.
3. `git push origin main` and `git push pi main`.
4. Deploy Firebase rules/functions from PC when those change.
5. Confirm the app on the Tailscale URL.

## Related

- Local emulators: [Development](./development.md)
- Collections / rules: [Data model](./data-model.md)
- Health sync: [Apple Health sync](./apple-health-sync.md)
