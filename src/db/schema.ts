import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";

export const vehicles = pgTable(
  "vehicles",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vin: text("vin"),
    generation: text("generation").notNull(),
    modelYear: integer("model_year").notNull(),
    trim: text("trim").notNull(),
    body: text("body").notNull(),
    transmission: text("transmission").notNull(),
    exteriorColor: text("exterior_color"),
    exteriorPts: boolean("exterior_pts"),
    interiorColor: text("interior_color"),
    options: jsonb("options").notNull().default([]),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("vehicles_vin_unique").on(t.vin).where(sql`${t.vin} is not null`),
    index("vehicles_search_idx").on(t.generation, t.modelYear, t.trim, t.transmission),
  ],
);

export const sales = pgTable(
  "sales",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    vehicleId: uuid("vehicle_id")
      .notNull()
      .references(() => vehicles.id),
    source: text("source").notNull(),
    sourceListingId: text("source_listing_id"),
    sourceUrl: text("source_url").notNull().unique(),
    soldAt: date("sold_at"),
    priceUsd: numeric("price_usd"),
    currency: text("currency").notNull().default("USD"),
    reserveMet: boolean("reserve_met"),
    bidCount: integer("bid_count"),
    mileageAtSale: integer("mileage_at_sale"),
    conditionNotes: text("condition_notes"),
    raw: jsonb("raw"),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("sales_sold_at_idx").on(t.soldAt),
    index("sales_source_idx").on(t.source, t.sourceListingId),
  ],
);

export const optionCatalog = pgTable("option_catalog", {
  key: text("key").primaryKey(),
  name: text("name").notNull(),
  description: text("description"),
  category: text("category"),
  desirabilitySignal: numeric("desirability_signal"),
});

export const appraisals = pgTable(
  "appraisals",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    request: jsonb("request").notNull(),
    requestFingerprint: text("request_fingerprint").notNull(),
    intent: text("intent").notNull(),
    payerAddress: text("payer_address"),
    paymentId: uuid("payment_id"),
    result: jsonb("result").notNull(),
    compsUsed: uuid("comps_used").array(),
    llmModel: text("llm_model").notNull(),
    llmInputTokens: integer("llm_input_tokens").notNull(),
    llmOutputTokens: integer("llm_output_tokens").notNull(),
    durationMs: integer("duration_ms").notNull(),
    specVersion: text("spec_version").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("appraisals_fingerprint_idx").on(t.requestFingerprint, t.createdAt),
    index("appraisals_payer_fingerprint_idx").on(t.payerAddress, t.requestFingerprint, t.createdAt),
  ],
);
