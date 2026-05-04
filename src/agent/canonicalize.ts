import { createHash } from "node:crypto";
import { AGENT_SPEC_VERSION } from "./prompt";
import type { AppraisalRequest, VehicleSpec } from "./types";

export function canonicalizeRequest(req: AppraisalRequest): string {
  const canonical = {
    listing: {
      url: req.listing.url ? canonicalUrl(req.listing.url) : null,
      vehicle: req.listing.vehicle ? canonicalVehicle(req.listing.vehicle) : null,
    },
    intent: req.intent,
    spec_version: AGENT_SPEC_VERSION,
    // notes intentionally excluded — they shouldn't change cached results
  };
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export function canonicalUrl(raw: string): string {
  try {
    const u = new URL(raw);
    const path = u.pathname.replace(/\/+$/, "");
    return `${u.protocol}//${u.host.toLowerCase()}${path}`;
  } catch {
    return raw.toLowerCase().trim();
  }
}

function canonicalVehicle(v: VehicleSpec): unknown {
  const out: Record<string, unknown> = {};
  if (v.vin) out.vin = v.vin.toUpperCase();
  if (typeof v.year === "number") out.year = v.year;
  if (v.trim) out.trim = v.trim.trim();
  if (v.body) out.body = v.body;
  if (v.transmission) out.transmission = v.transmission;
  if (typeof v.mileage === "number") out.mileage = v.mileage;
  if (v.exterior_color) out.exterior_color = v.exterior_color.toLowerCase().trim();
  if (v.interior_color) out.interior_color = v.interior_color.toLowerCase().trim();
  if (v.options && v.options.length > 0) {
    out.options = [...v.options].map((o) => o.toLowerCase().trim()).sort();
  }
  if (v.condition_notes) out.condition_notes = v.condition_notes.trim();
  return out;
}
