import { encodeAbiParameters, keccak256, type Address, type Hex } from "viem";
import { memesPool } from "./addresses.js";
import { SdkError } from "./errors.js";
import { assertFeeOnGrid, tickSpacingForFee, type FeeGrid, DEFAULT_FEE_GRID } from "./fees.js";

/** Uniswap v4 PoolKey. `currency0` is always the lower address. Native HYPE is the zero address. */
export interface PoolKey {
  currency0: Address;
  currency1: Address;
  fee: number;
  tickSpacing: number;
  hooks: Address;
}

/** Order two currencies by address, as v4 requires. */
export function sortCurrencies(a: Address, b: Address): [Address, Address] {
  const x = BigInt(a);
  const y = BigInt(b);
  if (x === y) throw new SdkError("SAME_CURRENCY", "token and pair must be different currencies");
  return x < y ? [a, b] : [b, a];
}

export interface BuildPoolKeyOptions {
  /** Hook address. Defaults to the deployed FeeTierHook. */
  hook?: Address;
  /** Fee grid to validate against. Defaults to the deployed grid. Pass `null` to skip validation. */
  grid?: FeeGrid | null;
}

/**
 * Build the PoolKey for a token, a pair asset and a fee in pips.
 * Currencies are sorted, tickSpacing is fee / 50 and the fee is checked against the grid.
 * Mirrors `FeeTierHook.buildPoolKey`, plus grid validation.
 */
export function buildPoolKey(token: Address, pair: Address, feePips: number, options: BuildPoolKeyOptions = {}): PoolKey {
  const grid = options.grid === undefined ? DEFAULT_FEE_GRID : options.grid;
  if (grid !== null) assertFeeOnGrid(feePips, grid);
  const [currency0, currency1] = sortCurrencies(token, pair);
  return {
    currency0,
    currency1,
    fee: feePips,
    tickSpacing: tickSpacingForFee(feePips),
    hooks: options.hook ?? memesPool.feeTierHook,
  };
}

const poolKeyParams = [
  { type: "address" },
  { type: "address" },
  { type: "uint24" },
  { type: "int24" },
  { type: "address" },
] as const;

/** abi.encode(key), the preimage of the pool id. */
export function encodePoolKey(key: PoolKey): Hex {
  return encodeAbiParameters(poolKeyParams, [key.currency0, key.currency1, key.fee, key.tickSpacing, key.hooks]);
}

/** Pool id: keccak256(abi.encode(key)). */
export function getPoolId(key: PoolKey): Hex {
  return keccak256(encodePoolKey(key));
}
