/**
 * Lengths offered by a duration dropdown.
 *
 * Tier channels expose only their published durations; per-second/range
 * channels expose every whole second inside their validated window. Keeping
 * this pure makes the home composer and the legacy editor agree on the exact
 * options a customer can pick.
 */
export function durationChoiceSeconds(input: { min: number; max: number; tiers?: readonly number[] }): number[] {
  const tiers = [...new Set((input.tiers ?? []).filter((value) => Number.isSafeInteger(value) && value > 0))]
    .sort((left, right) => left - right);
  if (tiers.length) return tiers;
  const rawLower = Number(input.min);
  const rawUpper = Number(input.max);
  if (!Number.isFinite(rawLower) || !Number.isFinite(rawUpper)) return [];
  const lower = Math.max(1, Math.ceil(rawLower));
  const upper = Math.floor(rawUpper);
  if (upper < lower) return [];
  return Array.from({ length: upper - lower + 1 }, (_item, index) => lower + index);
}
