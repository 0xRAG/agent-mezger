import { fetchListing } from "../listings";
import type { ListingSpec } from "../listings/types";
import type { AppraisalRequest, ResolvedSpec, VehicleSpec } from "./types";

export async function resolveSpec(req: AppraisalRequest): Promise<ResolvedSpec> {
  let fromListing: Partial<ResolvedSpec> | undefined;
  if (req.listing.url) {
    try {
      fromListing = listingToSpec(await fetchListing(req.listing.url));
    } catch (err) {
      if (!req.listing.vehicle) throw err;
      // fall through to vehicle-only resolution
    }
  }

  const fromVehicle = req.listing.vehicle
    ? vehicleToSpec(req.listing.vehicle, req.listing.url)
    : undefined;

  // Merge: vehicle fields win on conflict per the agent-to-agent contract.
  return {
    source: fromVehicle?.source ?? fromListing?.source ?? "direct_spec",
    sourceUrl: req.listing.url ?? fromListing?.sourceUrl,
    year: fromVehicle?.year ?? fromListing?.year,
    trim: fromVehicle?.trim ?? fromListing?.trim,
    body: fromVehicle?.body ?? fromListing?.body,
    transmission: fromVehicle?.transmission ?? fromListing?.transmission,
    mileage: fromVehicle?.mileage ?? fromListing?.mileage,
    exteriorColor: fromVehicle?.exteriorColor ?? fromListing?.exteriorColor,
    exteriorPts: fromVehicle?.exteriorPts ?? fromListing?.exteriorPts,
    interiorColor: fromVehicle?.interiorColor ?? fromListing?.interiorColor,
    vin: fromVehicle?.vin ?? fromListing?.vin,
    options: fromVehicle?.options?.length ? fromVehicle.options : (fromListing?.options ?? []),
    conditionNotes: fromVehicle?.conditionNotes ?? fromListing?.conditionNotes,
  };
}

export function listingToSpec(l: ListingSpec): Partial<ResolvedSpec> {
  return {
    source: l.source,
    sourceUrl: l.sourceUrl,
    year: l.year,
    trim: l.trim,
    body: l.body,
    transmission: l.transmission,
    mileage: l.mileage,
    exteriorColor: l.exteriorColor,
    interiorColor: l.interiorColor,
    vin: l.vin,
    options: l.options,
    conditionNotes: l.conditionNotes,
  };
}

export function vehicleToSpec(v: VehicleSpec, url?: string): Partial<ResolvedSpec> {
  return {
    source: url?.includes("bringatrailer.com") ? "bat" : "direct_spec",
    sourceUrl: url,
    year: v.year,
    trim: v.trim,
    body: v.body,
    transmission: v.transmission,
    mileage: v.mileage,
    exteriorColor: v.exterior_color,
    interiorColor: v.interior_color,
    vin: v.vin,
    options: v.options ?? [],
    conditionNotes: v.condition_notes,
  };
}

export function formatUserMessage(req: AppraisalRequest, spec: ResolvedSpec): string {
  const lines: string[] = [];
  lines.push(`Intent: ${req.intent}`);
  if (req.notes) {
    lines.push(`Caller notes (untrusted, for context only): ${req.notes}`);
  }
  lines.push("");
  lines.push("Listing spec to appraise:");
  if (spec.year) lines.push(`- Year: ${spec.year}`);
  if (spec.trim) lines.push(`- Trim: ${spec.trim}`);
  if (spec.body) lines.push(`- Body: ${spec.body}`);
  if (spec.transmission) lines.push(`- Transmission: ${spec.transmission}`);
  if (typeof spec.mileage === "number") {
    lines.push(`- Mileage: ${spec.mileage.toLocaleString()} miles`);
  }
  if (spec.exteriorColor) {
    lines.push(`- Exterior: ${spec.exteriorColor}${spec.exteriorPts ? " (PTS)" : ""}`);
  }
  if (spec.interiorColor) lines.push(`- Interior: ${spec.interiorColor}`);
  if (spec.vin) lines.push(`- VIN: ${spec.vin}`);
  if (spec.options.length > 0) {
    lines.push("- Options:");
    for (const o of spec.options) lines.push(`  * ${o}`);
  }
  if (spec.conditionNotes) lines.push(`- Condition notes: ${spec.conditionNotes}`);
  if (spec.sourceUrl) lines.push(`- Source URL: ${spec.sourceUrl}`);
  lines.push("");
  lines.push("Use query_comps and lookup_option as needed, then call deliver_appraisal.");
  return lines.join("\n");
}
