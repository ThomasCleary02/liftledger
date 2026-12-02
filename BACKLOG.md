# Product backlog

One list. **Now** is next to ship. **Next** is planned. **Later** is parked until a feature exists. Medal ideas that are not live stay in `packages/shared/achievements.ts` (`ACHIEVEMENT_ROADMAP`) so they are not shown as fake locked medals.

Durable product/engineering knowledge lives in [`docs/`](./docs/README.md). Keep this file short.

## Now

**Target: Health sync + catch-up** (after **v3.3.5**). Docs/hosting must match Raspberry Pi self-host. See [`docs/apple-health-sync.md`](./docs/apple-health-sync.md).

### Catch-up
- Docs/backlog triage for shipped 3.3.4 / 3.3.5 (this cycle).
- Hosting docs: Pi + Docker primary; Netlify historical.

### Day log quick wins
- **Day overview PRs today** — count PRs earned on that local date.
- **Stronger post-save hint** — streak toast when a save continues a streak (beyond PR-only insights).

### Apple Health / MapMyWalk (lean)
- ~~**MapMyFitness CSV import**~~ — shipped (fixture: `packages/shared/__fixtures__/mapmy-workout-history.csv`). Strava/Garmin CSV too. Replace-cardio + decimal minutes on import/UI.
- **Firebase ingest Function** — code in `functions/`; still need Blaze secret + deploy + Shortcut on device.
- **Apple Shortcut** — scheduled ~48h window; document setup for owner + tester.
- ~~**Source hint in day log**~~ — MapMy / Health / Strava / Garmin chips.

### Account (after Health v1)
- **3.4.0 Account & Auth** — password reset visibility, email change, OAuth, Account hierarchy (was weekend target; still open).

## Next

**Rebrand (decide before any native/store release):** ~15 store apps share the LiftLedger name. Domain `liftledger.fit` expired — BrandMark / contact / manifest still say LiftLedger; pick a name before investing more.
- **Pick a name:** short, distinctive, fits medals/progress. Gate each candidate on: Play/App Store search, USPTO trademark search, `.app`/`.com` domain, social handles.
- **Visible branding only:** wordmark (`BrandMark`), manifest name/short_name, page titles/metadata, Settings footer, share PNGs, marketing/legal pages, contact email, docs. Regenerate icons/splash via `node scripts/generate-pwa-assets.mjs`.
- **Do not rename internals:** Firebase project `lift-ledger-8f627`, `@liftledger/*` packages, localStorage keys.
- **Domain:** new primary URL on Pi (or future host); update Firebase Auth authorized domains + `NEXT_PUBLIC_BASE_URL`.
- **Installed PWAs:** home-screen name/icon may need reinstall on iOS.

**After Health + 3.4.0:**

- Gym-floor offline logging: precache day shell + Firestore cache write-through.
- Wire medals the product already supports (week share, first friend, twelve weigh-ins).
- **Year wrapped** (+ light calisthenics line if earned). Persist `wrappedYearSeen`. Not a tab.
- Import that can prove a year of history.
- Starter programs with a real complete state.
- Head-to-head week on leaderboards.
- **Share card visual enhancements (phased):**
  - Phase 1 (week/medal PNG polish + in-app preview) shipped in **3.3.4**.
  - **Phase 2 - Animated GIFs for special occasions** (medal unlock, PR, challenge) — keep regular shares as PNG.
  - **Phase 3 - Advanced formats** (year wrapped video, interactive preview, multi aspect).
- Analytics Overview **This week** strip: page/swipe to **previous weeks**.
- Day **notes** editor (product/import already support notes; day UI never exposes them).
- **Calisthenics hold duration analytics.**
- **Settings redesign** - see `docs/ux-audit-2026-09.md`.
- **Exercise search filters** - deeper muscle-group filters.
- **Medal UI extras** - rarity %, opt-in progress bars.
- **Analytics charts expansion.**
- **Progress hints expansion.**
- **Profile enhancements** - avatar preview, bio, friend search/filter.
- **Day log polish** - bodyweight quick-add / trend if tracking enabled.

## Later

Durable medals philosophy: [`docs/medals.md`](./docs/medals.md) (one idea → one medal; lifetime vs challenge; no ROADMAP ghosts).

- Offline-first medal (“Quiet gym”) once offline logging works.
- Night/dawn medals if we store local log time.
- More medals as features land — do not grow the live catalog in bulk.
- **Medal design:** enough easy badges already. New medals should be a **distinct story**. Prefer soft-retire before adding. Live cardio ladder: **Engine** (10h) → **Heartwood** (30h) → **Long haul** (50h). Lifetime **Mileage club** (100 mi run) + **Ground game** (100 mi foot). Race run windows never merge walk miles; foot umbrellas may combine run+walk+hike for work medals only.
- **Lifetime milestones (sparse):** Platinum + Diamond live. Soft-retired: Quarter thousand / Two and a half million / PR burst ladder / Road fever & Road siege / Stair spark & Plank pulse. **Master** (or Champion) then **Legendary** reserved after Diamond — no live defs yet.
- **Challenge medals:** Fixed windows / bursts with unique names. Hard challenges count trained days only. Live set in medals.md.
- **Custom challenges (Later):** MapMyWalk-style user goals OK. Official medals only for *meta* engagement — never one catalog medal per custom goal.
- **Progression system expansion (multi-phase):** XP / ranks, quests, forum — only with real traction.
- **Customizable Analytics Overview.**
- **Calisthenics analytics (opt-in).**
- Template editor: nested sheet Back vs Done.
- **Catalog search keywords for brands / gym names** — hidden keywords only; no brand-named catalog rows.
- **Per-gym tag (later).**
- **Global leaderboards** — privacy-first.
- **AI Training Chat (premium beta — owner + 1 tester):** prepaid API balance, custom claim `premium`, Firebase Functions. See prior backlog notes; Stripe credits only if opened beyond friends.
- **MapMyFitness premium API** — if on MVP: pull workouts via API instead of CSV; same `mapmy:` ids / replace-cardio path. Free tier stays CSV-when-available + Health/Shortcuts.
- Native Expo integrations → candidate **v4**.

## Challenge medal ideas (Later — distinct stories)

See [`docs/medals.md`](./docs/medals.md).

## Explicitly not doing

- Fake locked medals from `ACHIEVEMENT_ROADMAP`.
- Merging run↔walk or barbell↔Smith↔machine PRs.
- My exercises filtering Strength/Cardio lists.
- Calories / GPS / HR as first-class day fields (Health import stays lean).
- Nuxt rewrite; Expo revive unless asked.
- Paying for other users’ AI usage without prepaid caps.
