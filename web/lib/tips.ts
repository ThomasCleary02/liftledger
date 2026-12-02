export const TIPS = [
  {
    id: "superset",
    title: "Supersets",
    body: "On a day with two or more lifts, tap the link icon on a card to pair it with the lift above. Use unlink to split them. Paired lifts show ⇄ in the name.",
  },
  {
    id: "favorites",
    title: "Favorites vs My exercises",
    body: "Star an exercise in search (or Settings → Favorite exercises) to pin it at the top of search. My exercises only shortens the PRs tab — it does not hide lifts from Strength or Cardio.",
  },
  {
    id: "analytics-period",
    title: "Analytics periods",
    body: "7d / 30d / 1y / All filter Overview, Strength, and Cardio. PRs are always all-time bests. Strength lists the most-logged lifts in that window; tap a row for the trend. Run/walk pace cards also show mph (or km/h) under the min/mi line.",
  },
  {
    id: "rest-injured",
    title: "Rest and injured days",
    body: "Mark rest from the day menu to keep your streak honest. Injured / skip does not count toward the streak, but you can still log work that day.",
  },
  {
    id: "week-share",
    title: "Share this week",
    body: "On Analytics → Overview, Share builds a simple image of which days you trained. Handy for a friend or your notes — it is not a social feed.",
  },
  {
    id: "search-history",
    title: "Search learns from you",
    body: "Once you’ve logged workouts, exercise search ranks lifts you’ve done before higher so repeats are faster to find.",
  },
  {
    id: "mapmy-import",
    title: "MapMyFitness CSV",
    body: "Settings → Import accepts a MapMyFitness workout CSV. Runs and walks stay separate. Re-importing the same file skips duplicates.",
  },
  {
    id: "health-sync",
    title: "Health sync (Shortcuts)",
    body: "To pull Apple Health workouts into LiftLedger, open Settings → Health sync. Copy your Firebase user id and the ingest URL into an Apple Shortcut, keep the ingest secret only in that Shortcut, and run it on a morning schedule. Any app that writes workouts to Health can feed this.",
  },
] as const;
