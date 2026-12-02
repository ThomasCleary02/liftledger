import { describe, expect, it } from "vitest";
import {
  cardioMinutesToSeconds,
  formatCardioDuration,
  formatCardioDurationInput,
  formatDistance,
  formatGroupedNumber,
  formatPace,
  formatPaceAsSpeed,
  formatSpeed,
  formatWeight,
  formatWeightInput,
  getDistanceUnit,
  getWeightUnit,
  speedFromPace,
  toDisplayDistance,
  toDisplayWeight,
  toStoredDistance,
  toStoredWeight,
} from "../utils/units";

describe("units", () => {
  it("formats stored pounds in imperial and metric", () => {
    expect(formatWeight(165, "imperial")).toBe("165 lb");
    expect(formatWeight(165, "metric")).toBe("74.8 kg");
    expect(formatWeight(12500, "imperial")).toBe("12,500 lb");
  });

  it("groups large numbers with commas", () => {
    expect(formatGroupedNumber(12500)).toBe("12,500");
    expect(formatGroupedNumber(74.8, 1)).toBe("74.8");
  });

  it("derives speed from pace for dual display", () => {
    expect(speedFromPace(480)).toBeCloseTo(7.5, 5);
    expect(formatPaceAsSpeed(480, "imperial")).toBe("7.5 mph");
    expect(formatPaceAsSpeed(0, "imperial")).toBeNull();
  });

  it("round-trips weight through display conversion", () => {
    const stored = toStoredWeight(100, "metric");
    expect(toDisplayWeight(stored, "metric")).toBeCloseTo(100, 5);
    expect(toStoredWeight(135, "imperial")).toBe(135);
  });

  it("round-trips distance through display conversion", () => {
    const stored = toStoredDistance(5, "metric");
    expect(toDisplayDistance(stored, "metric")).toBeCloseTo(5, 5);
    expect(toStoredDistance(3.1, "imperial")).toBe(3.1);
  });

  it("formats distance, duration, pace, and speed", () => {
    expect(formatDistance(1, "imperial")).toBe("1.00 mi");
    expect(formatDistance(1, "metric")).toBe("1.61 km");
    expect(formatCardioDuration(0)).toBe("0m");
    expect(formatCardioDuration(90)).toBe("1m 30s");
    expect(formatCardioDuration(3660)).toBe("1h 1m");
    expect(formatCardioDurationInput(1950)).toBe("32.5");
    expect(cardioMinutesToSeconds(32.5)).toBe(1950);
    expect(formatPace(480, "imperial")).toBe("8:00/mi");
    expect(formatSpeed(6, "imperial")).toBe("6.0 mph");
    expect(getWeightUnit("metric")).toBe("kg");
    expect(getDistanceUnit("imperial")).toBe("mi");
    expect(formatWeightInput(135.4, "imperial")).toBe("135");
  });
});
