import { describe, expect, it } from "vitest";
import { KNTQ, MONTRA, NATIVE_HYPE, SdkError, buildPoolKey, encodePoolKey, getPoolId, memesPool, sortCurrencies } from "../src/index.js";

const OTHER = "0xffffffffffffffffffffffffffffffffffffff01";

describe("buildPoolKey", () => {
  it("sorts currencies and derives tick spacing", () => {
    const key = buildPoolKey(MONTRA, NATIVE_HYPE, 10000);
    expect(key).toEqual({
      currency0: NATIVE_HYPE,
      currency1: MONTRA,
      fee: 10000,
      tickSpacing: 200,
      hooks: memesPool.feeTierHook,
    });
  });

  it("puts native HYPE first and orders token and KNTQ by address", () => {
    expect(buildPoolKey(OTHER, NATIVE_HYPE, 3000).currency0).toBe(NATIVE_HYPE);
    expect(buildPoolKey(OTHER, KNTQ, 3000).currency0).toBe(KNTQ);
    expect(buildPoolKey(KNTQ, OTHER, 3000).currency1).toBe(OTHER);
    const k = buildPoolKey(MONTRA, KNTQ, 5000);
    expect(BigInt(k.currency0) < BigInt(k.currency1)).toBe(true);
  });

  it("gives the same key regardless of argument order", () => {
    expect(buildPoolKey(MONTRA, KNTQ, 5000)).toEqual(buildPoolKey(KNTQ, MONTRA, 5000));
  });

  it("rejects the same currency twice and fees off the grid", () => {
    expect(() => buildPoolKey(MONTRA, MONTRA, 3000)).toThrow(SdkError);
    expect(() => buildPoolKey(MONTRA, NATIVE_HYPE, 3500)).toThrow(/not 3000 plus a multiple/);
    expect(() => sortCurrencies(KNTQ, KNTQ)).toThrow(SdkError);
  });

  it("can skip grid validation for reading existing pools", () => {
    expect(buildPoolKey(MONTRA, NATIVE_HYPE, 3500, { grid: null }).tickSpacing).toBe(70);
  });

  it("accepts a custom hook", () => {
    const hook = "0x0000000000000000000000000000000000002000";
    expect(buildPoolKey(MONTRA, NATIVE_HYPE, 3000, { hook }).hooks).toBe(hook);
  });
});

describe("pool id", () => {
  it("matches keccak256(abi.encode(key)) computed with cast", () => {
    const key = buildPoolKey(MONTRA, NATIVE_HYPE, 10000);
    expect(getPoolId(key)).toBe("0x8417f734f5cc6d79a630824bae6c5aaf2edd35e6a57f197120269f7a6abdca5c");
    expect(encodePoolKey(key)).toHaveLength(2 + 5 * 64);
  });

  it("differs per fee tier and per pair", () => {
    const a = getPoolId(buildPoolKey(MONTRA, NATIVE_HYPE, 10000));
    const b = getPoolId(buildPoolKey(MONTRA, NATIVE_HYPE, 11000));
    const c = getPoolId(buildPoolKey(MONTRA, KNTQ, 10000));
    expect(new Set([a, b, c]).size).toBe(3);
  });
});
