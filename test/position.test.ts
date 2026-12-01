import { decodeAbiParameters, decodeFunctionData, type Hex } from "viem";
import { describe, expect, it } from "vitest";
import {
  Actions,
  MONTRA,
  NATIVE_HYPE,
  KNTQ,
  SdkError,
  buildModifyLiquidities,
  buildOpenAndSeed,
  buildPoolKey,
  encodeModifyLiquidities,
  encodeUnlockData,
  infrastructure,
  planBurn,
  planCollect,
  planDecrease,
  planExit,
  planIncrease,
  planMint,
  positionManagerAbi,
} from "../src/index.js";

const user = "0x00000000000000000000000000000000000000A1" as const;
const nativeKey = buildPoolKey(MONTRA, NATIVE_HYPE, 10000);
const erc20Key = buildPoolKey(MONTRA, KNTQ, 10000);

const mintArgs: {
  tickLower: number;
  tickUpper: number;
  liquidity: bigint;
  amount0Max: bigint;
  amount1Max: bigint;
  recipient: `0x${string}`;
} = {
  tickLower: -887200,
  tickUpper: 887200,
  liquidity: 1_000n * 10n ** 18n,
  amount0Max: 2_000n * 10n ** 18n,
  amount1Max: 3_000n * 10n ** 18n,
  recipient: user,
};

describe("planMint", () => {
  it("matches the fork test action list for a native pair: MINT, SETTLE_PAIR, SWEEP", () => {
    const plan = planMint({ poolKey: nativeKey, ...mintArgs });
    expect(plan.actions).toBe("0x020d14");
    expect(plan.params).toHaveLength(3);
  });

  it("has no SWEEP when both currencies are ERC-20", () => {
    const plan = planMint({ poolKey: erc20Key, ...mintArgs });
    expect(plan.actions).toBe("0x020d");
    expect(plan.params).toHaveLength(2);
  });

  it("encodes MINT_POSITION params exactly like abi.encode in ForkBase._mintCalls (cast vector)", () => {
    const plan = planMint({ poolKey: nativeKey, ...mintArgs });
    const expected =
      "0x0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000063f7cc5339f92a5fd7baf3d22233044fda1f327000000000000000000000000000000000000000000000000000000000000271000000000000000000000000000000000000000000000000000000000000000c800000000000000000000000024db6c3058e518df626d07a79d7707cbd804e000fffffffffffffffffffffffffffffffffffffffffffffffffffffffffff2766000000000000000000000000000000000000000000000000000000000000d89a000000000000000000000000000000000000000000000003635c9adc5dea0000000000000000000000000000000000000000000000000006c6b935b8bbd4000000000000000000000000000000000000000000000000000a2a15d09519be0000000000000000000000000000000000000000000000000000000000000000000a100000000000000000000000000000000000000000000000000000000000001800000000000000000000000000000000000000000000000000000000000000000";
    expect(plan.params[0]).toBe(expected);
  });

  it("encodes SETTLE_PAIR and SWEEP params", () => {
    const plan = planMint({ poolKey: nativeKey, ...mintArgs });
    expect(decodeAbiParameters([{ type: "address" }, { type: "address" }], plan.params[1]!)).toEqual([NATIVE_HYPE, MONTRA]);
    expect(decodeAbiParameters([{ type: "address" }, { type: "address" }], plan.params[2]!)).toEqual([NATIVE_HYPE, user]);
  });

  it("validates the range, the liquidity and the maximums", () => {
    const bad = (o: Partial<typeof mintArgs>) => () => planMint({ poolKey: nativeKey, ...mintArgs, ...o });
    expect(bad({ tickLower: 100 })).toThrow(/multiples of the tick spacing/);
    expect(bad({ tickLower: 887200, tickUpper: -887200 })).toThrow(/below tickUpper/);
    expect(bad({ liquidity: 0n })).toThrow(/greater than zero/);
    expect(bad({ amount0Max: 2n ** 128n })).toThrow(/uint128/);
  });
});

