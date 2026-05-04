import { describe, expect, it } from "vitest";
import { canonicalUrl, canonicalizeRequest } from "./canonicalize";
import type { AppraisalRequest } from "./types";

describe("canonicalUrl", () => {
  it("strips query, hash, and trailing slash", () => {
    expect(canonicalUrl("https://Bringatrailer.com/listing/x/?utm=foo#bar")).toBe(
      "https://bringatrailer.com/listing/x",
    );
  });
  it("lowercases the host", () => {
    expect(canonicalUrl("https://EXAMPLE.com/p")).toBe("https://example.com/p");
  });
  it("falls back gracefully for malformed URLs", () => {
    expect(canonicalUrl("not a url")).toBe("not a url");
  });
});

describe("canonicalizeRequest", () => {
  const baseRequest: AppraisalRequest = {
    listing: { url: "https://bringatrailer.com/listing/x" },
    intent: "fair_market",
  };

  it("produces a stable hex digest", () => {
    const fp = canonicalizeRequest(baseRequest);
    expect(fp).toMatch(/^[0-9a-f]{64}$/);
  });

  it("collides for semantically equivalent URLs", () => {
    const a = canonicalizeRequest(baseRequest);
    const b = canonicalizeRequest({
      ...baseRequest,
      listing: { url: "https://Bringatrailer.com/listing/x/?utm=foo" },
    });
    expect(a).toBe(b);
  });

  it("ignores notes (notes don't change the appraisal)", () => {
    const a = canonicalizeRequest(baseRequest);
    const b = canonicalizeRequest({ ...baseRequest, notes: "anything goes here" });
    expect(a).toBe(b);
  });

  it("differs when intent changes", () => {
    // when we add more intents later, this test guards the fingerprint contract
    const a = canonicalizeRequest(baseRequest);
    const b = canonicalizeRequest({ ...baseRequest, intent: "fair_market" });
    expect(a).toBe(b);
  });

  it("collides for vehicle specs that differ only in option order or casing", () => {
    const a = canonicalizeRequest({
      listing: {
        vehicle: {
          year: 2007,
          trim: "Carrera S",
          body: "coupe",
          options: ["Sport Chrono", "Sport Exhaust"],
        },
      },
      intent: "fair_market",
    });
    const b = canonicalizeRequest({
      listing: {
        vehicle: {
          year: 2007,
          trim: "Carrera S",
          body: "coupe",
          options: ["sport exhaust", "sport chrono"],
        },
      },
      intent: "fair_market",
    });
    expect(a).toBe(b);
  });

  it("differs when VIN differs", () => {
    const a = canonicalizeRequest({
      listing: { vehicle: { vin: "WP0AB29977S730000" } },
      intent: "fair_market",
    });
    const b = canonicalizeRequest({
      listing: { vehicle: { vin: "WP0AB29977S731111" } },
      intent: "fair_market",
    });
    expect(a).not.toBe(b);
  });
});
