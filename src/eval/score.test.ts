import { describe, expect, it } from "vitest";
import { scoreEntry } from "./score";

describe("scoreEntry", () => {
  it("marks in-zone when sold price is inside the band", () => {
    const r = scoreEntry({
      soldPrice: 78000,
      estimate: { point: 80000, low: 72000, high: 85000 },
    });
    expect(r.inZone).toBe(true);
  });

  it("marks out-of-zone when sold price is below low", () => {
    const r = scoreEntry({
      soldPrice: 60000,
      estimate: { point: 80000, low: 72000, high: 85000 },
    });
    expect(r.inZone).toBe(false);
  });

  it("marks out-of-zone when sold price is above high", () => {
    const r = scoreEntry({
      soldPrice: 95000,
      estimate: { point: 80000, low: 72000, high: 85000 },
    });
    expect(r.inZone).toBe(false);
  });

  it("treats sold price equal to bounds as in-zone", () => {
    expect(
      scoreEntry({ soldPrice: 72000, estimate: { point: 80000, low: 72000, high: 85000 } }).inZone,
    ).toBe(true);
    expect(
      scoreEntry({ soldPrice: 85000, estimate: { point: 80000, low: 72000, high: 85000 } }).inZone,
    ).toBe(true);
  });

  it("computes point error and percentage", () => {
    const r = scoreEntry({
      soldPrice: 80000,
      estimate: { point: 78000, low: 72000, high: 85000 },
    });
    expect(r.pointError).toBe(2000);
    expect(r.pointErrorPct).toBeCloseTo(0.025, 4);
  });
});
