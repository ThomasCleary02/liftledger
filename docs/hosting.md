# Hosting

## Web (PWA) — Raspberry Pi (primary)

Production frontend runs on a Raspberry Pi via Docker (`Dockerfile` at repo root). Next.js `output: "standalone"` is copied into the image and served on port **3000**.

```bash
# From repo root (on a machine that can build linux/arm64 or amd64 as needed)
docker build -t liftledger-web .
docker run --rm -p 3000:3000 \
  -e NEXT_PUBLIC_FIREBASE_API_KEY=... \
  -e NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=lift-ledger-8f627.firebaseapp.com \
  -e NEXT_PUBLIC_BASE_URL=https://YOUR_PI_HOST \
  liftledger-web
```

### Required env (Pi / container)

- `NEXT_PUBLIC_FIREBASE_API_KEY`
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN`
- `NEXT_PUBLIC_BASE_URL` — canonical public URL of the Pi (or reverse proxy)
- Other Firebase public keys as in `web/.env.example`

### Auth authorized domains

Add the Pi hostname (and any reverse-proxy domain) under Firebase Console → Authentication → Settings → Authorized domains. Without this, sign-in from the Pi URL fails.

### Reverse proxy

Terminate TLS at nginx/Caddy on the Pi (or a tunnel) and proxy to `127.0.0.1:3000`. Keep `NEXT_PUBLIC_BASE_URL` equal to the public origin users type.

## Web (PWA) — Netlify (historical)

Older production used **Netlify**. Config remains in root [`netlify.toml`](../netlify.toml) for reference / emergency:

- Build: `npm test && npm run build:web`
- Publish: `web/.next`
- Node 22, `@netlify/plugin-nextjs`
- Ignore rule: [`scripts/netlify-ignore.sh`](../scripts/netlify-ignore.sh) — builds when `package.json` changes or when there is no cached build to compare against. **Canceled** in the Deploys list = skipped by this rule.
- Do **not** set the Netlify base directory to `web/` — monorepo root is canonical.

`liftledger.fit` expired; do not assume that domain is live. Prefer Pi URL + rebrand (see backlog Next).

## Firebase

Project id: `lift-ledger-8f627`

```bash
npx firebase login
npm run deploy:firestore:rules
npm run deploy:firestore:indexes
npm run deploy:firestore          # rules + indexes
npm run deploy:storage:rules
```

Rules apply immediately. Composite indexes may stay in “Building” for a few minutes after deploy.

### Functions (Health ingest + future AI)

Firebase Functions live in `functions/` (Blaze plan). Deployed separately from the Pi web container:

```bash
npm run deploy:functions          # when script exists
firebase deploy --only functions
```

Health ingest: shared secret header (not user Admin SDK). See [`apple-health-sync.md`](./apple-health-sync.md). AI Chat (Later) uses the same Functions project with a `premium` custom claim.

**Note:** Function changes do **not** rebuild the Pi image. Redeploy Functions independently.

## Release habit

1. Land work on `main` with tests green.
2. Bump `3.x.y` in root / shared / web package.json (+ lockfile workspace entries + Settings footer).
3. Tag `vX.Y.Z`, push commit + tag.
4. Optional: `gh release create` with short notes.
5. Rebuild/restart the Pi Docker image with the new commit; deploy Firebase rules/indexes/functions when they change.
6. Confirm it shipped: Settings footer shows the new version on the Pi URL.

## Related

- Local emulators: [Development](./development.md)
- Collections / rules intent: [Data model](./data-model.md)
- Health sync: [Apple Health sync](./apple-health-sync.md)
