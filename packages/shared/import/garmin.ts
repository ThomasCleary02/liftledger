import { parseDateCell, parseNumber, pick } from "./csv";
import type { DateOrder } from "./csv";
import { distanceToMiles } from "./rows";
import { externalImportId, mapActivityToType, cardioDisplayName } from "../integrations/healthIngest";
import type { DistanceUnit, ImportRow } from "./types";

/** Garmin Connect “Export to CSV” from All Activities. */
export function isGarminHeaders(headers: string[]): boolean {
  const n = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim());
  const has = (part: string) => n.some((h) => h === part || h.startsWith(part) || h.includes(part));
  // Favorite is a strong Garmin fingerprint; Title + Activity Type + Date is the core row shape.
  return (
    has("activity type") &&
    has("date") &&
    has("distance") &&
    (has("favorite") || has("title")) &&
    (has("time") || has("moving time") || has("elapsed time"))
  );
}

function parseClockToSeconds(raw: string): number | undefined {
  const text = (raw || "").trim();
  if (!text || text === "--") return undefined;
  const m = text.match(/^(\d+):(\d{2})(?::(\d{2}))?$/);
  if (!m) return undefined;
  if (m[3] != null) return Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  // MM:SS when under an hour
  return Number(m[1]) * 60 + Number(m[2]);
}

function garminDistanceUnit(record: Record<string, string>, fallback: DistanceUnit): DistanceUnit {
  const headerHint = Object.keys(record).join(" ").toLowerCase();
  if (/distance\s*\(\s*km\s*\)|distance_km/.test(headerHint)) return "km";
  if (/distance\s*\(\s*mi\s*\)|distance_mi|distance\s*\(\s*miles?\s*\)/.test(headerHint)) return "mi";
  return fallback;
}

export function parseGarminRecord(
  record: Record<string, string>,
  dateOrder: DateOrder = "mdy",
  distanceUnit: DistanceUnit = "mi"
): ImportRow | null {
  const dateRaw = pick(record, ["Date", "date", "Start Time", "start_time"]);
  // Garmin Date is often "2024-11-03 07:15:22" or locale; take the calendar day.
  const date = dateRaw ? parseDateCell(dateRaw.split(/[T\s]/)[0] || dateRaw, dateOrder) || parseDateCell(dateRaw, dateOrder) : null;
  const activity = pick(record, ["Activity Type", "activity_type", "Type"]);
  if (!date || !activity) return null;

  const moving = pick(record, ["Moving Time", "moving_time"]);
  const elapsed = pick(record, ["Elapsed Time", "elapsed_time"]);
  const time = pick(record, ["Time", "time", "Duration"]);
  const durationSec =
    parseClockToSeconds(moving || "") ||
    parseClockToSeconds(elapsed || "") ||
    parseClockToSeconds(time || "");

  const distanceRaw = parseNumber(pick(record, ["Distance", "distance"]));
  if (distanceRaw != null && !Number.isFinite(distanceRaw)) return null;
  // Garmin uses "--" for empty; parseNumber already strips non-digits.
  const unit = garminDistanceUnit(record, distanceUnit);
  const distanceMiles =
    distanceRaw != null && distanceRaw > 0 ? distanceToMiles(distanceRaw, unit) : undefined;

  if (!(durationSec && durationSec > 0) && !(distanceMiles && distanceMiles > 0)) return null;

  const activityType = mapActivityToType(activity);
  const title = pick(record, ["Title", "title", "Activity Name"]);
  const external =
    `${date}_${activityType}_${Math.round(durationSec || 0)}_${(distanceMiles || 0).toFixed(4)}`;

  const paceRaw = pick(record, ["Avg Pace", "Average Pace", "avg_pace"]);
  let pace: number | undefined;
  const paceClock = parseClockToSeconds(paceRaw || "");
  if (paceClock != null && paceClock > 0) {
    // Garmin pace is per km or per mile matching distance unit.
    pace = unit === "km" ? paceClock / 0.621371192 : paceClock;
  } else if (durationSec && durationSec > 0 && distanceMiles && distanceMiles > 0) {
    pace = durationSec / distanceMiles;
  }

  return {
    date,
    exerciseName: cardioDisplayName(activityType, title || activity),
    setIndex: 1,
    modality: "cardio",
    cardioType: activityType,
    durationSeconds: durationSec && durationSec > 0 ? Math.round(durationSec) : undefined,
    distanceMiles: distanceMiles && distanceMiles > 0 ? distanceMiles : undefined,
    paceSecondsPerMile: pace && pace > 0 ? pace : undefined,
    sourceExternalId: externalImportId("garmin", external),
    ...(title && title !== activity ? { notes: title } : {}),
  };
}
