# Apple Health sync

Lean bridge: **Apple Health workouts** → Apple Shortcuts → Firebase Function → Firestore `days` cardio. No calories, GPS, or heart rate. No native iOS app and no paid Apple Developer account required for Shortcuts.

Any app that writes workouts to Health can feed this (Watch, Fitness, MapMyWalk, Strava, etc.). CSV import remains a separate catch-up path for bulk history.

Frontend remains the **Next.js** PWA on the Raspberry Pi. See also [`hosting.md`](./hosting.md).

## Data contract (v1)

| Field | Stored as |
|---|---|
| Activity (run / walk / hike / …) | `cardioData.activityType` + display name |
| Local day | day `date` (`YYYY-MM-DD`) |
| Duration | `cardioData.duration` (seconds) |
| Distance | `cardioData.distance` (**miles**) |
| Avg pace (optional) | `cardioData.pace` (seconds per mile) |
| Stable id | `exercise.importId` (`mapmy:…` or `health:…`) |

Run and walk stay **separate** (no PR merge). Re-import / re-sync skips matching `importId`s.

## Phase A — Historical CSV

1. Export: [MapMyFitness CSV](https://www.mapmyfitness.com/workout/export/csv) (Walk/Run/Ride share this). **Bulk CSV is an MVP feature** on free MapMyWalk — if the link paywalls you, use Health/Shortcuts or wait for a paid export/API.
2. In the PWA: **Settings → Import → File**, upload the CSV.
3. Format auto-detects as **mapmyfitness**. Preview, then commit (merge). Optional: **Replace existing cardio on these days** to overwrite older rounded times.
4. Re-uploading the same file should add **0** new rows (dedup by `mapmy:` id from the workout **Link** URL, or Source Key when present) unless replace is on.

Regression fixture: [`packages/shared/__fixtures__/mapmy-workout-history.csv`](../packages/shared/__fixtures__/mapmy-workout-history.csv) (real Walk export: `Dec. 2, 2026` dates, `Avg Pace (min/mi)`, `Workout Time (seconds)`, Link ids).

Also auto-detected:

| Source | File | Notes |
|--------|------|--------|
| Strava | Account bulk zip → `activities.csv` | Distance is **meters**; prefers Moving Time |
| Garmin Connect | Activities → Export CSV | Distance often unlabeled — confirm km vs mi |

Parsers: [`mapmyfitness.ts`](../packages/shared/import/mapmyfitness.ts), [`strava.ts`](../packages/shared/import/strava.ts), [`garmin.ts`](../packages/shared/import/garmin.ts).

## Phase B — Firebase Function

Endpoint (after deploy):

`POST https://us-central1-lift-ledger-8f627.cloudfunctions.net/ingestAppleHealthWorkouts`

**Headers**

- `Content-Type: application/json`
- `X-Ingest-Secret: <secret>` (or `Authorization: Bearer <secret>`)

**Body**

```json
{
  "userId": "<firebase-auth-uid>",
  "workouts": [
    {
      "externalId": "health-or-mapmy-stable-id",
      "date": "2026-03-01",
      "activity": "Running",
      "durationSeconds": 1860,
      "distanceMiles": 3.1,
      "paceSecondsPerMile": 600,
      "source": "apple_health"
    }
  ]
}
```

**Response:** `{ ok, imported, skippedDuplicates, errors? }`

### Deploy (owner)

1. Firebase project on **Blaze**.
2. Set secret: `firebase functions:secrets:set INGEST_SECRET --project lift-ledger-8f627`
3. From repo root: `npm install --prefix functions` then `npm run deploy:functions`
4. Confirm Auth / App Check are not blocking the HTTP function (secret is the gate).

Code: [`functions/src/index.ts`](../functions/src/index.ts).

## Phase C — Apple Shortcut (manual then schedule)

In the PWA: **Settings → Health sync** — why it exists, copy buttons for Firebase user id + ingest URL, and the Shortcut steps. (Ingest secret stays out of the app; use `.ingest-secret` on the deploy machine.)

Also: **Settings → Sign-in** shows the same user id with Copy, plus a link to the tutorial.

1. **Find Health Samples** → Workout; filter Running (add Walk/Hike as needed); last **2 days**.
2. For each sample, collect start date, duration, distance, UUID (if available).
3. Convert distance to **miles**, duration to **seconds**, date to local `YYYY-MM-DD`.
4. Build JSON matching the body above (`userId` from Settings → Health sync).
5. **Get Contents of URL** → POST to the Function URL with `X-Ingest-Secret`.
6. Show notification from `imported` / `skippedDuplicates`.

### Automation

Prefer a **daily** Personal Automation (morning) over workout-end triggers — third-party apps often write to Health after the workout ends. Use a 48-hour lookback so late writes still land.

Workout-end automation is optional; test whether your sources appear in Health quickly enough.

### Permissions

- Shortcuts must be allowed to read Workouts in Health.
- Each source app must be allowed to write workouts into Apple Health.

## Day log UX

Imported cardio shows a small **MapMy** or **Health** chip next to the activity label when `importId` uses those prefixes.

## Checklist

| Scenario | Expect |
|---|---|
| CSV import | Cardio on correct local dates |
| CSV re-import | No duplicates |
| Shortcut first run | Rows appear in day log |
| Shortcut second run | `skippedDuplicates` > 0, no extras |
| Run + walk same day | Two exercises; PRs stay separate |
| Missing pace | Still imports; pace derived when distance+duration exist |
| Missing distance | Imports if duration present |

## Out of scope

Calories, routes, elevation, HR, Nuxt, Expo HealthKit (v4 candidate).
