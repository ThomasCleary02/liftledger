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
  source?: "apple_health" | "mapmyfitness" | "strava" | "garmin" | "csv";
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
  if (
    id.startsWith("mapmy:") ||
    id.startsWith("health:") ||
    id.startsWith("strava:") ||
    id.startsWith("garmin:") ||
    id.startsWith("imp_")
  ) {
    return id;
  }
  if (source === "strava") return `strava:${id}`;
  if (source === "garmin") return `garmin:${id}`;
  if (source === "mapmyfitness" || source === "csv") return `mapmy:${id}`;
  return `health:${id}`;
}

/** Human label for day-log chip from exercise.importId prefix. */
export function importSourceLabel(importId?: string): string | null {
  if (!importId) return null;
  if (importId.startsWith("mapmy:")) return "MapMy";
  if (importId.startsWith("health:")) return "Health";
  if (importId.startsWith("strava:")) return "Strava";
  if (importId.startsWith("garmin:")) return "Garmin";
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

const DURATION_MATCH_SEC = 90;
const DISTANCE_MATCH_MI = 0.05;

/** Soft match for cardio already logged without a MapMy/Health importId. */
export function cardioLooksLikeDuplicate(existing: Exercise, incoming: Exercise): boolean {
  if (existing.modality !== "cardio" || incoming.modality !== "cardio") return false;
  const a = existing.cardioData;
  const b = incoming.cardioData;
  if (!a || !b) return false;

  const aType = a.activityType || "other";
  const bType = b.activityType || "other";
  if (aType !== "other" && bType !== "other" && aType !== bType) return false;
  if (aType === "other" && bType === "other") {
    const an = (existing.name || "").toLowerCase();
    const bn = (incoming.name || "").toLowerCase();
    if (an && bn && an !== bn && !an.includes(bn) && !bn.includes(an)) return false;
  }

  const aDur = Number(a.duration) || 0;
  const bDur = Number(b.duration) || 0;
  const aDist = a.distance != null ? Number(a.distance) : undefined;
  const bDist = b.distance != null ? Number(b.distance) : undefined;

  const durationClose = aDur > 0 && bDur > 0 && Math.abs(aDur - bDur) <= DURATION_MATCH_SEC;
  const distanceClose =
    aDist != null && bDist != null && aDist > 0 && bDist > 0 && Math.abs(aDist - bDist) <= DISTANCE_MATCH_MI;

  if (distanceClose && (durationClose || aDur <= 0 || bDur <= 0)) return true;
  if (durationClose && (aDist == null || bDist == null || aDist <= 0 || bDist <= 0)) return true;
  if (durationClose && distanceClose) return true;
  return false;
}

export type MergeExercisesOptions = {
  /**
   * When true and the incoming batch includes cardio: drop all existing cardio
   * on the day, keep strength/calisthenics, then add incoming (MapMy becomes source of truth).
   */
  replaceCardio?: boolean;
};

/**
 * Append incoming exercises, skipping duplicates by stable importId, or by
 * cardio fingerprint (activity + duration/distance) when an older log has no id.
 * Soft matches also stamp the incoming importId onto the existing exercise.
 * With `replaceCardio`, existing cardio on the day is removed and replaced by incoming cardio.
 */
export function mergeExercisesSkippingImportIds(
  existing: Exercise[],
  incoming: Exercise[],
  options?: MergeExercisesOptions
): { exercises: Exercise[]; added: number; skippedDuplicates: number; replacedCardio: number } {
  const incomingHasCardio = incoming.some((ex) => ex.modality === "cardio");
  if (options?.replaceCardio && incomingHasCardio) {
    const kept = existing.filter((ex) => ex.modality !== "cardio");
    const replacedCardio = existing.length - kept.length;
    const nonCardioIncoming = incoming.filter((ex) => ex.modality !== "cardio");
    const cardioIncoming = incoming.filter((ex) => ex.modality === "cardio");
    const mergedRest = mergeExercisesSkippingImportIds(kept, nonCardioIncoming);
    return {
      exercises: [...mergedRest.exercises, ...cardioIncoming],
      added: cardioIncoming.length + mergedRest.added,
      skippedDuplicates: mergedRest.skippedDuplicates,
      replacedCardio,
    };
  }

  const next = existing.map((ex) => ({ ...ex }));
  const seen = new Set(next.map((ex) => ex.importId).filter((id): id is string => Boolean(id)));
  const toAdd: Exercise[] = [];
  let skippedDuplicates = 0;

  for (const ex of incoming) {
    if (ex.importId && seen.has(ex.importId)) {
      skippedDuplicates += 1;
      continue;
    }

    const softExistingIndex = next.findIndex((existingEx) => cardioLooksLikeDuplicate(existingEx, ex));
    if (softExistingIndex >= 0) {
      skippedDuplicates += 1;
      if (ex.importId && !next[softExistingIndex].importId) {
        next[softExistingIndex] = { ...next[softExistingIndex], importId: ex.importId };
        seen.add(ex.importId);
      }
      continue;
    }

    const softQueued = toAdd.some((queued) => cardioLooksLikeDuplicate(queued, ex));
    if (softQueued) {
      skippedDuplicates += 1;
      continue;
    }

    if (ex.importId) seen.add(ex.importId);
    toAdd.push(ex);
  }

  return {
    exercises: [...next, ...toAdd],
    added: toAdd.length,
    skippedDuplicates,
    replacedCardio: 0,
  };
}