describe("other plans", () => {
  it("increase: INCREASE_LIQUIDITY, SETTLE_PAIR, SWEEP", () => {
    const plan = planIncrease({ poolKey: nativeKey, tokenId: 42n, liquidity: 500n, amount0Max: 1n, amount1Max: 2n, sweepTo: user });
    expect(plan.actions).toBe("0x000d14");
    expect(plan.params[0]).toBe(
      "0x000000000000000000000000000000000000000000000000000000000000002a00000000000000000000000000000000000000000000000000000000000001f40000000000000000000000000000000000000000000000000000000000000001000000000000000000000000000000000000000000000000000000000000000200000000000000000000000000000000000000000000000000000000000000a00000000000000000000000000000000000000000000000000000000000000000",
    );
    expect(planIncrease({ poolKey: erc20Key, tokenId: 1n, liquidity: 1n, amount0Max: 1n, amount1Max: 1n, sweepTo: user }).actions).toBe("0x000d");
  });

  it("collect: DECREASE_LIQUIDITY by zero, then TAKE_PAIR", () => {
    const plan = planCollect({ poolKey: nativeKey, tokenId: 7n, recipient: user });
    expect(plan.actions).toBe("0x0111");
    const [id, liq, m0, m1, hook] = decodeAbiParameters(
      [{ type: "uint256" }, { type: "uint256" }, { type: "uint128" }, { type: "uint128" }, { type: "bytes" }],
      plan.params[0]!,
    );
    expect([id, liq, m0, m1, hook]).toEqual([7n, 0n, 0n, 0n, "0x"]);
    expect(decodeAbiParameters([{ type: "address" }, { type: "address" }, { type: "address" }], plan.params[1]!)).toEqual([NATIVE_HYPE, MONTRA, user]);
    expect(plan.params[1]).toBe(
      "0x0000000000000000000000000000000000000000000000000000000000000000000000000000000000000000063f7cc5339f92a5fd7baf3d22233044fda1f32700000000000000000000000000000000000000000000000000000000000000a1",
    );
  });

  it("decrease: DECREASE_LIQUIDITY, TAKE_PAIR, and rejects zero liquidity", () => {
    const plan = planDecrease({ poolKey: erc20Key, tokenId: 9n, liquidity: 100n, amount0Min: 5n, amount1Min: 6n, recipient: user });
    expect(plan.actions).toBe("0x0111");
    expect(() => planDecrease({ poolKey: erc20Key, tokenId: 9n, liquidity: 0n, amount0Min: 0n, amount1Min: 0n, recipient: user })).toThrow(SdkError);
  });

  it("burn: BURN_POSITION, TAKE_PAIR", () => {
    const plan = planBurn({ poolKey: nativeKey, tokenId: 3n, recipient: user });
    expect(plan.actions).toBe("0x0311");
    expect(
      decodeAbiParameters([{ type: "uint256" }, { type: "uint128" }, { type: "uint128" }, { type: "bytes" }], plan.params[0]!),
    ).toEqual([3n, 0n, 0n, "0x"]);
  });

  it("exit: DECREASE_LIQUIDITY, TAKE_PAIR, BURN_POSITION", () => {
    const plan = planExit({ poolKey: nativeKey, tokenId: 3n, liquidity: 10n, amount0Min: 0n, amount1Min: 0n, recipient: user });
    expect(plan.actions).toBe("0x011103");
    expect(plan.params).toHaveLength(3);
  });

  it("exposes the action codes used by the fork tests", () => {
    expect(Actions).toMatchObject({
      INCREASE_LIQUIDITY: 0x00,
      DECREASE_LIQUIDITY: 0x01,
      MINT_POSITION: 0x02,
      BURN_POSITION: 0x03,
      SETTLE_PAIR: 0x0d,
      TAKE_PAIR: 0x11,
      SWEEP: 0x14,
    });
  });
});

describe("transactions", () => {
  it("modifyLiquidities calldata decodes back to the unlock data and the deadline", () => {
    const plan = planCollect({ poolKey: nativeKey, tokenId: 1n, recipient: user });
    const data = encodeModifyLiquidities(plan, 1_900_000_000n);
    const decoded = decodeFunctionData({ abi: positionManagerAbi, data });
    expect(decoded.functionName).toBe("modifyLiquidities");
    expect(decoded.args).toEqual([encodeUnlockData(plan), 1_900_000_000n]);
    const [actions, params] = decodeAbiParameters([{ type: "bytes" }, { type: "bytes[]" }], encodeUnlockData(plan));
    expect(actions).toBe(plan.actions);
    expect(params).toEqual(plan.params);
  });

  it("buildOpenAndSeed is one multicall of initializePool and modifyLiquidities, with value for a native pair", () => {
    const tx = buildOpenAndSeed({ poolKey: nativeKey, ...mintArgs, sqrtPriceX96: 79228162514264337593543950336n, deadline: 1_900_000_000n });
    expect(tx.to).toBe(infrastructure.positionManager);
    expect(tx.value).toBe(mintArgs.amount0Max);
    const outer = decodeFunctionData({ abi: positionManagerAbi, data: tx.data });
    expect(outer.functionName).toBe("multicall");
    const calls = (outer.args as [Hex[]])[0];
    expect(calls).toHaveLength(2);
    const init = decodeFunctionData({ abi: positionManagerAbi, data: calls[0]! });
    expect(init.functionName).toBe("initializePool");
    expect(init.args).toEqual([nativeKey, 79228162514264337593543950336n]);
    const mod = decodeFunctionData({ abi: positionManagerAbi, data: calls[1]! });
    expect(mod.functionName).toBe("modifyLiquidities");
  });

  it("sends no value when the pair is an ERC-20", () => {
    const tx = buildOpenAndSeed({ poolKey: erc20Key, ...mintArgs, sqrtPriceX96: 79228162514264337593543950336n, deadline: 1n });
    expect(tx.value).toBe(0n);
  });

  it("buildModifyLiquidities wraps a plan with value and target", () => {
    const plan = planBurn({ poolKey: nativeKey, tokenId: 1n, recipient: user });
    const tx = buildModifyLiquidities(plan, 5n, 7n);
    expect(tx.to).toBe(infrastructure.positionManager);
    expect(tx.value).toBe(7n);
  });
});
