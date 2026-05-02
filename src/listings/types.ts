export type ListingSpec = {
  source: "bat" | "pcarmarket" | "cnb" | "cars_com";
  sourceUrl: string;
  year?: number;
  trim?: string;
  body?: "coupe" | "cabriolet" | "targa";
  transmission?: "manual" | "tiptronic";
  mileage?: number;
  exteriorColor?: string;
  interiorColor?: string;
  vin?: string;
  options: string[];
  conditionNotes?: string;
  photos: string[];
  rawTitle?: string;
};

export class ListingFetchError extends Error {
  override name = "ListingFetchError";
}

export class ListingParseError extends Error {
  override name = "ListingParseError";
  constructor(
    message: string,
    readonly url: string,
  ) {
    super(message);
  }
}

export class UnsupportedListingSourceError extends Error {
  override name = "UnsupportedListingSourceError";
  constructor(readonly url: string) {
    super(`unsupported listing source: ${url}`);
  }
}
