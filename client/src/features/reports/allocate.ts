/**
 * Split an integer amount across weights so the parts add up EXACTLY to the total (largest-remainder method).
 * This is how invoice-level discount, tax, payments and balances are attributed to lines, doctors and services
 * without a single cent appearing or disappearing, and without floating point.
 */
export function allocate(total: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum <= 0 || total === 0) return weights.map(() => 0);
  const sign = total < 0 ? -1 : 1;
  const t = Math.abs(total);
  const floors = weights.map((w) => Math.floor((t * w) / sum));
  let left = t - floors.reduce((a, b) => a + b, 0);
  const order = weights.map((w, i) => ({ i, frac: (t * w) % sum })).sort((a, b) => b.frac - a.frac || a.i - b.i);
  for (const o of order) { if (left <= 0) break; if (weights[o.i] > 0) { floors[o.i] += 1; left -= 1; } }
  return floors.map((v) => v * sign);
}
