import { z } from "zod";

export const VehicleSpecSchema = z.object({
  vin: z.string().optional(),
  year: z.number().int().min(1960).max(2100).optional(),
  trim: z.string().optional(),
  body: z.enum(["coupe", "cabriolet", "targa"]).optional(),
  transmission: z.enum(["manual", "tiptronic"]).optional(),
  mileage: z.number().int().nonnegative().optional(),
  exterior_color: z.string().optional(),
  interior_color: z.string().optional(),
  options: z.array(z.string()).optional(),
  condition_notes: z.string().optional(),
});

export const ListingInputSchema = z
  .object({
    url: z.string().url().optional(),
    vehicle: VehicleSpecSchema.optional(),
  })
  .refine((v) => v.url || v.vehicle, {
    message: "at least one of listing.url or listing.vehicle is required",
  });

export const AppraisalRequestSchema = z.object({
  listing: ListingInputSchema,
  intent: z.enum(["fair_market"]).default("fair_market"),
  notes: z.string().optional(),
});

export type AppraisalRequest = z.infer<typeof AppraisalRequestSchema>;
export type VehicleSpec = z.infer<typeof VehicleSpecSchema>;

export const EstimateSchema = z.object({
  point: z.number().nonnegative(),
  low: z.number().nonnegative(),
  high: z.number().nonnegative(),
  currency: z.literal("USD"),
});

export const FactorsSchema = z.object({
  positive: z.array(z.string()),
  negative: z.array(z.string()),
});

export const CompCitationSchema = z.object({
  saleId: z.string().uuid(),
  source: z.string(),
  soldDate: z.string(),
  price: z.number(),
  url: z.string(),
  similarity: z.number(),
  reason: z.string(),
});

export const AppraisalResponseSchema = z.object({
  estimate: EstimateSchema,
  confidence: z.enum(["low", "medium", "high"]),
  factors: FactorsSchema,
  comps: z.array(CompCitationSchema),
  prose: z.string(),
  disclaimer: z.string(),
});

export type AppraisalResponse = z.infer<typeof AppraisalResponseSchema>;

// Fully-resolved listing spec the agent reasons against.
// Combines a fetched listing with any caller-provided vehicle hints.
export type ResolvedSpec = {
  source: "bat" | "pcarmarket" | "cnb" | "cars_com" | "direct_spec";
  sourceUrl?: string;
  year?: number;
  trim?: string;
  body?: "coupe" | "cabriolet" | "targa";
  transmission?: "manual" | "tiptronic";
  mileage?: number;
  exteriorColor?: string;
  exteriorPts?: boolean;
  interiorColor?: string;
  vin?: string;
  options: string[];
  conditionNotes?: string;
};
