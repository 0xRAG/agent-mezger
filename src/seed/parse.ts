import { parse as parseCsv } from "csv-parse/sync";

export type SeedRow = {
  sourceUrl: string;
  soldAt: string;
  priceUsd: number;
  year: number;
  trim: string;
  body: "coupe" | "cabriolet" | "targa";
  transmission: "manual" | "tiptronic";
  vin: string | null;
  mileageAtSale: number | null;
  exteriorColor: string | null;
  exteriorPts: boolean | null;
  interiorColor: string | null;
  options: string[];
  conditionNotes: string | null;
};

const BODIES = ["coupe", "cabriolet", "targa"] as const;
const TRANSMISSIONS = ["manual", "tiptronic"] as const;

export function canonicalizeOption(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .replace(/\s+/g, "_");
}

export function parseSeedCsv(csv: string): SeedRow[] {
  const records = parseCsv(csv, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  }) as Record<string, string>[];

  return records.map((row, idx) => parseRow(row, idx));
}

function parseRow(raw: Record<string, string>, idx: number): SeedRow {
  const rowNum = idx + 2; // accounts for header row in user-facing errors

  const required = (k: string): string => {
    const v = raw[k]?.trim() ?? "";
    if (!v) throw new Error(`row ${rowNum}: missing required column '${k}'`);
    return v;
  };
  const optional = (k: string): string | null => {
    const v = raw[k]?.trim() ?? "";
    return v || null;
  };

  const sourceUrl = required("source_url");
  const soldAt = required("sold_at");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(soldAt)) {
    throw new Error(`row ${rowNum}: sold_at must be YYYY-MM-DD, got '${soldAt}'`);
  }

  const priceUsd = Number(required("price_usd").replace(/[$,]/g, ""));
  if (!Number.isFinite(priceUsd) || priceUsd <= 0) {
    throw new Error(`row ${rowNum}: invalid price_usd`);
  }

  const year = Number.parseInt(required("year"), 10);
  if (!Number.isFinite(year) || year < 1960 || year > 2100) {
    throw new Error(`row ${rowNum}: invalid year`);
  }

  const trim = required("trim");

  const body = required("body").toLowerCase() as SeedRow["body"];
  if (!BODIES.includes(body)) {
    throw new Error(`row ${rowNum}: invalid body '${body}', expected one of ${BODIES.join("|")}`);
  }

  const transmission = required("transmission").toLowerCase() as SeedRow["transmission"];
  if (!TRANSMISSIONS.includes(transmission)) {
    throw new Error(
      `row ${rowNum}: invalid transmission '${transmission}', expected one of ${TRANSMISSIONS.join("|")}`,
    );
  }

  const vin = optional("vin");

  const mileageRaw = optional("mileage_at_sale");
  const mileageAtSale = mileageRaw ? Number.parseInt(mileageRaw.replace(/,/g, ""), 10) : null;
  if (mileageAtSale !== null && !Number.isFinite(mileageAtSale)) {
    throw new Error(`row ${rowNum}: invalid mileage_at_sale`);
  }

  const exteriorColor = optional("exterior_color");

  const exteriorPtsRaw = optional("exterior_pts");
  const exteriorPts = exteriorPtsRaw === null ? null : exteriorPtsRaw.toLowerCase() === "true";

  const interiorColor = optional("interior_color");

  const options = (optional("options_freetext") ?? "")
    .split(";")
    .map(canonicalizeOption)
    .filter((s) => s.length > 0);

  const conditionNotes = optional("condition_notes");

  return {
    sourceUrl,
    soldAt,
    priceUsd,
    year,
    trim,
    body,
    transmission,
    vin,
    mileageAtSale,
    exteriorColor,
    exteriorPts,
    interiorColor,
    options,
    conditionNotes,
  };
}
