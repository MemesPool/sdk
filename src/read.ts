import { toFunctionSelector, type Address, type Hex, type PublicClient } from "viem";
import { feeTierHookAbi } from "./abis/feeTierHook.js";
import { launchStageVerifierAbi } from "./abis/launchStageVerifier.js";
import { stateViewAbi } from "./abis/external.js";
import { infrastructure, memesPool } from "./addresses.js";
import type { FeeGrid } from "./fees.js";
import { getPoolId, buildPoolKey, type PoolKey } from "./poolKey.js";

/** Anything with a viem `readContract`. A `PublicClient` fits. */
export type ReadClient = Pick<PublicClient, "readContract">;

export interface ReadOptions {
  /** FeeTierHook address. Defaults to the deployed hook. */
  hook?: Address;
}

/** The hook caps every page at 500 ids. */
export const MAX_PAGE = 500;

/** One row of the on-chain registry (`FeeTierHook.poolRecord`). */
export interface PoolRecord {
  token: Address;
  openedAt: number;
  fee: number;
  tickSpacing: number;
  exists: boolean;
  pair: Address;
  /** The caller of PoolManager.initialize. For pools opened through PositionManager this is the PositionManager. */
  initializer: Address;
}

export interface PoolInfo {
  poolId: Hex;
  key: PoolKey;
  record: PoolRecord;
}

async function hookRead<T>(client: ReadClient, hook: Address, functionName: string, args: readonly unknown[] = []): Promise<T> {
  return (await (client.readContract as (a: unknown) => Promise<unknown>)({ address: hook, abi: feeTierHookAbi, functionName, args })) as T;
}

export async function getPoolCount(client: ReadClient, options: ReadOptions = {}): Promise<number> {
  const n = await hookRead<bigint>(client, options.hook ?? memesPool.feeTierHook, "poolCount");
  return Number(n);
}

/** One page of pool ids in opening order. */
export async function listPoolIds(client: ReadClient, page: { offset?: number; limit?: number } & ReadOptions = {}): Promise<Hex[]> {
  const ids = await hookRead<readonly Hex[]>(client, page.hook ?? memesPool.feeTierHook, "getPoolIds", [
    BigInt(page.offset ?? 0),
    BigInt(Math.min(page.limit ?? MAX_PAGE, MAX_PAGE)),
  ]);
  return [...ids];
}

/** Every pool id, fetched page by page. */
export async function getAllPoolIds(client: ReadClient, options: ReadOptions = {}): Promise<Hex[]> {
  const total = await getPoolCount(client, options);
  const out: Hex[] = [];
  for (let offset = 0; offset < total; offset += MAX_PAGE) {
    out.push(...(await listPoolIds(client, { ...options, offset, limit: MAX_PAGE })));
  }
  return out;
}

/** Pool ids opened for one token. */
export async function listTokenPoolIds(
  client: ReadClient,
  token: Address,
  page: { offset?: number; limit?: number } & ReadOptions = {},
): Promise<Hex[]> {
  const ids = await hookRead<readonly Hex[]>(client, page.hook ?? memesPool.feeTierHook, "getTokenPoolIds", [
    token,
    BigInt(page.offset ?? 0),
    BigInt(Math.min(page.limit ?? MAX_PAGE, MAX_PAGE)),
  ]);
  return [...ids];
}

export async function getPoolRecord(client: ReadClient, poolId: Hex, options: ReadOptions = {}): Promise<PoolRecord> {
  const r = await hookRead<{
    token: Address;
    openedAt: number | bigint;
    fee: number;
    tickSpacing: number;
    exists: boolean;
    pair: Address;
    initializer: Address;
  }>(client, options.hook ?? memesPool.feeTierHook, "poolRecord", [poolId]);
  return {
    token: r.token,
    openedAt: Number(r.openedAt),
    fee: Number(r.fee),
    tickSpacing: Number(r.tickSpacing),
    exists: r.exists,
    pair: r.pair,
    initializer: r.initializer,
  };
}

