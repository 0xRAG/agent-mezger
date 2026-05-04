export type CompFilter = {
  generation: string;
  body?: string;
  transmission?: string;
  trim?: string;
  modelYear?: number;
  mileage?: number;
  options?: string[];
  exteriorColor?: string;
};

export type CompCandidate = {
  saleId: string;
  vehicleId: string;
  source: string;
  sourceUrl: string;
  soldAt: string | null;
  priceUsd: number;
  mileageAtSale: number | null;
  modelYear: number;
  trim: string;
  body: string;
  transmission: string;
  exteriorColor: string | null;
  exteriorPts: boolean | null;
  interiorColor: string | null;
  options: string[];
  conditionNotes: string | null;
  similarity: number;
};
