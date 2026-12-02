import { parseDateCell, parseNumber, pick } from "./csv";
import type { DateOrder } from "./csv";
import { externalImportId, mapActivityToType, cardioDisplayName } from "../integrations/healthIngest";
import type { ImportRow } from "./types";

/** Strava bulk export `activities.csv` (English headers). */
export function isStravaHeaders(headers: string[]): boolean {
  const n = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  const has = (part: string) => n.some((h) => h === part || h.includes(part));
  return (
    (has("activity id") || has("activity date")) &&
    has("activity type") &&
    (has("moving time") || has("elapsed time")) &&
    has("distance")
  );
}

/**
 * Strava bulk Distance is meters. Prefer Moving Time (excludes pauses).
 * Activity Date is a locale display string; Date.parse handles English forms.
 */
export function parseStravaRecord(record: Record<string, string>, dateOrder: DateOrder = "mdy"): ImportRow | null {
  const dateRaw = pick(record, ["Activity Date", "activity_date", "Start Time", "start_time"]);
  const date = dateRaw ? parseDateCell(dateRaw, dateOrder) : null;
  const activity = pick(record, ["Activity Type", "activity_type", "Type", "Sport"]);
  if (!date || !activity) return null;

  const moving = parseNumber(pick(record, ["Moving Time", "moving_time"]));
  const elapsed = parseNumber(pick(record, ["Elapsed Time", "elapsed_time"]));
  const durationSec =
    moving != null && moving > 0 ? moving : elapsed != null && elapsed > 0 ? elapsed : undefined;

  // Prefer the first Distance column; Strava stores meters in the bulk export.
  const distanceMeters = parseNumber(pick(record, ["Distance", "distance"]));
  const distanceMiles =
    distanceMeters != null && distanceMeters > 0 ? distanceMeters / 1609.344 : undefined;

  if (!(durationSec && durationSec > 0) && !(distanceMiles && distanceMiles > 0)) return null;

  const activityType = mapActivityToType(activity);
  const activityId = pick(record, ["Activity ID", "activity_id", "ID", "Id"]);
  const external =
    (activityId && activityId.trim()) ||
    `${date}_${activityType}_${Math.round(durationSec || 0)}_${(distanceMiles || 0).toFixed(4)}`;

  const pace =
    durationSec && durationSec > 0 && distanceMiles && distanceMiles > 0
      ? durationSec / distanceMiles
      : undefined;

  return {
    date,
    exerciseName: cardioDisplayName(activityType, pick(record, ["Activity Name", "activity_name"]) || activity),
    setIndex: 1,
    modality: "cardio",
    cardioType: activityType,
    durationSeconds: durationSec && durationSec > 0 ? Math.round(durationSec) : undefined,
    distanceMiles: distanceMiles && distanceMiles > 0 ? distanceMiles : undefined,
    paceSecondsPerMile: pace && pace > 0 ? pace : undefined,
    sourceExternalId: externalImportId("strava", external),
  };
}
