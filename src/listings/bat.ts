import * as cheerio from "cheerio";
import { ListingFetchError, ListingParseError, type ListingSpec } from "./types";

const VIN_REGEX = /\b[A-HJ-NPR-Z0-9]{17}\b/;

// Order matters — longer/more-specific trims first so substring matches win.
const TRIM_KEYWORDS = [
  "GT3 RS",
  "GT3",
  "Turbo S",
  "Turbo",
  "Carrera 4S",
  "Carrera 4",
  "Carrera S",
  "Carrera",
  "Targa 4S",
  "Targa 4",
  "Targa",
];

const BODY_PATTERNS: Array<[ListingSpec["body"] & string, RegExp]> = [
  ["cabriolet", /cabriolet|convertible/i],
  ["targa", /targa/i],
  ["coupe", /coupe|coupé/i],
];

export async function fetchBatListing(url: string): Promise<ListingSpec> {
  let html: string;
  try {
    const res = await fetch(url, {
      headers: {
        "user-agent": "Mozilla/5.0 (compatible; market-tracker/0.0; +https://github.com/)",
        accept: "text/html",
      },
    });
    if (!res.ok) {
      throw new ListingFetchError(`HTTP ${res.status} fetching ${url}`);
    }
    html = await res.text();
  } catch (err) {
    if (err instanceof ListingFetchError) throw err;
    throw new ListingFetchError(`fetch failed for ${url}`, { cause: err });
  }
  return parseBatListing(html, url);
}

export function parseBatListing(html: string, sourceUrl: string): ListingSpec {
  const $ = cheerio.load(html);

  const title = $("h1.post-title, h1").first().text().trim();
  if (!title) {
    throw new ListingParseError("could not find listing title", sourceUrl);
  }

  const fromJsonLd = readJsonLd($);

  const year = fromJsonLd.year ?? extractYear(title);
  const trim = fromJsonLd.trim ?? extractTrim(title);
  const body = fromJsonLd.body ?? extractBody(title);

  const essentialsText = $(
    ".listing-essentials, .essentials li, .post-details li, .listing-details li",
  )
    .toArray()
    .map((el) => $(el).text().trim())
    .filter(Boolean)
    .join("\n");

  const mileage = fromJsonLd.mileage ?? extractMileage(essentialsText);
  const vin = fromJsonLd.vin ?? extractVin(`${essentialsText}\n${title}`);
  const transmission =
    fromJsonLd.transmission ?? extractTransmission(`${essentialsText}\n${title}`);
  const exteriorColor =
    fromJsonLd.exteriorColor ?? extractKv(essentialsText, /exterior(?:\s*color)?\s*[:\-]\s*(.+)/i);
  const interiorColor =
    fromJsonLd.interiorColor ?? extractKv(essentialsText, /interior(?:\s*color)?\s*[:\-]\s*(.+)/i);

  const options = $(".post-content li, .post-body li, article li")
    .toArray()
    .map((el) => $(el).text().trim())
    .filter((s) => s.length > 0 && s.length < 200);

  const photos = $(".gallery img, .post-content img, article img")
    .toArray()
    .map((el) => $(el).attr("src") ?? $(el).attr("data-src") ?? "")
    .filter(Boolean);

  return {
    source: "bat",
    sourceUrl,
    year,
    trim,
    body,
    transmission,
    mileage,
    exteriorColor,
    interiorColor,
    vin,
    options,
    photos,
    rawTitle: title,
  };
}

type JsonLdResult = {
  year?: number;
  trim?: string;
  body?: ListingSpec["body"];
  mileage?: number;
  vin?: string;
  transmission?: ListingSpec["transmission"];
  exteriorColor?: string;
  interiorColor?: string;
};

function readJsonLd($: cheerio.CheerioAPI): JsonLdResult {
  const scripts = $('script[type="application/ld+json"]').toArray();
  for (const s of scripts) {
    const text = $(s).contents().text();
    if (!text) continue;
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      continue;
    }
    const items = Array.isArray(parsed) ? parsed : [parsed];
    for (const item of items) {
      if (!item || typeof item !== "object") continue;
      const obj = item as Record<string, unknown>;
      const type = obj["@type"];
      if (type !== "Vehicle" && type !== "Product" && type !== "Car") continue;
      return {
        year: typeof obj.modelDate === "string" ? Number.parseInt(obj.modelDate, 10) : undefined,
        vin:
          typeof obj.vehicleIdentificationNumber === "string"
            ? obj.vehicleIdentificationNumber
            : undefined,
        mileage:
          obj.mileageFromOdometer && typeof obj.mileageFromOdometer === "object"
            ? Number((obj.mileageFromOdometer as Record<string, unknown>).value)
            : undefined,
        exteriorColor: typeof obj.color === "string" ? obj.color : undefined,
        transmission: parseJsonLdTransmission(obj.vehicleTransmission),
      };
    }
  }
  return {};
}

function parseJsonLdTransmission(v: unknown): ListingSpec["transmission"] {
  if (typeof v !== "string") return undefined;
  if (/manual/i.test(v)) return "manual";
  if (/tiptronic|automatic/i.test(v)) return "tiptronic";
  return undefined;
}

function extractYear(title: string): number | undefined {
  const match = title.match(/\b(19|20)\d{2}\b/);
  return match ? Number.parseInt(match[0], 10) : undefined;
}

function extractTrim(title: string): string | undefined {
  return TRIM_KEYWORDS.find((t) => title.includes(t));
}

function extractBody(text: string): ListingSpec["body"] {
  for (const [body, re] of BODY_PATTERNS) {
    if (re.test(text)) return body;
  }
  return undefined;
}

function extractMileage(text: string): number | undefined {
  const match = text.match(/([\d,]+)\s*(miles?|mi\b)/i);
  if (!match) return undefined;
  const n = Number.parseInt(match[1].replace(/,/g, ""), 10);
  return Number.isFinite(n) ? n : undefined;
}

function extractTransmission(text: string): ListingSpec["transmission"] {
  if (/tiptronic/i.test(text)) return "tiptronic";
  if (/manual|6-speed|7-speed/i.test(text)) return "manual";
  return undefined;
}

function extractVin(text: string): string | undefined {
  const match = text.match(VIN_REGEX);
  return match ? match[0] : undefined;
}

function extractKv(text: string, re: RegExp): string | undefined {
  const match = text.match(re);
  if (!match) return undefined;
  return match[1].split(/\s{2,}|\n/)[0].trim() || undefined;
}
