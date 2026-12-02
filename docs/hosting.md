# Hosting

## Web (PWA) — Raspberry Pi (primary)

Production frontend runs on a Raspberry Pi via Docker (`Dockerfile` at repo root).

### First-time setup (once)

Do this **on the Pi** (SSH from your PC: `ssh pi@PI_IP` — username may be `pi` or whatever you created).

1. **Install Docker** (Raspberry Pi OS):

```bash
curl -fsSL https://get.docker.com | sh
sudo usermod -aG docker $USER
# log out and back in (or reboot) so docker works without sudo
```

2. **Clone the repo** (if you haven’t):

```bash
cd ~
git clone https://github.com/ThomasCleary02/liftledger.git
cd liftledger
```

3. **Create env file** with your Firebase web config:

```bash
cp .env.pi.example .env.pi
nano .env.pi
```

Fill in:

- `NEXT_PUBLIC_FIREBASE_API_KEY` — Firebase Console → Project settings → Web app
- `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` — usually `lift-ledger-8f627.firebaseapp.com`
- `NEXT_PUBLIC_BASE_URL` — how you’ll open the app, e.g. `http://192.168.1.50:3000` (use the Pi’s LAN IP)

4. **Deploy:**

```bash
bash scripts/deploy-pi.sh
```

First build on a Pi often takes **15–30 minutes**. When it finishes, open `NEXT_PUBLIC_BASE_URL` in a browser.

5. **Firebase Auth:** Console → Authentication → Settings → **Authorized domains** → add the Pi hostname or IP you use (e.g. `192.168.1.50`). Without this, sign-in fails.

### Updating to a new commit

On the Pi:

```bash
cd ~/liftledger   # or your clone path
git pull
bash scripts/deploy-pi.sh
```

That rebuilds the image and restarts the container. Check:

```bash
docker ps
curl -sI http://127.0.0.1:3000/login
```

### Manual Docker (same as the script)

```bash
# load vars from .env.pi first, or pass --build-arg explicitly
docker build -t liftledger-web \
  --build-arg NEXT_PUBLIC_FIREBASE_API_KEY=... \
  --build-arg NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=lift-ledger-8f627.firebaseapp.com \
  --build-arg NEXT_PUBLIC_BASE_URL=http://192.168.x.x:3000 \
  .

docker rm -f liftledger-web 2>/dev/null || true
docker run -d --name liftledger-web -p 3000:3000 --restart unless-stopped liftledger-web
```

**Important:** `NEXT_PUBLIC_*` are baked in at **build** time. Changing `.env.pi` requires a rebuild, not only a container restart.

### Reverse proxy (optional)

Terminate TLS at nginx/Caddy and proxy to `127.0.0.1:3000`. Keep `NEXT_PUBLIC_BASE_URL` equal to the public origin users type, then rebuild.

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

```bash
npm install --prefix functions
firebase functions:secrets:set INGEST_SECRET --project lift-ledger-8f627
npm run deploy:functions
```

See [`apple-health-sync.md`](./apple-health-sync.md). Deploy Functions from your **PC**, not the Pi (unless you prefer). The web app on the Pi does not need a Functions rebuild to show CSV import UI.

## Release habit

1. Land work on `main` with tests green.
2. Bump / tag when shipping a version.
3. On the Pi: `git pull && bash scripts/deploy-pi.sh`
4. Deploy Firebase rules/functions from PC when those change.
5. Confirm Settings footer / app behavior on the Pi URL.

## Related

- Local emulators: [Development](./development.md)
- Collections / rules: [Data model](./data-model.md)
- Health sync: [Apple Health sync](./apple-health-sync.md)
