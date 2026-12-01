import { SdkError } from "./errors.js";
import { Q96 } from "./ticks.js";

const MAX_UINT128 = 2n ** 128n - 1n;

function ordered(a: bigint, b: bigint): [bigint, bigint] {
  return a > b ? [b, a] : [a, b];
}

function mulDiv(a: bigint, b: bigint, d: bigint): bigint {
  return (a * b) / d;
}

function mulDivUp(a: bigint, b: bigint, d: bigint): bigint {
  const p = a * b;
  return p / d + (p % d === 0n ? 0n : 1n);
}

/** Amount of currency0 for `liquidity` between two sqrt prices. Mirrors SqrtPriceMath.getAmount0Delta. */
export function getAmount0Delta(sqrtA: bigint, sqrtB: bigint, liquidity: bigint, roundUp: boolean): bigint {
  const [lo, hi] = ordered(sqrtA, sqrtB);
  if (lo <= 0n) throw new SdkError("INVALID_PRICE", "sqrt price must be positive");
  const numerator = liquidity << 96n;
  const diff = hi - lo;
  if (roundUp) return mulDivUp(mulDivUp(numerator, diff, hi), 1n, lo);
  return mulDiv(mulDiv(numerator, diff, hi), 1n, lo);
}

/** Amount of currency1 for `liquidity` between two sqrt prices. Mirrors SqrtPriceMath.getAmount1Delta. */
export function getAmount1Delta(sqrtA: bigint, sqrtB: bigint, liquidity: bigint, roundUp: boolean): bigint {
  const [lo, hi] = ordered(sqrtA, sqrtB);
  return roundUp ? mulDivUp(liquidity, hi - lo, Q96) : mulDiv(liquidity, hi - lo, Q96);
}

/** Liquidity bought by `amount0` of currency0 over the range [sqrtA, sqrtB]. */
export function getLiquidityForAmount0(sqrtA: bigint, sqrtB: bigint, amount0: bigint): bigint {
  const [lo, hi] = ordered(sqrtA, sqrtB);
  const intermediate = mulDiv(lo, hi, Q96);
  return mulDiv(amount0, intermediate, hi - lo);
}

/** Liquidity bought by `amount1` of currency1 over the range [sqrtA, sqrtB]. */
export function getLiquidityForAmount1(sqrtA: bigint, sqrtB: bigint, amount1: bigint): bigint {
  const [lo, hi] = ordered(sqrtA, sqrtB);
  return mulDiv(amount1, Q96, hi - lo);
}

/**
 * Largest liquidity that the given amounts can fund for a range, at the current price.
 * Mirrors v4-periphery LiquidityAmounts.getLiquidityForAmounts.
 */
export function getLiquidityForAmounts(
  sqrtPriceX96: bigint,
  sqrtLowerX96: bigint,
  sqrtUpperX96: bigint,
  amount0: bigint,
  amount1: bigint,
): bigint {
  const [lo, hi] = ordered(sqrtLowerX96, sqrtUpperX96);
  let liquidity: bigint;
  if (sqrtPriceX96 <= lo) {
    liquidity = getLiquidityForAmount0(lo, hi, amount0);
  } else if (sqrtPriceX96 < hi) {
    const l0 = getLiquidityForAmount0(sqrtPriceX96, hi, amount0);
    const l1 = getLiquidityForAmount1(lo, sqrtPriceX96, amount1);
    liquidity = l0 < l1 ? l0 : l1;
  } else {
    liquidity = getLiquidityForAmount1(lo, hi, amount1);
  }
  if (liquidity > MAX_UINT128) throw new SdkError("INVALID_AMOUNT", "liquidity exceeds uint128");
  return liquidity;
}

export interface Amounts {
  amount0: bigint;
  amount1: bigint;
}

/**
 * Token amounts held by `liquidity` over a range at the current price.
 * `roundUp` gives what a deposit must pay (use it for amount maximums), false gives what a withdrawal returns.
 */
export function getAmountsForLiquidity(
  sqrtPriceX96: bigint,
  sqrtLowerX96: bigint,
  sqrtUpperX96: bigint,
  liquidity: bigint,
  roundUp = false,
): Amounts {
  const [lo, hi] = ordered(sqrtLowerX96, sqrtUpperX96);
  if (sqrtPriceX96 <= lo) {
    return { amount0: getAmount0Delta(lo, hi, liquidity, roundUp), amount1: 0n };
  }
  if (sqrtPriceX96 < hi) {
    return {
      amount0: getAmount0Delta(sqrtPriceX96, hi, liquidity, roundUp),
      amount1: getAmount1Delta(lo, sqrtPriceX96, liquidity, roundUp),
    };
  }
  return { amount0: 0n, amount1: getAmount1Delta(lo, hi, liquidity, roundUp) };
}

/** Add slippage headroom to a maximum: `amount * (10000 + bps) / 10000 + 1`. Same formula as the fork tests. */
export function addSlippage(amount: bigint, slippageBps: number): bigint {
  if (!Number.isInteger(slippageBps) || slippageBps < 0) throw new SdkError("INVALID_AMOUNT", "slippageBps must be a non-negative integer");
  return (amount * BigInt(10_000 + slippageBps)) / 10_000n + 1n;
}

/** Remove slippage headroom from a minimum: `amount * (10000 - bps) / 10000`. */
export function subSlippage(amount: bigint, slippageBps: number): bigint {
  if (!Number.isInteger(slippageBps) || slippageBps < 0 || slippageBps > 10_000) {
    throw new SdkError("INVALID_AMOUNT", "slippageBps must be between 0 and 10000");
  }
  return (amount * BigInt(10_000 - slippageBps)) / 10_000n;
}

/** Deposit amounts for a liquidity, rounded up, with slippage headroom: ready to use as amount0Max and amount1Max. */
export function getMintAmountsMax(
  sqrtPriceX96: bigint,
  sqrtLowerX96: bigint,
  sqrtUpperX96: bigint,
  liquidity: bigint,
  slippageBps: number,
): Amounts {
  const a = getAmountsForLiquidity(sqrtPriceX96, sqrtLowerX96, sqrtUpperX96, liquidity, true);
  return { amount0: addSlippage(a.amount0, slippageBps), amount1: addSlippage(a.amount1, slippageBps) };
}
