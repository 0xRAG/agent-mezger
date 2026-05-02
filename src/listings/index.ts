import { fetchBatListing } from "./bat";
import { type ListingSpec, UnsupportedListingSourceError } from "./types";

export async function fetchListing(url: string): Promise<ListingSpec> {
  if (url.includes("bringatrailer.com")) {
    return fetchBatListing(url);
  }
  throw new UnsupportedListingSourceError(url);
}

export type { ListingSpec } from "./types";
export {
  ListingFetchError,
  ListingParseError,
  UnsupportedListingSourceError,
} from "./types";