/** Pool info for each id: the registry record and the rebuilt PoolKey. */
export async function getPools(client: ReadClient, poolIds: readonly Hex[], options: ReadOptions = {}): Promise<PoolInfo[]> {
  const hook = options.hook ?? memesPool.feeTierHook;
  const records = await Promise.all(poolIds.map((id) => getPoolRecord(client, id, { hook })));
  return poolIds.map((poolId, i) => {
    const record = records[i]!;
    return { poolId, record, key: buildPoolKey(record.token, record.pair, record.fee, { hook, grid: null }) };
  });
}

/** A page of pools, newest registry entries last. */
export async function listPools(client: ReadClient, page: { offset?: number; limit?: number } & ReadOptions = {}): Promise<PoolInfo[]> {
  const ids = await listPoolIds(client, page);
  return getPools(client, ids, page.hook === undefined ? {} : { hook: page.hook });
}

export interface PoolState {
  /** False until the pool is initialized. */
  initialized: boolean;
  sqrtPriceX96: bigint;
  tick: number;
  protocolFee: number;
  lpFee: number;
  /** In-range liquidity. */
  liquidity: bigint;
}

/** Live pool state from the v4 StateView. */
export async function getPoolState(client: ReadClient, poolId: Hex, stateView: Address = infrastructure.stateView): Promise<PoolState> {
  const read = client.readContract as (a: unknown) => Promise<unknown>;
  const [slot0, liquidity] = await Promise.all([
    read({ address: stateView, abi: stateViewAbi, functionName: "getSlot0", args: [poolId] }) as Promise<readonly [bigint, number, number, number]>,
    read({ address: stateView, abi: stateViewAbi, functionName: "getLiquidity", args: [poolId] }) as Promise<bigint>,
  ]);
  return {
    initialized: slot0[0] !== 0n,
    sqrtPriceX96: slot0[0],
    tick: Number(slot0[1]),
    protocolFee: Number(slot0[2]),
    lpFee: Number(slot0[3]),
    liquidity,
  };
}

const ERROR_NAMES = [
  "OnlyPoolManager",
  "OpeningPaused",
  "WrongHook",
  "CurrenciesOutOfOrder",
  "DynamicFeeNotAllowed",
  "FeeOutOfRange",
  "FeeNotOnGrid",
  "TickSpacingMismatch",
  "NoPairAsset",
  "TokenNotEligible",
  "PoolAlreadyRegistered",
  "PoolNotRegistered",
  "SameAddress",
] as const;

export type HookErrorName = (typeof ERROR_NAMES)[number];

const SELECTOR_TO_NAME = new Map<string, HookErrorName>(ERROR_NAMES.map((n) => [toFunctionSelector(`${n}()`).toLowerCase(), n]));

/** Name of a hook error from the 4-byte reason returned by `checkKey`. Undefined for an unknown selector. */
export function hookErrorName(selector: Hex): HookErrorName | undefined {
  return SELECTOR_TO_NAME.get(selector.toLowerCase());
}

export interface KeyCheck {
  ok: boolean;
  /** Error name when `ok` is false. */
  reason?: HookErrorName;
  reasonSelector: Hex;
  /** The currency the hook labels as the token. */
  token: Address;
  /** The currency the hook labels as the pair asset. */
  pair: Address;
}

/** Run the hook's own validation as a view call, before sending a transaction. */
export async function checkPoolKey(client: ReadClient, key: PoolKey, options: ReadOptions = {}): Promise<KeyCheck> {
  const [ok, reason, token, pair] = await hookRead<readonly [boolean, Hex, Address, Address]>(
    client,
    options.hook ?? memesPool.feeTierHook,
    "checkKey",
    [key],
  );
  const name = hookErrorName(reason);
  return { ok, ...(name !== undefined && !ok ? { reason: name } : {}), reasonSelector: reason, token, pair };
}

