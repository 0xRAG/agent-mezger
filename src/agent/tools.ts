// Tool definitions handed to the Anthropic API. Schemas are JSON Schema
// (not Zod) since that's what Anthropic's tool-use API expects. The
// deliver_appraisal schema mirrors AppraisalResponseSchema in types.ts —
// keep them aligned by hand for now.

const APPRAISAL_RESPONSE_JSON_SCHEMA = {
  type: "object" as const,
  properties: {
    estimate: {
      type: "object",
      properties: {
        point: { type: "number" },
        low: { type: "number" },
        high: { type: "number" },
        currency: { type: "string", enum: ["USD"] },
      },
      required: ["point", "low", "high", "currency"],
    },
    confidence: { type: "string", enum: ["low", "medium", "high"] },
    factors: {
      type: "object",
      properties: {
        positive: { type: "array", items: { type: "string" } },
        negative: { type: "array", items: { type: "string" } },
      },
      required: ["positive", "negative"],
    },
    comps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          saleId: { type: "string", description: "Verbatim from query_comps results" },
          source: { type: "string" },
          soldDate: { type: "string" },
          price: { type: "number" },
          url: { type: "string" },
          similarity: { type: "number" },
          reason: { type: "string", description: "Why this comp is relevant to the subject" },
        },
        required: ["saleId", "source", "soldDate", "price", "url", "similarity", "reason"],
      },
    },
    prose: { type: "string", description: "2-3 paragraph narrative for the buyer" },
    disclaimer: { type: "string" },
  },
  required: ["estimate", "confidence", "factors", "comps", "prose", "disclaimer"],
};

export const TOOLS = [
  {
    name: "query_comps",
    description:
      "Search the comparable-sales database for similar 911 sold listings. Returns ranked CompCandidate objects (saleId, price, mileage, options, similarity, etc). Generation is hard-filtered; body and transmission are hard-filtered when provided. Trim, modelYear, mileage, options, and exteriorColor are scored as soft signals.",
    input_schema: {
      type: "object" as const,
      properties: {
        generation: { type: "string", description: "Always '997.1' in v1." },
        body: { type: "string", enum: ["coupe", "cabriolet", "targa"] },
        transmission: { type: "string", enum: ["manual", "tiptronic"] },
        trim: { type: "string" },
        modelYear: { type: "integer" },
        mileage: { type: "integer" },
        options: { type: "array", items: { type: "string" } },
        exteriorColor: { type: "string" },
        limit: { type: "integer", description: "Max comps to return; default 12" },
      },
      required: ["generation"],
    },
  },
  {
    name: "lookup_option",
    description:
      "Look up a Porsche option key in the catalog. Returns the canonical name + category, or null if unknown.",
    input_schema: {
      type: "object" as const,
      properties: {
        key: {
          type: "string",
          description: "Canonical option key, e.g. 'sport_chrono', 'pccb', 'x51_power_kit'",
        },
      },
      required: ["key"],
    },
  },
  {
    name: "deliver_appraisal",
    description:
      "Deliver the final structured appraisal. Call exactly once when ready. Do NOT call before retrieving comps.",
    input_schema: APPRAISAL_RESPONSE_JSON_SCHEMA,
  },
] as const;
