import { Command } from "commander";
import { appraise } from "../agent";
import type { AppraisalResponse } from "../agent/types";

type Format = "json" | "prose" | "both";

const program = new Command();

program
  .name("appraise")
  .description("Appraise a 911 listing")
  .version("0.0.0")
  .argument("[url]", "listing URL (e.g. a BaT auction page)")
  .option("--json", "output JSON only")
  .option("--prose", "output prose only")
  .option("--both", "output both JSON and prose (default)")
  .option("--notes <text>", "free-form notes to pass to the agent")
  .option("--force", "bypass the appraisal cache")
  .action(async (url: string | undefined, opts: Record<string, unknown>) => {
    if (!url) {
      program.help();
      return;
    }
    const format: Format = opts.json ? "json" : opts.prose ? "prose" : "both";
    try {
      const result = await appraise(
        {
          listing: { url },
          intent: "fair_market",
          notes: typeof opts.notes === "string" ? opts.notes : undefined,
        },
        { force: Boolean(opts.force) },
      );
      printAppraisal(result, format);
    } catch (err) {
      console.error(`error: ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
  });

program.parse();

function printAppraisal(r: AppraisalResponse, format: Format): void {
  if (format === "json") {
    console.log(JSON.stringify(r, null, 2));
    return;
  }
  if (format === "prose") {
    console.log(formatProse(r));
    return;
  }
  console.log(formatProse(r));
  console.log("\n--- structured ---\n");
  console.log(JSON.stringify(r, null, 2));
}

function formatProse(r: AppraisalResponse): string {
  const dollars = (n: number) => `$${n.toLocaleString("en-US")}`;
  const out: string[] = [];
  out.push(
    `Estimate: ${dollars(r.estimate.point)} (range ${dollars(r.estimate.low)}–${dollars(r.estimate.high)})`,
  );
  out.push(`Confidence: ${r.confidence}`);
  out.push("");
  out.push(r.prose);
  if (r.factors.positive.length > 0) {
    out.push("");
    out.push("Positive factors:");
    for (const f of r.factors.positive) out.push(`  + ${f}`);
  }
  if (r.factors.negative.length > 0) {
    out.push("");
    out.push("Negative factors:");
    for (const f of r.factors.negative) out.push(`  - ${f}`);
  }
  if (r.comps.length > 0) {
    out.push("");
    out.push(`Comps used (${r.comps.length}):`);
    for (const c of r.comps) {
      out.push(`  • ${c.source} ${c.soldDate} ${dollars(c.price)} — ${c.reason}`);
      out.push(`    ${c.url}`);
    }
  }
  out.push("");
  out.push(r.disclaimer);
  return out.join("\n");
}
