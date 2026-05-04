import { describe, expect, it } from "vitest";
import { scoreSimilarity } from "./score";
import type { CompCandidate, CompFilter } from "./types";

const NOW = new Date("2026-05-01T00:00:00Z");

function candidate(overrides: Partial<CompCandidate> = {}): CompCandidate {
  return {
    saleId: "s1",
    vehicleId: "v1",
    source: "bat",
    sourceUrl: "https://x",
    soldAt: "2026-04-01",
    priceUsd: 80000,
    mileageAtSale: 50000,
    modelYear: 2007,
    trim: "Carrera S",
    body: "coupe",
    transmission: "manual",
    exteriorColor: "Guards Red",
    exteriorPts: false,
    interiorColor: "Black",
    options: ["sport_chrono", "sport_exhaust"],
    conditionNotes: null,
    similarity: 0,
    ...overrides,
  };
}

const baseFilter: CompFilter = {
  generation: "997.1",
  body: "coupe",
  transmission: "manual",
  trim: "Carrera S",
  modelYear: 2007,
  mileage: 50000,
  options: ["sport_chrono", "sport_exhaust"],
  exteriorColor: "Guards Red",
};

describe("scoreSimilarity", () => {
  it("returns ~1 for an identical match", () => {
    const score = scoreSimilarity(candidate(), baseFilter, NOW);
    expect(score).toBeGreaterThan(0.95);
  });

  it("penalizes a different trim", () => {
    const same = scoreSimilarity(candidate(), baseFilter, NOW);
    const diff = scoreSimilarity(candidate({ trim: "Carrera 4S" }), baseFilter, NOW);
    expect(diff).toBeLessThan(same);
  });

  it("rewards closer mileage", () => {
    const closer = scoreSimilarity(candidate({ mileageAtSale: 52000 }), baseFilter, NOW);
    const farther = scoreSimilarity(candidate({ mileageAtSale: 90000 }), baseFilter, NOW);
    expect(closer).toBeGreaterThan(farther);
  });

  it("rewards more recent sales", () => {
    const recent = scoreSimilarity(candidate({ soldAt: "2026-04-01" }), baseFilter, NOW);
    const old = scoreSimilarity(candidate({ soldAt: "2024-04-01" }), baseFilter, NOW);
    expect(recent).toBeGreaterThan(old);
  });

  it("rewards more option overlap", () => {
    const overlap = scoreSimilarity(
      candidate({ options: ["sport_chrono", "sport_exhaust"] }),
      baseFilter,
      NOW,
    );
    const noOverlap = scoreSimilarity(candidate({ options: ["pccb"] }), baseFilter, NOW);
    expect(overlap).toBeGreaterThan(noOverlap);
  });

  it("rewards a closer model year", () => {
    const closer = scoreSimilarity(candidate({ modelYear: 2008 }), baseFilter, NOW);
    const farther = scoreSimilarity(candidate({ modelYear: 2014 }), baseFilter, NOW);
    expect(closer).toBeGreaterThan(farther);
  });

  it("returns 0 when no factors apply", () => {
    // empty filter + candidate with no recency / mileage signal → no factors fire
    const score = scoreSimilarity(
      candidate({ soldAt: null, mileageAtSale: null }),
      { generation: "997.1" },
      NOW,
    );
    expect(score).toBe(0);
  });

  it("handles missing fields on the candidate", () => {
    const score = scoreSimilarity(
      candidate({ mileageAtSale: null, soldAt: null }),
      baseFilter,
      NOW,
    );
    expect(score).toBeGreaterThanOrEqual(0);
    expect(score).toBeLessThanOrEqual(1);
  });
});
