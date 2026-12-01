import { concatHex, encodeAbiParameters, encodeFunctionData, toHex, type Address, type Hex } from "viem";
import { infrastructure, isNative } from "./addresses.js";
import { positionManagerAbi } from "./abis/external.js";
import { SdkError } from "./errors.js";
import type { PoolKey } from "./poolKey.js";

/** Action codes of the v4 PositionManager (v4-periphery `Actions.sol`). */
export const Actions = {
  INCREASE_LIQUIDITY: 0x00,
  DECREASE_LIQUIDITY: 0x01,
  MINT_POSITION: 0x02,
  BURN_POSITION: 0x03,
  SETTLE_PAIR: 0x0d,
  TAKE_PAIR: 0x11,
  SWEEP: 0x14,
} as const;

export type ActionCode = (typeof Actions)[keyof typeof Actions];

/** A batch of PositionManager actions: one byte per action, and one ABI-encoded parameter blob per action. */
export interface ActionPlan {
  actions: Hex;
  params: Hex[];
}

const poolKeyComponents = [
  { name: "currency0", type: "address" },
  { name: "currency1", type: "address" },
  { name: "fee", type: "uint24" },
  { name: "tickSpacing", type: "int24" },
  { name: "hooks", type: "address" },
] as const;

const MAX_UINT128 = 2n ** 128n - 1n;

function checkUint128(name: string, v: bigint): void {
  if (v < 0n || v > MAX_UINT128) throw new SdkError("INVALID_AMOUNT", `${name} must fit in uint128`);
}

function checkPositive(name: string, v: bigint): void {
  if (v <= 0n) throw new SdkError("INVALID_AMOUNT", `${name} must be greater than zero`);
}

function checkRange(key: PoolKey, tickLower: number, tickUpper: number): void {
  if (tickLower >= tickUpper) throw new SdkError("INVALID_RANGE", "tickLower must be below tickUpper");
  if (tickLower % key.tickSpacing !== 0 || tickUpper % key.tickSpacing !== 0) {
    throw new SdkError("INVALID_RANGE", `ticks must be multiples of the tick spacing ${key.tickSpacing}`);
  }
}

class PlanBuilder {
  private readonly codes: number[] = [];
  private readonly blobs: Hex[] = [];

  add(code: ActionCode, params: Hex): this {
    this.codes.push(code);
    this.blobs.push(params);
    return this;
  }

  build(): ActionPlan {
    return {
      actions: concatHex(this.codes.map((c) => toHex(c, { size: 1 }))),
      params: this.blobs,
    };
  }
}

function settlePair(key: PoolKey): Hex {
  return encodeAbiParameters([{ type: "address" }, { type: "address" }], [key.currency0, key.currency1]);
}

function takePair(key: PoolKey, recipient: Address): Hex {
  return encodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "address" }], [key.currency0, key.currency1, recipient]);
}

function sweep(currency: Address, to: Address): Hex {
  return encodeAbiParameters([{ type: "address" }, { type: "address" }], [currency, to]);
}

export interface MintParams {
  poolKey: PoolKey;
  tickLower: number;
  tickUpper: number;
  liquidity: bigint;
  /** Maximum currency0 to pay. Keep it tight: it is the protection against a squatted price. */
  amount0Max: bigint;
  /** Maximum currency1 to pay. */
  amount1Max: bigint;
  /** Owner of the new position NFT. */
  recipient: Address;
  hookData?: Hex;
}

/**
 * MINT_POSITION, SETTLE_PAIR and, when currency0 is native HYPE, a SWEEP of leftover HYPE back to the recipient.
 * Same actions as the fork tests (`_mintCalls`).
 */
export function planMint(p: MintParams): ActionPlan {
  checkRange(p.poolKey, p.tickLower, p.tickUpper);
  checkPositive("liquidity", p.liquidity);
  checkUint128("amount0Max", p.amount0Max);
  checkUint128("amount1Max", p.amount1Max);
  const b = new PlanBuilder();
  b.add(
    Actions.MINT_POSITION,
    encodeAbiParameters(
      [
        { type: "tuple", components: poolKeyComponents },
        { type: "int24" },
        { type: "int24" },
        { type: "uint256" },
        { type: "uint128" },
        { type: "uint128" },
        { type: "address" },
        { type: "bytes" },
      ],
      [p.poolKey, p.tickLower, p.tickUpper, p.liquidity, p.amount0Max, p.amount1Max, p.recipient, p.hookData ?? "0x"],
    ),
  );
  b.add(Actions.SETTLE_PAIR, settlePair(p.poolKey));
  if (isNative(p.poolKey.currency0)) b.add(Actions.SWEEP, sweep(p.poolKey.currency0, p.recipient));
  return b.build();
}