/** Is this token eligible to open a pool: listed, or graduated according to the verifier. */
export async function isTokenEligible(client: ReadClient, token: Address, options: ReadOptions = {}): Promise<boolean> {
  return hookRead<boolean>(client, options.hook ?? memesPool.feeTierHook, "isEligible", [token]);
}

export interface VerifierInspection {
  found: boolean;
  hook: Address;
  poolId: Hex;
  /** Launchpad stage. 2 to 4 means graduated. */
  stage: number;
}

/** Read what the launch stage verifier sees for a token. */
export async function inspectLaunchToken(
  client: ReadClient,
  token: Address,
  verifier: Address = memesPool.launchStageVerifier,
): Promise<VerifierInspection> {
  const r = (await (client.readContract as (a: unknown) => Promise<unknown>)({
    address: verifier,
    abi: launchStageVerifierAbi,
    functionName: "inspect",
    args: [token],
  })) as readonly [boolean, Address, Hex, bigint];
  return { found: r[0], hook: r[1], poolId: r[2], stage: Number(r[3]) };
}

export async function getFeeConfig(client: ReadClient, options: ReadOptions = {}): Promise<FeeGrid> {
  const c = await hookRead<{ minFee: number; maxFee: number; feeStep: number }>(client, options.hook ?? memesPool.feeTierHook, "feeConfig");
  return { minFee: Number(c.minFee), maxFee: Number(c.maxFee), feeStep: Number(c.feeStep) };
}

export async function getPairAssets(client: ReadClient, options: ReadOptions = {}): Promise<Address[]> {
  return [...(await hookRead<readonly Address[]>(client, options.hook ?? memesPool.feeTierHook, "pairAssets"))];
}

export async function isOpeningPaused(client: ReadClient, options: ReadOptions = {}): Promise<boolean> {
  return hookRead<boolean>(client, options.hook ?? memesPool.feeTierHook, "openingPaused");
}

export type OpenStatus =
  /** Valid key, pool not initialized yet. Safe to open. */
  | "ready"
  /** The pool exists and its price is within tolerance of the intended price. Add liquidity to it instead. */
  | "exists"
  /** The pool exists at a price far from the intended price. Do not open or add liquidity. */
  | "squatted"
  /** The hook would reject this key. See `check.reason`. */
  | "rejected";

export interface OpenAssessment {
  key: PoolKey;
  poolId: Hex;
  status: OpenStatus;
  check: KeyCheck;
  state: PoolState;
}

export interface AssessOpenInput extends ReadOptions {
  token: Address;
  pair: Address;
  fee: number;
  /** The price you intend to open at. Needed to tell a healthy existing pool from a squatted one. */
  intendedSqrtPriceX96?: bigint;
  /** Allowed price deviation in basis points before an existing pool counts as squatted. Default 100 (1%). */
  toleranceBps?: number;
  stateView?: Address;
}

/**
 * Preflight before opening a pool: build the key, run the hook check, read the live price.
 * An existing pool far from the intended price is reported as "squatted" so a UI can block the action.
 */
export async function assessOpen(client: ReadClient, input: AssessOpenInput): Promise<OpenAssessment> {
  const hook = input.hook ?? memesPool.feeTierHook;
  const key = buildPoolKey(input.token, input.pair, input.fee, { hook, grid: null });
  const poolId = getPoolId(key);
  const [check, state] = await Promise.all([checkPoolKey(client, key, { hook }), getPoolState(client, poolId, input.stateView)]);
  let status: OpenStatus;
  if (state.initialized) {
    status = "exists";
    if (input.intendedSqrtPriceX96 !== undefined) {
      const tol = BigInt(input.toleranceBps ?? 100);
      const a = state.sqrtPriceX96 * state.sqrtPriceX96;
      const b = input.intendedSqrtPriceX96 * input.intendedSqrtPriceX96;
      const diff = a > b ? a - b : b - a;
      if (diff * 10_000n > b * tol) status = "squatted";
    }
  } else if (!check.ok) {
    status = "rejected";
  } else {
    status = "ready";
  }
  return { key, poolId, status, check, state };
}
