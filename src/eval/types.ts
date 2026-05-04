import { z } from "zod";

export const HoldoutEntrySchema = z.object({
  url: z.string().url(),
  soldPrice: z.number().positive(),
  soldAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  expected: z
    .object({
      year: z.number().int().optional(),
      trim: z.string().optional(),
      transmission: z.enum(["manual", "tiptronic"]).optional(),
    })
    .optional(),
});

export type HoldoutEntry = z.infer<typeof HoldoutEntrySchema>;

export const HoldoutSchema = z.object({
  entries: z.array(HoldoutEntrySchema),
});

export type EntryResult = {
  url: string;
  soldPrice: number;
  estimate: { point: number; low: number; high: number };
  inZone: boolean;
  pointError: number;
  pointErrorPct: number; // fraction, e.g. 0.05 for 5%
  confidence: "low" | "medium" | "high";
  durationMs: number;
  error?: string;
};

export type RunReport = {
  startedAt: string;
  finishedAt: string;
  agentSpecVersion: string;
  totalEntries: number;
  successfulRuns: number;
  inZoneCount: number;
  inZonePercent: number;
  meanPointErrorPct: number;
  entries: EntryResult[];
};
