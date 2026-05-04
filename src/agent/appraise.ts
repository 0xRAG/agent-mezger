import Anthropic from "@anthropic-ai/sdk";
import { desc, eq } from "drizzle-orm";
import { queryComps } from "../comps";
import type { CompFilter } from "../comps/types";
import { db } from "../db/index";
import { appraisals, optionCatalog } from "../db/schema";
import { canonicalizeRequest } from "./canonicalize";
import { AGENT_MODEL, AGENT_SPEC_VERSION, SYSTEM_PROMPT } from "./prompt";
import { formatUserMessage, resolveSpec } from "./resolve";
import { TOOLS } from "./tools";
import {
  type AppraisalRequest,
  AppraisalRequestSchema,
  type AppraisalResponse,
  AppraisalResponseSchema,
} from "./types";

const MAX_ITERATIONS = 10;
const MAX_TOKENS = 4096;

export async function appraise(
  request: AppraisalRequest,
  opts: { force?: boolean } = {},
): Promise<AppraisalResponse> {
  const validated = AppraisalRequestSchema.parse(request);
  const fingerprint = canonicalizeRequest(validated);

  if (!opts.force) {
    const cached = await getCached(fingerprint);
    if (cached) return cached;
  }

  const apiKey = process.env.ANTHROPIC_API_KEY;
  if (!apiKey) throw new Error("ANTHROPIC_API_KEY is not set");
  const anthropic = new Anthropic({ apiKey });

  const spec = await resolveSpec(validated);
  const userMessage = formatUserMessage(validated, spec);

  const startTime = Date.now();
  let inputTokens = 0;
  let outputTokens = 0;
  const compsSeen = new Set<string>();

  const messages: Anthropic.MessageParam[] = [{ role: "user", content: userMessage }];

  for (let iter = 0; iter < MAX_ITERATIONS; iter++) {
    const response = await anthropic.messages.create({
      model: AGENT_MODEL,
      max_tokens: MAX_TOKENS,
      system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
      tools: TOOLS as unknown as Anthropic.Tool[],
      messages,
      temperature: 0,
    });

    inputTokens += response.usage.input_tokens;
    outputTokens += response.usage.output_tokens;

    if (response.stop_reason !== "tool_use") {
      throw new Error(`unexpected stop_reason from agent: ${response.stop_reason}`);
    }

    const toolUses = response.content.filter(
      (b): b is Anthropic.ToolUseBlock => b.type === "tool_use",
    );

    const deliver = toolUses.find((t) => t.name === "deliver_appraisal");
    if (deliver) {
      const result = AppraisalResponseSchema.parse(deliver.input);
      for (const c of result.comps) compsSeen.add(c.saleId);
      await persistAppraisal({
        fingerprint,
        request: validated,
        response: result,
        compsUsed: [...compsSeen],
        inputTokens,
        outputTokens,
        durationMs: Date.now() - startTime,
      });
      return result;
    }

    messages.push({ role: "assistant", content: response.content });
    const toolResults: Anthropic.ToolResultBlockParam[] = await Promise.all(
      toolUses.map(async (t) => {
        try {
          const out = await executeTool(t);
          if (t.name === "query_comps" && Array.isArray(out)) {
            for (const c of out) {
              if (c && typeof c === "object" && "saleId" in c) {
                compsSeen.add(String(c.saleId));
              }
            }
          }
          return {
            type: "tool_result" as const,
            tool_use_id: t.id,
            content: JSON.stringify(out),
          };
        } catch (err) {
          return {
            type: "tool_result" as const,
            tool_use_id: t.id,
            content: `error: ${err instanceof Error ? err.message : String(err)}`,
            is_error: true,
          };
        }
      }),
    );
    messages.push({ role: "user", content: toolResults });
  }

  throw new Error(`agent exceeded ${MAX_ITERATIONS} iterations without delivering an appraisal`);
}

async function executeTool(tool: Anthropic.ToolUseBlock): Promise<unknown> {
  const input = tool.input as Record<string, unknown>;
  switch (tool.name) {
    case "query_comps": {
      const filter: CompFilter = {
        generation: String(input.generation ?? "997.1"),
        body: input.body as CompFilter["body"],
        transmission: input.transmission as CompFilter["transmission"],
        trim: input.trim as string | undefined,
        modelYear: input.modelYear as number | undefined,
        mileage: input.mileage as number | undefined,
        options: input.options as string[] | undefined,
        exteriorColor: input.exteriorColor as string | undefined,
      };
      return queryComps(filter, { limit: (input.limit as number | undefined) ?? 12 });
    }
    case "lookup_option": {
      const key = String(input.key);
      const rows = await db.select().from(optionCatalog).where(eq(optionCatalog.key, key)).limit(1);
      return rows[0] ?? null;
    }
    default:
      throw new Error(`unknown tool: ${tool.name}`);
  }
}

async function getCached(fingerprint: string): Promise<AppraisalResponse | null> {
  const rows = await db
    .select({ result: appraisals.result })
    .from(appraisals)
    .where(eq(appraisals.requestFingerprint, fingerprint))
    .orderBy(desc(appraisals.createdAt))
    .limit(1);
  if (!rows[0]) return null;
  // If schema has drifted under the cache, treat as miss.
  const parsed = AppraisalResponseSchema.safeParse(rows[0].result);
  return parsed.success ? parsed.data : null;
}

async function persistAppraisal(args: {
  fingerprint: string;
  request: AppraisalRequest;
  response: AppraisalResponse;
  compsUsed: string[];
  inputTokens: number;
  outputTokens: number;
  durationMs: number;
}): Promise<void> {
  await db.insert(appraisals).values({
    request: args.request,
    requestFingerprint: args.fingerprint,
    intent: args.request.intent,
    payerAddress: null,
    paymentId: null,
    result: args.response,
    compsUsed: args.compsUsed,
    llmModel: AGENT_MODEL,
    llmInputTokens: args.inputTokens,
    llmOutputTokens: args.outputTokens,
    durationMs: args.durationMs,
    specVersion: AGENT_SPEC_VERSION,
  });
}
