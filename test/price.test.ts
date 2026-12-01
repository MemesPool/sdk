import { describe, expect, it } from "vitest";
import {
  KNTQ,
  MONTRA,
  NATIVE_HYPE,
  Q96,
  SdkError,
  getSqrtPriceAtTick,
  getTickAtSqrtPrice,
  priceToSqrtPriceX96,
  sqrtPriceForOpen,
  sqrtPriceX96ToPrice,
} from "../src/index.js";

describe("priceToSqrtPriceX96", () => {
  it("is 2^96 at a price of one", () => {
    expect(priceToSqrtPriceX96("1")).toBe(Q96);
    expect(priceToSqrtPriceX96(1)).toBe(Q96);
  });

  it("scales with the square root: price 4 gives 2 * 2^96", () => {
    expect(priceToSqrtPriceX96("4")).toBe(2n * Q96);
    expect(priceToSqrtPriceX96("0.25")).toBe(Q96 / 2n);
  });

  it("accounts for different decimals", () => {
    // 1 unit of a 6 decimal currency0 is worth 1 unit of an 18 decimal currency1: raw price is 1e12.
    const s = priceToSqrtPriceX96("1", { decimals0: 6, decimals1: 18 });
    expect(s).toBe(10n ** 6n * Q96);
  });

  it("round trips through sqrtPriceX96ToPrice", () => {
    for (const p of ["0.002", "1", "123.456", "0.000001"]) {
      const back = sqrtPriceX96ToPrice(priceToSqrtPriceX96(p), { precision: 24 });
      expect(Math.abs(Number(back) - Number(p)) / Number(p)).toBeLessThan(1e-15);
    }
  });

  it("lands within one tick of the requested price", () => {
    const s = priceToSqrtPriceX96("0.002");
    const tick = getTickAtSqrtPrice(s);
    const expected = Math.floor(Math.log(0.002) / Math.log(1.0001));
    expect(Math.abs(tick - expected)).toBeLessThanOrEqual(1);
    expect(getSqrtPriceAtTick(tick)).toBeLessThanOrEqual(s);
  });

  it("rejects zero, negatives and junk", () => {
    expect(() => priceToSqrtPriceX96("0")).toThrow(SdkError);
    expect(() => priceToSqrtPriceX96("-1")).toThrow(SdkError);
    expect(() => priceToSqrtPriceX96("abc")).toThrow(SdkError);
  });
});

describe("sqrtPriceForOpen", () => {
  it("uses the price as is when the token is currency0", () => {
    const token = "0x0000000000000000000000000000000000000001";
    expect(BigInt(token) < BigInt(KNTQ)).toBe(true);
    expect(sqrtPriceForOpen({ token, pair: KNTQ, pricePerToken: "4" })).toBe(2n * Q96);
  });

  it("inverts the price when the pair is currency0 (native HYPE)", () => {
    // 1 token costs 4 HYPE, so currency1 (token) per currency0 (HYPE) is 0.25.
    expect(sqrtPriceForOpen({ token: MONTRA, pair: NATIVE_HYPE, pricePerToken: "4" })).toBe(Q96 / 2n);
  });

  it("inverts to a price above one when the token is worth less than the pair and sorts last", () => {
    const hi = "0xffffffffffffffffffffffffffffffffffffff01";
    const a = sqrtPriceForOpen({ token: hi, pair: NATIVE_HYPE, pricePerToken: "0.5" });
    const b = sqrtPriceForOpen({ token: hi, pair: KNTQ, pricePerToken: "0.5" });
    expect(a).toBeGreaterThan(Q96);
    expect(b).toBeGreaterThan(Q96);
  });
});
