import { distributeLargestRemainder } from './itemizedSplit';

function orderParticipants(
  participantIds: string[],
  friendOrderIds: string[],
): string[] {
  const ordered = friendOrderIds.filter((id) => participantIds.includes(id));
  for (const id of participantIds) {
    if (!ordered.includes(id)) {
      ordered.push(id);
    }
  }
  return ordered;
}

/**
 * Parses a positive weight string (e.g., "1", "1.5", "2") or returns null.
 */
export function parseSplitWeight(raw: string): number | null {
  const cleaned = raw.trim();
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0 || num > 100) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * Parses a non-negative percentage string (e.g., "33.33", "50") or returns null.
 */
export function parseSplitPercentage(raw: string): number | null {
  const cleaned = raw.trim().replace(/%$/, '');
  if (!cleaned || !/^\d+(\.\d{1,2})?$/.test(cleaned)) {
    return null;
  }
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 100) {
    return null;
  }
  return Math.round(num * 100) / 100;
}

/**
 * Distributes exact minor units according to positive per-person weights.
 * Uses deterministic Hamilton largest-remainder allocation so the returned
 * shares always sum strictly to totalMinor.
 */
export function computeWeightedShares(
  totalMinor: number,
  participantIds: string[],
  weights: Record<string, number> | undefined,
  friendOrderIds: string[],
): Record<string, number> | null {
  const ordered = orderParticipants(participantIds, friendOrderIds);
  if (ordered.length === 0 || totalMinor < 0) return null;

  const normalizedWeights: Record<string, number> = {};
  let totalWeightBasis = 0;

  for (const id of ordered) {
    const rawWeight = weights?.[id];
    if (
      rawWeight === undefined ||
      !Number.isFinite(rawWeight) ||
      rawWeight <= 0
    ) {
      return null;
    }
    // Scale by 100 so weights like 1.5 or 0.75 remain exact integers
    const basis = Math.round(rawWeight * 100);
    if (basis <= 0) return null;
    normalizedWeights[id] = basis;
    totalWeightBasis += basis;
  }

  const orderedWeights = ordered.map((id) => normalizedWeights[id]);
  const allocated = distributeLargestRemainder(totalMinor, orderedWeights);
  const result: Record<string, number> = {};
  ordered.forEach((id, idx) => {
    result[id] = allocated[idx] ?? 0;
  });
  return result;
}

/**
 * Distributes exact minor units according to percentage shares summing to 100%.
 * Allows +/- 0.05 tolerance for 2-decimal percentages like 33.33 + 33.33 + 33.34,
 * and always sums returned minor units strictly to totalMinor.
 */
export function computePercentageShares(
  totalMinor: number,
  participantIds: string[],
  percentages: Record<string, number> | undefined,
  friendOrderIds: string[],
): Record<string, number> | null {
  const ordered = orderParticipants(participantIds, friendOrderIds);
  if (ordered.length === 0 || totalMinor < 0) return null;

  const basisWeights: Record<string, number> = {};
  let pctSum = 0;

  for (const id of ordered) {
    const rawPct = percentages?.[id];
    if (
      rawPct === undefined ||
      !Number.isFinite(rawPct) ||
      rawPct < 0 ||
      rawPct > 100
    ) {
      return null;
    }
    pctSum += rawPct;
    basisWeights[id] = Math.round(rawPct * 100);
  }

  if (Math.abs(pctSum - 100) > 0.05) {
    return null;
  }

  const totalBasis = Object.values(basisWeights).reduce((acc, v) => acc + v, 0);
  if (totalBasis <= 0) return null;

  const orderedBasis = ordered.map((id) => basisWeights[id]);
  const allocated = distributeLargestRemainder(totalMinor, orderedBasis);
  const result: Record<string, number> = {};
  ordered.forEach((id, idx) => {
    result[id] = allocated[idx] ?? 0;
  });
  return result;
}

/**
 * Generates even percentages summing strictly to 100.00 across participantIds.
 */
export function distributeEvenPercentages(
  participantIds: string[],
): Record<string, number> {
  const result: Record<string, number> = {};
  if (participantIds.length === 0) return result;

  const basisTotal = 10000; // 100.00% in hundredths of a percent
  const base = Math.floor(basisTotal / participantIds.length);
  const rem = basisTotal % participantIds.length;

  participantIds.forEach((id, index) => {
    const basis = base + (index < rem ? 1 : 0);
    result[id] = Number((basis / 100).toFixed(2));
  });

  return result;
}

export function formatWeightedSummary(
  participantIds: string[],
  weights: Record<string, number> | undefined,
  friendMap: Map<string, string>,
): string {
  if (!weights || participantIds.length === 0) return 'Weighted split';
  const parts = participantIds
    .map((id) => {
      const name = friendMap.get(id);
      const w = weights[id];
      if (!name || !w) return null;
      const formattedWeight = Number.isInteger(w) ? `${w}x` : `${w}x`;
      return `${name} ${formattedWeight}`;
    })
    .filter((item): item is string => Boolean(item));

  if (parts.length === 0) return 'Weighted split';
  if (parts.length <= 3) return `Weighted (${parts.join(', ')})`;
  return `Weighted (${parts.slice(0, 2).join(', ')} +${parts.length - 2})`;
}

export function formatPercentageSummary(
  participantIds: string[],
  percentages: Record<string, number> | undefined,
  friendMap: Map<string, string>,
): string {
  if (!percentages || participantIds.length === 0) return 'Percentage split';
  const parts = participantIds
    .map((id) => {
      const name = friendMap.get(id);
      const pct = percentages[id];
      if (!name || pct === undefined) return null;
      const pctLabel = Number.isInteger(pct) ? `${pct}%` : `${pct.toFixed(1)}%`;
      return `${name} ${pctLabel}`;
    })
    .filter((item): item is string => Boolean(item));

  if (parts.length === 0) return 'Percentage split';
  if (parts.length <= 3) return `Split (${parts.join(', ')})`;
  return `Split (${parts.slice(0, 2).join(', ')} +${parts.length - 2})`;
}
