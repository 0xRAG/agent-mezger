import type { CompCandidate, CompFilter } from "./types";

// Tuning constants — empirical, expect to revisit during T11 iteration.
const MILEAGE_TOLERANCE = 30_000; // miles before mileage similarity hits 0
const RECENCY_HORIZON_MONTHS = 24; // sales older than this contribute 0 to recency
const YEAR_TOLERANCE = 4; // model years before year-similarity hits 0

const WEIGHTS = {
  trim: 1.5,
  mileage: 1.5,
  recency: 1.0,
  year: 0.75,
  options: 0.5,
  color: 0.5,
} as const;

export function scoreSimilarity(c: CompCandidate, f: CompFilter, now: Date = new Date()): number {
  let score = 0;
  let totalWeight = 0;

  if (f.trim && c.trim) {
    score += (f.trim === c.trim ? 1 : 0) * WEIGHTS.trim;
    totalWeight += WEIGHTS.trim;
  }

  if (typeof f.mileage === "number" && typeof c.mileageAtSale === "number") {
    const diff = Math.abs(c.mileageAtSale - f.mileage);
    const sim = Math.max(0, 1 - diff / MILEAGE_TOLERANCE);
    score += sim * WEIGHTS.mileage;
    totalWeight += WEIGHTS.mileage;
  }

  if (c.soldAt) {
    const ageMonths = monthsBetween(new Date(c.soldAt), now);
    const sim = Math.max(0, 1 - ageMonths / RECENCY_HORIZON_MONTHS);
    score += sim * WEIGHTS.recency;
    totalWeight += WEIGHTS.recency;
  }

  if (typeof f.modelYear === "number") {
    const yearDiff = Math.abs(c.modelYear - f.modelYear);
    const sim = Math.max(0, 1 - yearDiff / YEAR_TOLERANCE);
    score += sim * WEIGHTS.year;
    totalWeight += WEIGHTS.year;
  }

  if (f.options && f.options.length > 0) {
    const overlap = f.options.filter((o) => c.options.includes(o)).length;
    const denom = new Set([...f.options, ...c.options]).size;
    const sim = denom > 0 ? overlap / denom : 0;
    score += sim * WEIGHTS.options;
    totalWeight += WEIGHTS.options;
  }

  if (f.exteriorColor && c.exteriorColor) {
    const sim = f.exteriorColor.toLowerCase() === c.exteriorColor.toLowerCase() ? 1 : 0;
    score += sim * WEIGHTS.color;
    totalWeight += WEIGHTS.color;
  }

  return totalWeight > 0 ? score / totalWeight : 0;
}

function monthsBetween(earlier: Date, later: Date): number {
  const ms = later.getTime() - earlier.getTime();
  return ms / (1000 * 60 * 60 * 24 * 30);
}
