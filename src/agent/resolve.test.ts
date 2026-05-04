import { describe, expect, it } from "vitest";
import { formatUserMessage, listingToSpec, vehicleToSpec } from "./resolve";
import type { AppraisalRequest, ResolvedSpec } from "./types";

describe("vehicleToSpec", () => {
  it("maps caller-supplied vehicle fields", () => {
    const out = vehicleToSpec(
      {
        year: 2007,
        trim: "Carrera S",
        body: "coupe",
        transmission: "manual",
        mileage: 48000,
        exterior_color: "Guards Red",
        interior_color: "Black",
        options: ["sport_chrono", "sport_exhaust"],
      },
      "https://bringatrailer.com/listing/x",
    );
    expect(out.source).toBe("bat");
    expect(out.year).toBe(2007);
    expect(out.exteriorColor).toBe("Guards Red");
    expect(out.options).toEqual(["sport_chrono", "sport_exhaust"]);
  });

  it("uses 'direct_spec' source when no URL is provided", () => {
    const out = vehicleToSpec({ year: 2007 });
    expect(out.source).toBe("direct_spec");
  });
});

describe("listingToSpec", () => {
  it("preserves source from the parsed listing", () => {
    const out = listingToSpec({
      source: "bat",
      sourceUrl: "https://x",
      options: [],
      photos: [],
      year: 2007,
      trim: "Carrera S",
    });
    expect(out.source).toBe("bat");
    expect(out.year).toBe(2007);
  });
});

describe("formatUserMessage", () => {
  const baseSpec: ResolvedSpec = {
    source: "bat",
    sourceUrl: "https://bringatrailer.com/listing/x",
    year: 2007,
    trim: "Carrera S",
    body: "coupe",
    transmission: "manual",
    mileage: 48000,
    exteriorColor: "Guards Red",
    interiorColor: "Black",
    vin: "WP0AB29977S730000",
    options: ["sport_chrono", "sport_exhaust"],
  };
  const baseReq: AppraisalRequest = {
    listing: { url: "https://bringatrailer.com/listing/x" },
    intent: "fair_market",
  };

  it("includes all populated spec fields", () => {
    const msg = formatUserMessage(baseReq, baseSpec);
    expect(msg).toContain("2007");
    expect(msg).toContain("Carrera S");
    expect(msg).toContain("48,000 miles");
    expect(msg).toContain("Guards Red");
    expect(msg).toContain("sport_chrono");
    expect(msg).toContain("WP0AB29977S730000");
  });

  it("includes notes labeled as untrusted", () => {
    const msg = formatUserMessage({ ...baseReq, notes: "owner says he's firm on price" }, baseSpec);
    expect(msg).toContain("untrusted");
    expect(msg).toContain("owner says he's firm on price");
  });

  it("flags PTS exterior when set", () => {
    const msg = formatUserMessage(baseReq, { ...baseSpec, exteriorPts: true });
    expect(msg).toMatch(/Guards Red.*PTS/);
  });
});