export interface IncreaseParams {
  poolKey: PoolKey;
  tokenId: bigint;
  liquidity: bigint;
  amount0Max: bigint;
  amount1Max: bigint;
  /** Where leftover native HYPE is returned. Only used when currency0 is native. */
  sweepTo: Address;
  hookData?: Hex;
}

/** INCREASE_LIQUIDITY, SETTLE_PAIR and a native SWEEP when needed. */
export function planIncrease(p: IncreaseParams): ActionPlan {
  checkPositive("liquidity", p.liquidity);
  checkUint128("amount0Max", p.amount0Max);
  checkUint128("amount1Max", p.amount1Max);
  const b = new PlanBuilder();
  b.add(
    Actions.INCREASE_LIQUIDITY,
    encodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }, { type: "uint128" }, { type: "uint128" }, { type: "bytes" }],
      [p.tokenId, p.liquidity, p.amount0Max, p.amount1Max, p.hookData ?? "0x"],
    ),
  );
  b.add(Actions.SETTLE_PAIR, settlePair(p.poolKey));
  if (isNative(p.poolKey.currency0)) b.add(Actions.SWEEP, sweep(p.poolKey.currency0, p.sweepTo));
  return b.build();
}

export interface DecreaseParams {
  poolKey: PoolKey;
  tokenId: bigint;
  liquidity: bigint;
  /** Minimum currency0 to receive. */
  amount0Min: bigint;
  /** Minimum currency1 to receive. */
  amount1Min: bigint;
  recipient: Address;
  hookData?: Hex;
}

function decreaseBlob(tokenId: bigint, liquidity: bigint, min0: bigint, min1: bigint, hookData: Hex): Hex {
  return encodeAbiParameters(
    [{ type: "uint256" }, { type: "uint256" }, { type: "uint128" }, { type: "uint128" }, { type: "bytes" }],
    [tokenId, liquidity, min0, min1, hookData],
  );
}

function burnBlob(tokenId: bigint, min0: bigint, min1: bigint, hookData: Hex): Hex {
  return encodeAbiParameters(
    [{ type: "uint256" }, { type: "uint128" }, { type: "uint128" }, { type: "bytes" }],
    [tokenId, min0, min1, hookData],
  );
}

/** DECREASE_LIQUIDITY then TAKE_PAIR. Removes `liquidity` and pays it, with the fees owed, to the recipient. */
export function planDecrease(p: DecreaseParams): ActionPlan {
  checkPositive("liquidity", p.liquidity);
  checkUint128("amount0Min", p.amount0Min);
  checkUint128("amount1Min", p.amount1Min);
  return new PlanBuilder()
    .add(Actions.DECREASE_LIQUIDITY, decreaseBlob(p.tokenId, p.liquidity, p.amount0Min, p.amount1Min, p.hookData ?? "0x"))
    .add(Actions.TAKE_PAIR, takePair(p.poolKey, p.recipient))
    .build();
}

export interface CollectParams {
  poolKey: PoolKey;
  tokenId: bigint;
  recipient: Address;
  hookData?: Hex;
}

/** Collect accrued fees: DECREASE_LIQUIDITY by zero, then TAKE_PAIR. Liquidity stays in place. */
export function planCollect(p: CollectParams): ActionPlan {
  return new PlanBuilder()
    .add(Actions.DECREASE_LIQUIDITY, decreaseBlob(p.tokenId, 0n, 0n, 0n, p.hookData ?? "0x"))
    .add(Actions.TAKE_PAIR, takePair(p.poolKey, p.recipient))
    .build();
}

