import { describe, expect, it } from "vitest";
import {
  MAX_SQRT_PRICE,
  MAX_TICK,
  MIN_SQRT_PRICE,
  MIN_TICK,
  Q96,
  SdkError,
  ceilTick,
  floorTick,
  fullRangeTicks,
  getSqrtPriceAtTick,
  getTickAtSqrtPrice,
  maxUsableTick,
  minUsableTick,
  tickSpacingForFee,
} from "../src/index.js";

describe("tick math", () => {
  it("matches the TickMath constants at the edges and at zero", () => {
    expect(getSqrtPriceAtTick(MIN_TICK)).toBe(MIN_SQRT_PRICE);
    expect(getSqrtPriceAtTick(MAX_TICK)).toBe(MAX_SQRT_PRICE);
    expect(getSqrtPriceAtTick(0)).toBe(Q96);
  });

  it("is monotonic and close to sqrt(1.0001^tick)", () => {
    let prev = 0n;
    for (const t of [-887272, -500000, -100000, -19824, -1, 0, 1, 60, 6931, 100000, 500000, 887272]) {
      const v = getSqrtPriceAtTick(t);
      expect(v).toBeGreaterThan(prev);
      prev = v;
    }
    for (const t of [-20000, -600, 60, 200, 12345]) {
      const approx = Math.sqrt(1.0001 ** t) * 2 ** 96;
      const exact = Number(getSqrtPriceAtTick(t));
      expect(Math.abs(exact - approx) / approx).toBeLessThan(1e-9);
    }
  });

  it("agrees with a live pool: an Elysium launchpad pool at tick -19824", () => {
    // StateView.getSlot0 of a live pool on Elysium: sqrtPriceX96 and tick read from chain.
    const sqrtPriceX96 = 29406904655214278224091912395n;
    expect(getTickAtSqrtPrice(sqrtPriceX96)).toBe(-19824);
    expect(getSqrtPriceAtTick(-19824)).toBeLessThanOrEqual(sqrtPriceX96);
    expect(getSqrtPriceAtTick(-19823)).toBeGreaterThan(sqrtPriceX96);
  });

  it("round trips ticks through sqrt prices", () => {
    for (const t of [-887272, -123456, -1, 0, 1, 77777, 887271]) {
      expect(getTickAtSqrtPrice(getSqrtPriceAtTick(t))).toBe(t);
    }
  });

  it("rejects out of range input", () => {
    expect(() => getSqrtPriceAtTick(MAX_TICK + 1)).toThrow(SdkError);
    expect(() => getSqrtPriceAtTick(1.5)).toThrow(SdkError);
    expect(() => getTickAtSqrtPrice(MIN_SQRT_PRICE - 1n)).toThrow(SdkError);
    expect(() => getTickAtSqrtPrice(MAX_SQRT_PRICE)).toThrow(SdkError);
  });
});

describe("usable ticks", () => {
  it("rounds toward zero like TickMath.minUsableTick and maxUsableTick", () => {
    expect(minUsableTick(60)).toBe(-887220);
    expect(maxUsableTick(60)).toBe(887220);
    expect(minUsableTick(200)).toBe(-887200);
    expect(maxUsableTick(200)).toBe(887200);
    expect(minUsableTick(600)).toBe(-886800);
    expect(maxUsableTick(600)).toBe(886800);
  });

  it("gives multiples of the spacing inside the tick range for every tier", () => {
    for (let fee = 3000; fee <= 30000; fee += 1000) {
      const s = tickSpacingForFee(fee);
      const { tickLower, tickUpper } = fullRangeTicks(s);
      expect(Math.abs(tickLower % s)).toBe(0);
      expect(tickUpper % s).toBe(0);
      expect(tickLower).toBeGreaterThanOrEqual(MIN_TICK);
      expect(tickUpper).toBeLessThanOrEqual(MAX_TICK);
      expect(tickLower).toBe(-tickUpper);
      expect(MAX_TICK - tickUpper).toBeLessThan(s);
    }
  });

  it("floors and ceils to the spacing", () => {
    expect(floorTick(-1, 60)).toBe(-60);
    expect(floorTick(119, 60)).toBe(60);
    expect(ceilTick(1, 60)).toBe(60);
    expect(ceilTick(-119, 60)).toBe(-60);
    expect(floorTick(120, 60)).toBe(120);
  });
});
