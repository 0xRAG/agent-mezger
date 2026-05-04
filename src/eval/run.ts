import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { appraise } from "../agent";
import { AGENT_SPEC_VERSION } from "../agent/prompt";
import { sql } from "../db/index";
import { scoreEntry } from "./score";
import { type EntryResult, HoldoutSchema, type RunReport } from "./types";

const HOLDOUT_PATH = path.resolve("eval/holdout.json");
const RUNS_DIR = path.resolve("eval/runs");

if (!existsSync(HOLDOUT_PATH)) {
  console.error(`holdout file not found: ${HOLDOUT_PATH}`);
  process.exit(1);
}

const holdout = HoldoutSchema.parse(JSON.parse(readFileSync(HOLDOUT_PATH, "utf8")));

if (holdout.entries.length === 0) {
  console.log("no holdout entries yet — populate eval/holdout.json (T9)");
  await sql.end();
  process.exit(0);
}

const startedAt = new Date().toISOString();
const entryResults: EntryResult[] = [];
let inZoneCount = 0;
let totalErrorPctSuccess = 0;

for (const entry of holdout.entries) {
  console.log(`appraising ${entry.url} (sold ${entry.soldPrice})...`);
  const start = Date.now();
  try {
    const result = await appraise(
      {
        listing: { url: entry.url },
        intent: "fair_market",
      },
      { force: true },
    );
    const score = scoreEntry({ soldPrice: entry.soldPrice, estimate: result.estimate });
    if (score.inZone) inZoneCount += 1;
    totalErrorPctSuccess += score.pointErrorPct;
    entryResults.push({
      url: entry.url,
      soldPrice: entry.soldPrice,
      estimate: result.estimate,
      inZone: score.inZone,
      pointError: score.pointError,
      pointErrorPct: score.pointErrorPct,
      confidence: result.confidence,
      durationMs: Date.now() - start,
    });
  } catch (err) {
    entryResults.push({
      url: entry.url,
      soldPrice: entry.soldPrice,
      estimate: { point: 0, low: 0, high: 0 },
      inZone: false,
      pointError: 0,
      pointErrorPct: 0,
      confidence: "low",
      durationMs: Date.now() - start,
      error: err instanceof Error ? err.message : String(err),
    });
  }
}

const finishedAt = new Date().toISOString();
const successfulRuns = entryResults.filter((r) => !r.error).length;
const inZonePercent = (inZoneCount / holdout.entries.length) * 100;
const meanPointErrorPct = successfulRuns > 0 ? (totalErrorPctSuccess / successfulRuns) * 100 : 0;

const report: RunReport = {
  startedAt,
  finishedAt,
  agentSpecVersion: AGENT_SPEC_VERSION,
  totalEntries: holdout.entries.length,
  successfulRuns,
  inZoneCount,
  inZonePercent,
  meanPointErrorPct,
  entries: entryResults,
};

mkdirSync(RUNS_DIR, { recursive: true });
const outPath = path.join(RUNS_DIR, `${startedAt.replace(/[:.]/g, "-")}.json`);
writeFileSync(outPath, JSON.stringify(report, null, 2));

console.log("");
console.log(`In-zone: ${inZoneCount}/${holdout.entries.length} (${inZonePercent.toFixed(1)}%)`);
console.log(`Mean point error: ${meanPointErrorPct.toFixed(1)}%`);
console.log(`Successful runs: ${successfulRuns}/${holdout.entries.length}`);
console.log(`Spec version: ${AGENT_SPEC_VERSION}`);
console.log(`Report: ${outPath}`);

await sql.end();
