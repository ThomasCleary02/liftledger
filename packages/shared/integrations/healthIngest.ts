/**
 * Lean Apple Health / MapMyWalk → LiftLedger cardio shape.
 * No calories, GPS, HR, or elevation.
 */
import type { CardioActivityType } from "../cardio";
import { inferCardioActivityType } from "../cardio";
import type { Exercise } from "../firestore/workouts";

export type HealthWorkoutInput = {
  /** Stable id from Health UUID or MapMy Source Key */
  externalId: string;
  /** Local calendar day YYYY-MM-DD */
  date: string;
  /** Activity label or type string from the source */
  activity?: string;
  durationSeconds?: number;
  distanceMiles?: number;
  /** Seconds per mile when known */
  paceSecondsPerMile?: number;
  source?: "apple_health" | "mapmyfitness" | "csv";
  displayName?: string;
};

export type HealthNormalizeResult =
  | { ok: true; date: string; exercise: Exercise }
  | { ok: false; error: string };

const ACTIVITY_ALIASES: Record<string, CardioActivityType> = {
  run: "run",
  running: "run",
  jog: "run",
  jogging: "run",
  walk: "walk",
  walking: "walk",
  hike: "hike",
  hiking: "hike",
  bike: "bike",
  biking: "bike",
  cycling: "bike",
  bicycle: "bike",
  row: "row",
  rowing: "row",
  stair: "stair",
  stairs: "stair",
  elliptical: "elliptical",
  swim: "swim",
  swimming: "swim",
};

export function mapActivityToType(activity?: string): CardioActivityType {
  const key = (activity || "").toLowerCase().trim();
  if (!key) return "other";
  if (ACTIVITY_ALIASES[key]) return ACTIVITY_ALIASES[key];
  for (const [alias, type] of Object.entries(ACTIVITY_ALIASES)) {
    if (key.includes(alias)) return type;
  }
  return inferCardioActivityType(activity);
}

export function cardioDisplayName(type: CardioActivityType, fallback?: string): string {
  if (fallback && fallback.trim()) return fallback.trim();
  switch (type) {
    case "run":
      return "Running";
    case "walk":
      return "Walking";
    case "hike":
      return "Hiking";
    case "bike":
      return "Cycling";
    case "row":
      return "Rowing";
    case "stair":
      return "Stairs";
    case "elliptical":
      return "Elliptical";
    case "swim":
      return "Swimming";
    default:
      return "Cardio";
  }
}

export function externalImportId(source: HealthWorkoutInput["source"], externalId: string): string {
  const id = (externalId || "").trim();
  if (!id) return "";
  if (id.startsWith("mapmy:") || id.startsWith("health:") || id.startsWith("imp_")) return id;
  if (source === "mapmyfitness" || source === "csv") return `mapmy:${id}`;
  return `health:${id}`;
}

/** Human label for day-log chip from exercise.importId prefix. */
export function importSourceLabel(importId?: string): string | null {
  if (!importId) return null;
  if (importId.startsWith("mapmy:")) return "MapMy";
  if (importId.startsWith("health:")) return "Health";
  if (importId.startsWith("imp_")) return "Imported";
  return null;
}

export function normalizeHealthWorkout(input: HealthWorkoutInput): HealthNormalizeResult {
  const date = (input.date || "").trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return { ok: false, error: "date must be local YYYY-MM-DD" };
  }
  const duration = Number(input.durationSeconds) || 0;
  const distance = Number(input.distanceMiles) || 0;
  if (duration <= 0 && distance <= 0) {
    return { ok: false, error: "durationSeconds or distanceMiles required" };
  }
  const importId = externalImportId(input.source || "apple_health", input.externalId);
  if (!importId) return { ok: false, error: "externalId required" };

  const activityType = mapActivityToType(input.activity);
  let pace = input.paceSecondsPerMile != null ? Number(input.paceSecondsPerMile) : undefined;
  if ((pace == null || !(pace > 0)) && duration > 0 && distance > 0) {
    pace = duration / distance;
  }

  const exercise: Exercise = {
    name: cardioDisplayName(activityType, input.displayName),
    modality: "cardio",
    importId,
    cardioData: {
      duration: duration > 0 ? Math.round(duration) : 0,
      activityType,
      ...(distance > 0 ? { distance } : {}),
      ...(pace != null && pace > 0 ? { pace } : {}),
    },
  };
  return { ok: true, date, exercise };
}

/** Append incoming exercises, skipping any whose importId already exists on the day. */
export function mergeExercisesSkippingImportIds(
  existing: Exercise[],
  incoming: Exercise[]
): { exercises: Exercise[]; added: number; skippedDuplicates: number } {
  const seen = new Set(
    existing.map((ex) => ex.importId).filter((id): id is string => Boolean(id))
  );
  const toAdd: Exercise[] = [];
  let skippedDuplicates = 0;
  for (const ex of incoming) {
    if (ex.importId && seen.has(ex.importId)) {
      skippedDuplicates += 1;
      continue;
    }
    if (ex.importId) seen.add(ex.importId);
    toAdd.push(ex);
  }
  return {
    exercises: [...existing, ...toAdd],
    added: toAdd.length,
    skippedDuplicates,
  };
}
