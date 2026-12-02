import { describe, expect, it } from "vitest";
import {
  DEFAULT_FEE_GRID,
  SdkError,
  assertFeeOnGrid,
  feeForTickSpacing,
  feeGrid,
  feeTiers,
  isTickSpacingForFee,
  feeToPercent,
  isFeeOnGrid,
  percentToFee,
  tickSpacingForFee,
} from "../src/index.js";

describe("fee grid", () => {
  it("has 28 tiers from 0.3% to 3.0% in 0.1% steps", () => {
    const grid = feeGrid();
    expect(grid).toHaveLength(28);
    expect(grid[0]).toBe(3000);
    expect(grid[27]).toBe(30000);
    for (let i = 1; i < grid.length; i++) expect(grid[i]! - grid[i - 1]!).toBe(1000);
  });

  it("accepts every tier and rejects everything else", () => {
    for (const fee of feeGrid()) expect(isFeeOnGrid(fee)).toBe(true);
    expect(isFeeOnGrid(2000)).toBe(false); // below range
    expect(isFeeOnGrid(31000)).toBe(false); // above range
    expect(isFeeOnGrid(3500)).toBe(false); // off grid
    expect(isFeeOnGrid(0x800000)).toBe(false); // dynamic fee flag
    expect(isFeeOnGrid(3000.5)).toBe(false);
  });

  it("throws typed errors", () => {
    const code = (fn: () => void) => {
      try {
        fn();
      } catch (e) {
        return e instanceof SdkError ? e.code : "other";
      }
      return "none";
    };
    expect(code(() => assertFeeOnGrid(2000))).toBe("FEE_OUT_OF_RANGE");
    expect(code(() => assertFeeOnGrid(3500))).toBe("FEE_NOT_ON_GRID");
    expect(code(() => assertFeeOnGrid(0x800000))).toBe("DYNAMIC_FEE");
    expect(code(() => assertFeeOnGrid(3000))).toBe("none");
  });

  it("honours a custom grid", () => {
    const fine = { minFee: 500, maxFee: 30000, feeStep: 500 };
    expect(isFeeOnGrid(500, fine)).toBe(true);
    expect(isFeeOnGrid(3500, fine)).toBe(true);
    expect(feeGrid(fine)).toHaveLength(60);
    expect(isFeeOnGrid(500)).toBe(false);
  });

  it("derives tick spacing as fee / 50", () => {
    expect(tickSpacingForFee(3000)).toBe(60);
    expect(tickSpacingForFee(10000)).toBe(200);
    expect(tickSpacingForFee(20000)).toBe(400);
    expect(tickSpacingForFee(30000)).toBe(600);
    for (const fee of feeGrid()) expect(Number.isInteger(tickSpacingForFee(fee))).toBe(true);
    expect(() => tickSpacingForFee(-1)).toThrow(SdkError);
  });

  it("converts between pips and percent text", () => {
    expect(feeToPercent(3000)).toBe("0.3");
    expect(feeToPercent(10000)).toBe("1");
    expect(feeToPercent(12500)).toBe("1.25");
    expect(feeToPercent(30000)).toBe("3");
    expect(percentToFee("0.3")).toBe(3000);
    expect(percentToFee(1.5)).toBe(15000);
    expect(percentToFee("3")).toBe(30000);
    expect(() => percentToFee("abc")).toThrow(SdkError);
    expect(DEFAULT_FEE_GRID.feeStep).toBe(1000);
  });
});

describe("fee tiers", () => {
  it("pairs every fee with its tick spacing and percent label", () => {
    const tiers = feeTiers();
    expect(tiers).toHaveLength(28);
    expect(tiers[0]).toEqual({ fee: 3000, tickSpacing: 60, percent: "0.3" });
    expect(tiers[7]).toEqual({ fee: 10000, tickSpacing: 200, percent: "1" });
    expect(tiers[27]).toEqual({ fee: 30000, tickSpacing: 600, percent: "3" });
    for (const t of tiers) expect(t.tickSpacing).toBe(t.fee / 50);
  });

  it("checks the tick spacing the hook requires", () => {
    expect(isTickSpacingForFee(3000, 60)).toBe(true);
    expect(isTickSpacingForFee(3000, 200)).toBe(false);
    expect(isTickSpacingForFee(3025, 60)).toBe(false);
    expect(isTickSpacingForFee(3000.5, 60)).toBe(false);
  });

  it("maps a tick spacing back to its fee", () => {
    expect(feeForTickSpacing(200)).toBe(10000);
    expect(feeForTickSpacing(61)).toBeUndefined();
    expect(feeForTickSpacing(600, { minFee: 3000, maxFee: 6000, feeStep: 1000 })).toBeUndefined();
  });
});
