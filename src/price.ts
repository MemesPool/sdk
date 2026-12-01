import type { Address } from "viem";
import { SdkError } from "./errors.js";
import { Q96, MIN_SQRT_PRICE, MAX_SQRT_PRICE } from "./ticks.js";

export function isqrt(n: bigint): bigint {
  if (n < 0n) throw new SdkError("INVALID_PRICE", "square root of a negative number");
  if (n < 2n) return n;
  let x = n;
  let y = (x + 1n) >> 1n;
  while (y < x) {
    x = y;
    y = (x + n / x) >> 1n;
  }
  return x;
}

/** Parse a non-negative decimal string such as "0.0025" into numerator and denominator. */
export function parseDecimal(value: string | number | bigint): { num: bigint; den: bigint } {
  const s = typeof value === "number" ? value.toLocaleString("en-US", { useGrouping: false, maximumFractionDigits: 30 }) : String(value).trim();
  if (!/^\d+(\.\d+)?$/.test(s)) throw new SdkError("INVALID_PRICE", `not a positive decimal: ${s}`);
  const [w = "0", f = ""] = s.split(".");
  const num = BigInt(w + f);
  if (num === 0n) throw new SdkError("INVALID_PRICE", "price must be greater than zero");
  return { num, den: 10n ** BigInt(f.length) };
}

export interface PriceToSqrtOptions {
  /** Decimals of currency0. Default 18. */
  decimals0?: number;
  /** Decimals of currency1. Default 18. */
  decimals1?: number;
}

/**
 * sqrtPriceX96 for a pool whose price is `price` units of currency1 per one unit of currency0,
 * in human units. Raw price is `price * 10^decimals1 / 10^decimals0`. Rounded down, clamped to the valid range.
 */
export function priceToSqrtPriceX96(price: string | number | bigint, options: PriceToSqrtOptions = {}): bigint {
  const { num, den } = parseDecimal(price);
  const d0 = BigInt(options.decimals0 ?? 18);
  const d1 = BigInt(options.decimals1 ?? 18);
  const rawNum = num * 10n ** d1;
  const rawDen = den * 10n ** d0;
  const sqrt = isqrt((rawNum << 192n) / rawDen);
  if (sqrt < MIN_SQRT_PRICE) return MIN_SQRT_PRICE;
  if (sqrt >= MAX_SQRT_PRICE) return MAX_SQRT_PRICE - 1n;
  return sqrt;
}

/** Inverse of {@link priceToSqrtPriceX96}: currency1 per currency0 as a decimal string with `precision` digits. */
export function sqrtPriceX96ToPrice(sqrtPriceX96: bigint, options: PriceToSqrtOptions & { precision?: number } = {}): string {
  const precision = options.precision ?? 18;
  const d0 = BigInt(options.decimals0 ?? 18);
  const d1 = BigInt(options.decimals1 ?? 18);
  const scale = 10n ** BigInt(precision);
  const raw = (sqrtPriceX96 * sqrtPriceX96 * scale * 10n ** d0) / ((Q96 * Q96) * 10n ** d1);
  const whole = raw / scale;
  const frac = (raw % scale).toString().padStart(precision, "0").replace(/0+$/, "");
  return frac ? `${whole}.${frac}` : String(whole);
}

export interface OpenPriceInput extends PriceToSqrtOptions {
  /** The meme token. */
  token: Address;
  /** The pair asset. */
  pair: Address;
  /** Price of one token in units of the pair asset, for example "0.002" HYPE per token. */
  pricePerToken: string | number | bigint;
}

/**
 * Starting sqrtPriceX96 for a pool, from the price of one token in the pair asset.
 * Handles currency order: if the token sorts as currency0 the price is used as is, otherwise it is inverted.
 * `decimals0` and `decimals1` here are the decimals of `token` and `pair` (not of the sorted currencies).
 */
export function sqrtPriceForOpen(input: OpenPriceInput): bigint {
  const tokenIs0 = BigInt(input.token) < BigInt(input.pair);
  const tokenDecimals = input.decimals0 ?? 18;
  const pairDecimals = input.decimals1 ?? 18;
  const { num, den } = parseDecimal(input.pricePerToken);
  if (tokenIs0) {
    return priceToSqrtPriceX96(ratioString(num, den), { decimals0: tokenDecimals, decimals1: pairDecimals });
  }
  // currency0 is the pair asset: price of currency1 (token) per currency0 (pair) is 1 / pricePerToken.
  return priceToSqrtPriceX96(ratioString(den, num), { decimals0: pairDecimals, decimals1: tokenDecimals });
}

// Exact rational to a long decimal string (60 fractional digits), enough for any realistic price.
function ratioString(num: bigint, den: bigint): string {
  const digits = 60n;
  const scaled = (num * 10n ** digits) / den;
  const s = scaled.toString().padStart(Number(digits) + 1, "0");
  const whole = s.slice(0, s.length - Number(digits));
  const frac = s.slice(s.length - Number(digits));
  return `${whole}.${frac}`;
}
