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

  it("labels import sources", () => {
    expect(importSourceLabel("mapmy:x")).toBe("MapMy");
    expect(importSourceLabel("health:y")).toBe("Health");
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
});