export interface BurnParams {
  poolKey: PoolKey;
  tokenId: bigint;
  amount0Min?: bigint;
  amount1Min?: bigint;
  recipient: Address;
  hookData?: Hex;
}

/**
 * BURN_POSITION then TAKE_PAIR. Burning also removes any remaining liquidity and pays out owed fees,
 * so this alone closes a position completely.
 */
export function planBurn(p: BurnParams): ActionPlan {
  return new PlanBuilder()
    .add(Actions.BURN_POSITION, burnBlob(p.tokenId, p.amount0Min ?? 0n, p.amount1Min ?? 0n, p.hookData ?? "0x"))
    .add(Actions.TAKE_PAIR, takePair(p.poolKey, p.recipient))
    .build();
}

export interface ExitParams extends DecreaseParams {}

/** DECREASE_LIQUIDITY, TAKE_PAIR, BURN_POSITION. Same sequence as the fork test `_exitDecreaseThenBurn`. */
export function planExit(p: ExitParams): ActionPlan {
  checkPositive("liquidity", p.liquidity);
  const hookData = p.hookData ?? "0x";
  return new PlanBuilder()
    .add(Actions.DECREASE_LIQUIDITY, decreaseBlob(p.tokenId, p.liquidity, p.amount0Min, p.amount1Min, hookData))
    .add(Actions.TAKE_PAIR, takePair(p.poolKey, p.recipient))
    .add(Actions.BURN_POSITION, burnBlob(p.tokenId, 0n, 0n, hookData))
    .build();
}

/** abi.encode(actions, params): the `unlockData` argument of `modifyLiquidities`. */
export function encodeUnlockData(plan: ActionPlan): Hex {
  return encodeAbiParameters([{ type: "bytes" }, { type: "bytes[]" }], [plan.actions, plan.params]);
}

/** Calldata for `PositionManager.modifyLiquidities(unlockData, deadline)`. */
export function encodeModifyLiquidities(plan: ActionPlan, deadline: bigint): Hex {
  return encodeFunctionData({ abi: positionManagerAbi, functionName: "modifyLiquidities", args: [encodeUnlockData(plan), deadline] });
}

/** Calldata for `PositionManager.initializePool(key, sqrtPriceX96)`. */
export function encodeInitializePool(poolKey: PoolKey, sqrtPriceX96: bigint): Hex {
  return encodeFunctionData({ abi: positionManagerAbi, functionName: "initializePool", args: [poolKey, sqrtPriceX96] });
}

/** Calldata for `PositionManager.multicall(data)`. */
export function encodeMulticall(calls: Hex[]): Hex {
  return encodeFunctionData({ abi: positionManagerAbi, functionName: "multicall", args: [calls] });
}

export interface TransactionRequest {
  to: Address;
  data: Hex;
  /** Native HYPE to attach. Zero when the pair asset is an ERC-20. */
  value: bigint;
}

export interface OpenAndSeedParams extends Omit<MintParams, "poolKey"> {
  poolKey: PoolKey;
  sqrtPriceX96: bigint;
  deadline: bigint;
  positionManager?: Address;
}

/**
 * One transaction that opens a pool and seeds it: `PositionManager.multicall([initializePool, modifyLiquidities(mint)])`.
 * `value` is `amount0Max` when currency0 is native HYPE, because the max is what the manager may pull.
 * If the pool was initialized by someone else first, `initializePool` does not revert and the mint runs at their price,
 * so the amount maximums are what protect you. Keep them tight.
 */
export function buildOpenAndSeed(p: OpenAndSeedParams): TransactionRequest {
  const plan = planMint(p);
  const data = encodeMulticall([encodeInitializePool(p.poolKey, p.sqrtPriceX96), encodeModifyLiquidities(plan, p.deadline)]);
  return {
    to: p.positionManager ?? infrastructure.positionManager,
    data,
    value: isNative(p.poolKey.currency0) ? p.amount0Max : 0n,
  };
}

/** Wrap a plan into a ready transaction request. Pass `value` for native HYPE adds and mints. */
export function buildModifyLiquidities(plan: ActionPlan, deadline: bigint, value = 0n, positionManager: Address = infrastructure.positionManager): TransactionRequest {
  return { to: positionManager, data: encodeModifyLiquidities(plan, deadline), value };
}
