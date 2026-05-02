import { readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { db, sql } from "../db/index";
import { optionCatalog, sales, vehicles } from "../db/schema";
import { type SeedRow, parseSeedCsv } from "./parse";

const PORSCHE_911_GENERATION = "997.1";

function detectSource(url: string): string {
  if (url.includes("bringatrailer.com")) return "bat";
  if (url.includes("pcarmarket.com")) return "pcarmarket";
  if (url.includes("carsandbids.com")) return "cnb";
  if (url.includes("cars.com")) return "cars_com";
  return "manual";
}

function prettifyKey(key: string): string {
  return key
    .split("_")
    .map((s) => (s ? s[0].toUpperCase() + s.slice(1) : s))
    .join(" ");
}

async function findOrCreateVehicle(row: SeedRow): Promise<string> {
  // Idempotent re-runs: if a sale at this URL exists, reuse its vehicle.
  const existingSale = await db
    .select({ vehicleId: sales.vehicleId })
    .from(sales)
    .where(eq(sales.sourceUrl, row.sourceUrl))
    .limit(1);
  if (existingSale[0]) return existingSale[0].vehicleId;

  if (row.vin) {
    const existingVehicle = await db
      .select({ id: vehicles.id })
      .from(vehicles)
      .where(eq(vehicles.vin, row.vin))
      .limit(1);
    if (existingVehicle[0]) return existingVehicle[0].id;
  }

  const [created] = await db
    .insert(vehicles)
    .values({
      vin: row.vin,
      generation: PORSCHE_911_GENERATION,
      modelYear: row.year,
      trim: row.trim,
      body: row.body,
      transmission: row.transmission,
      exteriorColor: row.exteriorColor,
      exteriorPts: row.exteriorPts,
      interiorColor: row.interiorColor,
      options: row.options,
    })
    .returning({ id: vehicles.id });
  return created.id;
}

async function upsertSale(row: SeedRow, vehicleId: string): Promise<void> {
  await db
    .insert(sales)
    .values({
      vehicleId,
      source: detectSource(row.sourceUrl),
      sourceUrl: row.sourceUrl,
      soldAt: row.soldAt,
      priceUsd: row.priceUsd.toString(),
      mileageAtSale: row.mileageAtSale,
      conditionNotes: row.conditionNotes,
    })
    .onConflictDoUpdate({
      target: sales.sourceUrl,
      set: {
        vehicleId,
        soldAt: row.soldAt,
        priceUsd: row.priceUsd.toString(),
        mileageAtSale: row.mileageAtSale,
        conditionNotes: row.conditionNotes,
        updatedAt: new Date(),
      },
    });
}

async function ensureOptionsInCatalog(options: string[]): Promise<void> {
  if (options.length === 0) return;
  await db
    .insert(optionCatalog)
    .values(options.map((key) => ({ key, name: prettifyKey(key) })))
    .onConflictDoNothing();
}

const filePath = process.argv[2];
if (!filePath) {
  console.error("usage: pnpm seed:import <path/to/file.csv>");
  process.exit(1);
}

const csv = readFileSync(filePath, "utf8");
const rows = parseSeedCsv(csv);
console.log(`parsed ${rows.length} rows from ${filePath}`);

let imported = 0;
for (const row of rows) {
  const vehicleId = await findOrCreateVehicle(row);
  await upsertSale(row, vehicleId);
  await ensureOptionsInCatalog(row.options);
  imported += 1;
}
console.log(`imported ${imported} rows`);

await sql.end();
