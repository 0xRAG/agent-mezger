import { describe, expect, it } from "vitest";
import { canonicalizeOption, parseSeedCsv } from "./parse";

const HEADER =
  "source_url,sold_at,price_usd,year,trim,body,transmission,vin,mileage_at_sale,exterior_color,exterior_pts,interior_color,options_freetext,condition_notes";

describe("canonicalizeOption", () => {
  it("snake-cases multi-word options", () => {
    expect(canonicalizeOption("Sport Chrono Package")).toBe("sport_chrono_package");
  });
  it("strips punctuation and parens", () => {
    expect(canonicalizeOption("PCCB (Ceramic Brakes)")).toBe("pccb_ceramic_brakes");
  });
  it("trims surrounding whitespace", () => {
    expect(canonicalizeOption("  Sport Exhaust  ")).toBe("sport_exhaust");
  });
  it("collapses internal whitespace", () => {
    expect(canonicalizeOption("X51    Power   Kit")).toBe("x51_power_kit");
  });
});

describe("parseSeedCsv", () => {
  it("parses a complete row", () => {
    const csv = `${HEADER}
https://bringatrailer.com/listing/x,2025-09-12,79500,2007,Carrera S,coupe,manual,WP0AB29977S730000,48000,Guards Red,false,Black,Sport Chrono Package; Sport Exhaust,clean records`;

    const rows = parseSeedCsv(csv);

    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      sourceUrl: "https://bringatrailer.com/listing/x",
      soldAt: "2025-09-12",
      priceUsd: 79500,
      year: 2007,
      trim: "Carrera S",
      body: "coupe",
      transmission: "manual",
      vin: "WP0AB29977S730000",
      mileageAtSale: 48000,
      exteriorColor: "Guards Red",
      exteriorPts: false,
      interiorColor: "Black",
      options: ["sport_chrono_package", "sport_exhaust"],
      conditionNotes: "clean records",
    });
  });

  it("treats empty optional fields as null / empty", () => {
    const csv = `${HEADER}
https://x,2025-01-01,50000,2008,Carrera,coupe,tiptronic,,,,,,,`;

    const rows = parseSeedCsv(csv);

    expect(rows[0].vin).toBeNull();
    expect(rows[0].mileageAtSale).toBeNull();
    expect(rows[0].exteriorColor).toBeNull();
    expect(rows[0].exteriorPts).toBeNull();
    expect(rows[0].interiorColor).toBeNull();
    expect(rows[0].options).toEqual([]);
    expect(rows[0].conditionNotes).toBeNull();
  });

  it("strips $ and commas from price_usd", () => {
    const csv = `${HEADER}
https://x,2025-01-01,"$79,500",2007,Carrera S,coupe,manual,,,,,,,`;
    const rows = parseSeedCsv(csv);
    expect(rows[0].priceUsd).toBe(79500);
  });

  it("strips commas from mileage", () => {
    const csv = `${HEADER}
https://x,2025-01-01,50000,2008,Carrera,coupe,tiptronic,,"48,000",,,,,`;
    const rows = parseSeedCsv(csv);
    expect(rows[0].mileageAtSale).toBe(48000);
  });

  it("rejects missing source_url", () => {
    const csv = `${HEADER}
,2025-01-01,50000,2008,Carrera,coupe,tiptronic,,,,,,,`;
    expect(() => parseSeedCsv(csv)).toThrow(/source_url/);
  });

  it("rejects invalid body", () => {
    const csv = `${HEADER}
https://x,2025-01-01,50000,2008,Carrera,sedan,manual,,,,,,,`;
    expect(() => parseSeedCsv(csv)).toThrow(/body/);
  });

  it("rejects invalid transmission", () => {
    const csv = `${HEADER}
https://x,2025-01-01,50000,2008,Carrera,coupe,pdk,,,,,,,`;
    expect(() => parseSeedCsv(csv)).toThrow(/transmission/);
  });

  it("rejects malformed sold_at", () => {
    const csv = `${HEADER}
https://x,9/12/25,50000,2008,Carrera,coupe,manual,,,,,,,`;
    expect(() => parseSeedCsv(csv)).toThrow(/sold_at/);
  });
});
