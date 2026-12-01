import { describe, expect, it } from "vitest";
import {
  Q96,
  SdkError,
  addSlippage,
  fullRangeTicks,
  getAmount0Delta,
  getAmount1Delta,
  getAmountsForLiquidity,
  getLiquidityForAmounts,
  getMintAmountsMax,
  getSqrtPriceAtTick,
  subSlippage,
} from "../src/index.js";

const lower = getSqrtPriceAtTick(-60);
const upper = getSqrtPriceAtTick(60);

describe("amounts and liquidity", () => {
  it("at price 1 over a symmetric range both sides are equal", () => {
    const a = getAmountsForLiquidity(Q96, lower, upper, 10n ** 21n, true);
    expect(a.amount0).toBe(a.amount1);
    expect(a.amount0).toBeGreaterThan(0n);
  });

  it("is single sided outside the range", () => {
    expect(getAmountsForLiquidity(lower - 1n, lower, upper, 10n ** 18n)).toMatchObject({ amount1: 0n });
    expect(getAmountsForLiquidity(upper + 1n, lower, upper, 10n ** 18n)).toMatchObject({ amount0: 0n });
    expect(getAmountsForLiquidity(upper, lower, upper, 10n ** 18n).amount0).toBe(0n);
  });

  it("rounding up never pays less than rounding down", () => {
    const L = 123456789012345678901n;
    const down = getAmountsForLiquidity(Q96, lower, upper, L, false);
    const up = getAmountsForLiquidity(Q96, lower, upper, L, true);
    expect(up.amount0).toBeGreaterThanOrEqual(down.amount0);
    expect(up.amount1).toBeGreaterThanOrEqual(down.amount1);
    expect(up.amount0 - down.amount0).toBeLessThanOrEqual(1n);
  });

  it("amounts rounded up fund at least the liquidity they were computed from", () => {
    const L = 10n ** 21n;
    const need = getAmountsForLiquidity(Q96, lower, upper, L, true);
    const back = getLiquidityForAmounts(Q96, lower, upper, need.amount0, need.amount1);
    expect(back).toBeGreaterThanOrEqual(L);
    expect(back - L).toBeLessThan(L / 10n ** 12n);
  });

  it("uses the scarcer side when in range", () => {
    const L = 10n ** 21n;
    const need = getAmountsForLiquidity(Q96, lower, upper, L, true);
    const half = getLiquidityForAmounts(Q96, lower, upper, need.amount0, need.amount1 / 2n);
    expect(half).toBeLessThan(L);
    expect(half).toBeGreaterThan(L / 3n);
  });

  it("matches the closed form for a one sided deposit: amount1 = L * (sqrtB - sqrtA) / 2^96", () => {
    const L = 10n ** 20n;
    expect(getAmount1Delta(lower, Q96, L, false)).toBe((L * (Q96 - lower)) / Q96);
    expect(getAmount0Delta(Q96, upper, L, false)).toBeGreaterThan(0n);
  });

  it("works for the full range of every tier", () => {
    for (const spacing of [60, 200, 600]) {
      const { tickLower, tickUpper } = fullRangeTicks(spacing);
      const lo = getSqrtPriceAtTick(tickLower);
      const hi = getSqrtPriceAtTick(tickUpper);
      const a = getAmountsForLiquidity(Q96, lo, hi, 10n ** 18n, true);
      expect(a.amount0).toBeGreaterThan(0n);
      expect(a.amount1).toBeGreaterThan(0n);
    }
  });

  it("builds tight maximums with slippage headroom", () => {
    const L = 10n ** 21n;
    const exact = getAmountsForLiquidity(Q96, lower, upper, L, true);
    const max = getMintAmountsMax(Q96, lower, upper, L, 50);
    expect(max.amount0).toBe((exact.amount0 * 10_050n) / 10_000n + 1n);
    expect(max.amount1).toBe((exact.amount1 * 10_050n) / 10_000n + 1n);
  });

  it("applies slippage maths exactly", () => {
    expect(addSlippage(10_000n, 100)).toBe(10_101n);
    expect(subSlippage(10_000n, 100)).toBe(9_900n);
    expect(subSlippage(10_000n, 10_000)).toBe(0n);
    expect(() => addSlippage(1n, -1)).toThrow(SdkError);
    expect(() => subSlippage(1n, 10_001)).toThrow(SdkError);
  });
});
