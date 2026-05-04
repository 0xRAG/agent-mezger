import { and, eq } from "drizzle-orm";
import { db } from "../db/index";
import { sales, vehicles } from "../db/schema";
import { scoreSimilarity } from "./score";
import type { CompCandidate, CompFilter } from "./types";

const DEFAULT_LIMIT = 12;
const MIN_RESULTS_BEFORE_WIDEN = 5;
const FETCH_CAP = 200; // safety cap on rows pulled into memory for scoring

const WIDENING_STAGES: Array<{ name: string; relax: (f: CompFilter) => CompFilter }> = [
  { name: "strict", relax: (f) => f },
  { name: "any-body", relax: (f) => ({ ...f, body: undefined }) },
  {
    name: "any-body-and-transmission",
    relax: (f) => ({ ...f, body: undefined, transmission: undefined }),
  },
];

export async function queryComps(
  filter: CompFilter,
  opts: { limit?: number } = {},
): Promise<CompCandidate[]> {
  const limit = opts.limit ?? DEFAULT_LIMIT;

  let candidates: CompCandidate[] = [];
  for (const stage of WIDENING_STAGES) {
    candidates = await fetchCandidates(stage.relax(filter));
    if (candidates.length >= MIN_RESULTS_BEFORE_WIDEN) break;
  }

  const now = new Date();
  const scored = candidates.map((c) => ({ ...c, similarity: scoreSimilarity(c, filter, now) }));
  scored.sort((a, b) => b.similarity - a.similarity);
  return scored.slice(0, limit);
}

async function fetchCandidates(filter: CompFilter): Promise<CompCandidate[]> {
  const conditions = [eq(vehicles.generation, filter.generation)];
  if (filter.body) conditions.push(eq(vehicles.body, filter.body));
  if (filter.transmission) conditions.push(eq(vehicles.transmission, filter.transmission));

  const rows = await db
    .select({
      saleId: sales.id,
      vehicleId: vehicles.id,
      source: sales.source,
      sourceUrl: sales.sourceUrl,
      soldAt: sales.soldAt,
      priceUsd: sales.priceUsd,
      mileageAtSale: sales.mileageAtSale,
      modelYear: vehicles.modelYear,
      trim: vehicles.trim,
      body: vehicles.body,
      transmission: vehicles.transmission,
      exteriorColor: vehicles.exteriorColor,
      exteriorPts: vehicles.exteriorPts,
      interiorColor: vehicles.interiorColor,
      options: vehicles.options,
      conditionNotes: sales.conditionNotes,
    })
    .from(sales)
    .innerJoin(vehicles, eq(sales.vehicleId, vehicles.id))
    .where(and(...conditions))
    .limit(FETCH_CAP);

  return rows.map((r) => ({
    saleId: r.saleId,
    vehicleId: r.vehicleId,
    source: r.source,
    sourceUrl: r.sourceUrl,
    soldAt: r.soldAt,
    priceUsd: Number(r.priceUsd ?? 0),
    mileageAtSale: r.mileageAtSale,
    modelYear: r.modelYear,
    trim: r.trim,
    body: r.body,
    transmission: r.transmission,
    exteriorColor: r.exteriorColor,
    exteriorPts: r.exteriorPts,
    interiorColor: r.interiorColor,
    options: Array.isArray(r.options) ? (r.options as string[]) : [],
    conditionNotes: r.conditionNotes,
    similarity: 0,
  }));
}
