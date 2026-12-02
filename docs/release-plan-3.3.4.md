# Release Plan: 3.3.4 — SHIPPED

**Status:** Shipped as **v3.3.4** (`2621443`), follow-up **v3.3.5** (`024a8c6`) for Netlify ignore + icons + catalog tooling.

Canonical history: [`roadmap.md`](./roadmap.md) Shipped table. Active work: [`BACKLOG.md`](../BACKLOG.md) **Now** (Health sync + catch-up).

This file is retained so old links do not 404. Do not treat items below as open work.

## What landed

- Calisthenics +lbs width; stair `steps`; day overview
- History-ranked search + recent strip + modality chips
- Cardio PR display prefs + taxonomy roots
- Gym machine catalog pass + prod seed scripts
- Lean medals (Platinum/Diamond, soft-retire, challenges)
- Share PNG polish + in-app preview
- Analytics period range, empty states, leaderboard distance families

## Note on deploy

v3.3.4 was initially **Canceled** on Netlify (empty build cache + ignore rule). Fixed in v3.3.5 via `scripts/netlify-ignore.sh`. Production web host has since moved to **Raspberry Pi Docker** — see [`hosting.md`](./hosting.md).
