import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  mergeExercisesSkippingImportIds,
  normalizeHealthWorkout,
  mapActivityToType,
  importSourceLabel,
} from "../integrations/healthIngest";
import { detectFormat } from "../import/detect";
import { parseImportFile } from "../import/parseFile";
import { rowsToImportedDays } from "../import/toDays";

const mapMyFixture = readFileSync(new URL("../__fixtures__/mapmy-workout-history.csv", import.meta.url), "utf8");

describe("health ingest normalize", () => {
  it("maps run and walk separately", () => {
    expect(mapActivityToType("Running")).toBe("run");
    expect(mapActivityToType("Walk")).toBe("walk");
    expect(mapActivityToType("Hiking")).toBe("hike");
  });

  it("builds cardio exercise with miles and derived pace", () => {
    const result = normalizeHealthWorkout({
      externalId: "abc-123",
      date: "2026-03-01",
      activity: "Run",
      durationSeconds: 1800,
      distanceMiles: 3,
      source: "apple_health",
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    expect(result.exercise.importId).toBe("health:abc-123");
    expect(result.exercise.cardioData?.duration).toBe(1800);
    expect(result.exercise.cardioData?.distance).toBe(3);
    expect(result.exercise.cardioData?.pace).toBe(600);
    expect(result.exercise.cardioData?.activityType).toBe("run");
  });

  it("rejects missing duration and distance", () => {
    const result = normalizeHealthWorkout({
      externalId: "x",
      date: "2026-03-01",
      activity: "Run",
      source: "apple_health",
    });
    expect(result.ok).toBe(false);
  });

  it("skips duplicate importIds on merge", () => {
    const existing = [
      {
        name: "Running",
        modality: "cardio" as const,
        importId: "mapmy:1",
        cardioData: { duration: 600, activityType: "run" as const },
      },
    ];
    const incoming = [
      {
        name: "Running",
        modality: "cardio" as const,
        importId: "mapmy:1",
        cardioData: { duration: 600, activityType: "run" as const },
      },
      {
        name: "Walking",
        modality: "cardio" as const,
        importId: "mapmy:2",
        cardioData: { duration: 900, distance: 1, activityType: "walk" as const },
      },
    ];
    const merged = mergeExercisesSkippingImportIds(existing, incoming);
    expect(merged.added).toBe(1);
    expect(merged.skippedDuplicates).toBe(1);
    expect(merged.exercises).toHaveLength(2);
  });

  it("skips manually logged cardio that matches MapMy fingerprint and stamps importId", () => {
    const existing = [
      {
        name: "Walking",
        modality: "cardio" as const,
        cardioData: { duration: 2410, distance: 2.01, activityType: "walk" as const },
      },
    ];
    const incoming = [
      {
        name: "Walking",
        modality: "cardio" as const,
        importId: "mapmy:mmw-222",
        cardioData: { duration: 2400, distance: 2, activityType: "walk" as const },
      },
    ];
    const merged = mergeExercisesSkippingImportIds(existing, incoming);
    expect(merged.added).toBe(0);
    expect(merged.skippedDuplicates).toBe(1);
    expect(merged.exercises).toHaveLength(1);
    expect(merged.exercises[0].importId).toBe("mapmy:mmw-222");
  });

  it("replaceCardio drops existing cardio and keeps lifts", () => {
    const existing = [
      {
        name: "Squat",
        modality: "strength" as const,
        strengthSets: [{ reps: 5, weight: 225 }],
      },
      {
        name: "Walking",
        modality: "cardio" as const,
        cardioData: { duration: 1800, distance: 1.5, activityType: "walk" as const },
      },
    ];
    const incoming = [
      {
        name: "Walking",
        modality: "cardio" as const,
        importId: "mapmy:mmw-9",
        cardioData: { duration: 1860, distance: 1.55, activityType: "walk" as const },
      },
    ];
    const merged = mergeExercisesSkippingImportIds(existing, incoming, { replaceCardio: true });
    expect(merged.replacedCardio).toBe(1);
    expect(merged.exercises).toHaveLength(2);
    expect(merged.exercises[0].name).toBe("Squat");
    expect(merged.exercises[1].cardioData?.duration).toBe(1860);
    expect(merged.exercises[1].importId).toBe("mapmy:mmw-9");
  });

  it("labels import sources", () => {
    expect(importSourceLabel("mapmy:x")).toBe("MapMy");
    expect(importSourceLabel("health:y")).toBe("Health");
    expect(importSourceLabel("strava:1")).toBe("Strava");
    expect(importSourceLabel("garmin:1")).toBe("Garmin");
    expect(importSourceLabel("imp_1")).toBe("Imported");
    expect(importSourceLabel(undefined)).toBeNull();
  });
});

describe("MapMyFitness CSV", () => {
  const csv = `Date Submitted,Workout Date,Activity Type,Calories Burned,Distance (mi),Workout Time (seconds),Avg Pace,Source Key
01/02/2026,01/01/2026,Run,300,3.10,1860,10:00,mmw-111
01/03/2026,01/02/2026,Walk,120,2.00,2400,20:00,mmw-222
`;

  it("detects MapMyFitness headers", () => {
    expect(
      detectFormat([
        "Date Submitted",
        "Workout Date",
        "Activity Type",
        "Distance (mi)",
        "Workout Time (seconds)",
      ])
    ).toBe("mapmyfitness");
  });

  it("parses runs and walks without merging types", () => {
    const preview = parseImportFile(csv);
    expect(preview.format).toBe("mapmyfitness");
    expect(preview.rows).toHaveLength(2);
    expect(preview.rows[0].cardioType).toBe("run");
    expect(preview.rows[1].cardioType).toBe("walk");
    expect(preview.rows[0].sourceExternalId).toBe("mapmy:mmw-111");

    const days = rowsToImportedDays(preview.rows);
    expect(days).toHaveLength(2);
    expect(days[0].exercises[0].importId).toBe("mapmy:mmw-111");
    expect(days[0].exercises[0].cardioData?.activityType).toBe("run");
    expect(days[1].exercises[0].cardioData?.activityType).toBe("walk");
    expect(days[0].exercises[0].cardioData?.distance).toBeCloseTo(3.1, 5);
  });

  it("parses the real MapMyWalk workout_history export", () => {
    const preview = parseImportFile(mapMyFixture);
    expect(preview.format).toBe("mapmyfitness");
    expect(preview.rows.length).toBeGreaterThan(10);
    expect(preview.rows.some((row) => row.cardioType === "run")).toBe(true);
    expect(preview.rows.some((row) => row.cardioType === "walk")).toBe(true);
    // Link column → stable id (no Source Key in current export)
    expect(preview.rows[0].sourceExternalId).toMatch(/^mapmy:\d+$/);
    expect(preview.rows[0].durationSeconds).toBe(580);
    expect(preview.rows[0].distanceMiles).toBeCloseTo(1.02043, 5);
    // "Dec. 2, 2026" style dates
    expect(preview.rows[0].date).toBe("2026-12-02");
    const days = rowsToImportedDays(preview.rows);
    expect(days.length).toBe(preview.dayCount);
    expect(days[0].exercises[0].importId).toMatch(/^mapmy:\d+$/);
  });
});

describe("Strava activities.csv", () => {
  const csv = `Activity ID,Activity Date,Activity Name,Activity Type,Elapsed Time,Distance,Moving Time
111,"Jan 1, 2026, 7:00:00 AM",Morning Run,Run,1900,5000,1860
222,"Jan 2, 2026, 8:00:00 AM",Easy Walk,Walk,2500,3200,2400
`;

  it("detects and parses meters + moving time", () => {
    expect(
      detectFormat([
        "Activity ID",
        "Activity Date",
        "Activity Name",
        "Activity Type",
        "Elapsed Time",
        "Distance",
        "Moving Time",
      ])
    ).toBe("strava");
    const preview = parseImportFile(csv);
    expect(preview.format).toBe("strava");
    expect(preview.rows).toHaveLength(2);
    expect(preview.rows[0].sourceExternalId).toBe("strava:111");
    expect(preview.rows[0].durationSeconds).toBe(1860);
    expect(preview.rows[0].distanceMiles).toBeCloseTo(5000 / 1609.344, 5);
    expect(preview.rows[0].cardioType).toBe("run");
    expect(preview.rows[1].cardioType).toBe("walk");
  });
});

describe("Garmin Connect CSV", () => {
  const csv = `Activity Type,Date,Favorite,Title,Distance,Calories,Time,Avg Pace,Moving Time
Running,2026-01-01 07:00:00,false,Tempo,5.00,400,0:31:00,6:12,0:31:00
Walking,2026-01-02 08:00:00,false,Neighborhood,2.00,150,0:40:00,20:00,0:40:00
`;

  it("detects and parses clock durations (km default)", () => {
    expect(
      detectFormat(["Activity Type", "Date", "Favorite", "Title", "Distance", "Calories", "Time", "Avg Pace"])
    ).toBe("garmin");
    const preview = parseImportFile(csv, { distanceUnit: "km" });
    expect(preview.format).toBe("garmin");
    expect(preview.rows).toHaveLength(2);
    expect(preview.rows[0].durationSeconds).toBe(1860);
    expect(preview.rows[0].distanceMiles).toBeCloseTo(5 / 1.60934, 4);
    expect(preview.rows[0].cardioType).toBe("run");
    expect(preview.rows[0].sourceExternalId?.startsWith("garmin:")).toBe(true);
  });
});
