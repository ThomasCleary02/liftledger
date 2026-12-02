import { parseDateCell, parseNumber, pick } from "./csv";
import type { DateOrder } from "./csv";
import { distanceToMiles, durationSeconds } from "./rows";
import { externalImportId, mapActivityToType, cardioDisplayName } from "../integrations/healthIngest";
import type { ImportRow } from "./types";

/**
 * MapMyFitness / MapMyWalk / MapMyRun / MapMyRide workout CSV
 * (web export summary rows, not GPS tracks).
 */
export function isMapMyFitnessHeaders(headers: string[]): boolean {
  const n = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  const has = (part: string) => n.some((h) => h.includes(part));
  // "Workout Date" / "Date Submitted" distinguish MapMy from Garmin's plain "Date".
  return (
    has("activity type") &&
    (has("workout date") || has("date submitted") || has("workout_date")) &&
    (has("distance") || has("workout time") || has("workout_time"))
  );
}

function parsePaceToSecondsPerMile(raw: string, distanceMiles: number, durationSec: number): number | undefined {
  const text = (raw || "").trim();
  if (text) {
    // MM:SS per mile (MapMy common)
    const m = text.match(/^(\d+)\s*:\s*(\d{2})$/);
    if (m) return Number(m[1]) * 60 + Number(m[2]);
    const n = parseNumber(text);
    if (n != null && n > 0) {
      // Decimal minutes per mile (export uses e.g. 9.46473)
      if (n < 60) return n * 60;
      return n;
    }
  }
  if (durationSec > 0 && distanceMiles > 0) return durationSec / distanceMiles;
  return undefined;
}

/** Prefer Source Key; else workout id from the MapMy Link URL. */
function stableMapMyId(record: Record<string, string>, date: string, activity: string, duration: number, distance: number): string {
  const sourceKey = pick(record, ["Source Key", "source_key", "Workout Id", "Workout ID", "Id"]);
  if (sourceKey) return sourceKey.trim();
  const link = pick(record, ["Link", "link", "URL", "Workout URL"]);
  const fromLink = (link || "").match(/\/workout\/(\d+)/i);
  if (fromLink) return fromLink[1];
  return `${date}_${activity}_${Math.round(duration)}_${distance.toFixed(4)}`;
}

export function parseMapMyFitnessRecord(
  record: Record<string, string>,
  dateOrder: DateOrder = "mdy"
): ImportRow | null {
  const date =
    parseDateCell(pick(record, ["Workout Date", "workout_date", "Date"]), dateOrder) ||
    parseDateCell(pick(record, ["Date Submitted", "date_submitted"]), dateOrder);
  const activity = pick(record, ["Activity Type", "activity_type", "Activity"]);
  if (!date || !activity) return null;

  const distanceRaw = parseNumber(
    pick(record, ["Distance (mi)", "Distance (km)", "Distance", "distance_mi", "distance_km", "distance"])
  );
  const headerHint = Object.keys(record).join(" ").toLowerCase();
  const distanceUnit = /distance\s*\(\s*km\s*\)|distance_km/.test(headerHint) ? "km" : "mi";
  const distanceMiles = distanceRaw != null ? distanceToMiles(distanceRaw, distanceUnit as "mi" | "km") : undefined;

  const timeSec = parseNumber(
    pick(record, ["Workout Time (seconds)", "workout_time_seconds", "Time (seconds)", "Duration (seconds)"])
  );
  const timeMin = parseNumber(pick(record, ["Workout Time (minutes)", "Duration (minutes)", "Duration"]));
  let durationSec =
    timeSec != null && timeSec > 0
      ? timeSec
      : timeMin != null && timeMin > 0
        ? durationSeconds(timeMin, true)
        : undefined;

  // HH:MM:SS style duration
  if (durationSec == null) {
    const clock = pick(record, ["Workout Time", "Time", "Duration"]);
    const m = (clock || "").match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
    if (m) {
      durationSec =
        m[3] != null
          ? Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
          : Number(m[1]) * 60 + Number(m[2]);
    }
  }

  if (!(durationSec && durationSec > 0) && !(distanceMiles && distanceMiles > 0)) return null;

  const activityType = mapActivityToType(activity);
  const pace = parsePaceToSecondsPerMile(
    pick(record, [
      "Avg Pace (min/mi)",
      "Avg Pace (min/km)",
      "Avg Pace",
      "Average Pace",
      "avg_pace",
      "Pace",
    ]),
    distanceMiles || 0,
    durationSec || 0
  );
  const external = stableMapMyId(record, date, activityType, durationSec || 0, distanceMiles || 0);

  return {
    date,
    exerciseName: cardioDisplayName(activityType, activity),
    setIndex: 1,
    modality: "cardio",
    cardioType: activityType,
    durationSeconds: durationSec && durationSec > 0 ? Math.round(durationSec) : undefined,
    distanceMiles: distanceMiles && distanceMiles > 0 ? distanceMiles : undefined,
    paceSecondsPerMile: pace && pace > 0 ? pace : undefined,
    sourceExternalId: externalImportId("mapmyfitness", external),
  };
}
