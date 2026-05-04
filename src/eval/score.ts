export type EntryScore = {
  inZone: boolean;
  pointError: number;
  pointErrorPct: number;
};

export function scoreEntry(args: {
  soldPrice: number;
  estimate: { point: number; low: number; high: number };
}): EntryScore {
  const { soldPrice, estimate } = args;
  const inZone = soldPrice >= estimate.low && soldPrice <= estimate.high;
  const pointError = Math.abs(estimate.point - soldPrice);
  const pointErrorPct = soldPrice > 0 ? pointError / soldPrice : 0;
  return { inZone, pointError, pointErrorPct };
}
