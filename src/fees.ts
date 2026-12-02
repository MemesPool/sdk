import { SdkError } from "./errors.js";

/** Fee units are hundredths of a basis point: 3000 is 0.3%, 10000 is 1%. */
export const FEE_DENOMINATOR = 1_000_000;

/** Grid of the deployed hook. The owner can change it for future pools, so read `feeConfig()` when it matters. */
export const MIN_FEE = 3000;
export const MAX_FEE = 30000;
export const FEE_STEP = 1000;

/** tickSpacing = fee / 50, enforced by the hook. */
export const TICK_SPACING_DIVISOR = 50;

/** v4 flag that marks a dynamic fee. The hook rejects it. */
export const DYNAMIC_FEE_FLAG = 0x800000;

export interface FeeGrid {
  minFee: number;
  maxFee: number;
  feeStep: number;
}

export const DEFAULT_FEE_GRID: FeeGrid = { minFee: MIN_FEE, maxFee: MAX_FEE, feeStep: FEE_STEP };

export function tickSpacingForFee(feePips: number): number {
  if (!Number.isInteger(feePips) || feePips < 0) throw new SdkError("INVALID_FEE", `fee must be a non-negative integer, got ${feePips}`);
  return Math.floor(feePips / TICK_SPACING_DIVISOR);
}

/** True when the fee sits on the grid: in range and an exact number of steps above the minimum. Static fees only. */
export function isFeeOnGrid(feePips: number, grid: FeeGrid = DEFAULT_FEE_GRID): boolean {
  if (!Number.isInteger(feePips)) return false;
  if ((feePips & DYNAMIC_FEE_FLAG) !== 0) return false;
  if (feePips < grid.minFee || feePips > grid.maxFee) return false;
  return (feePips - grid.minFee) % grid.feeStep === 0;
}

export function assertFeeOnGrid(feePips: number, grid: FeeGrid = DEFAULT_FEE_GRID): void {
  if (!Number.isInteger(feePips)) throw new SdkError("INVALID_FEE", `fee must be an integer, got ${feePips}`);
  if ((feePips & DYNAMIC_FEE_FLAG) !== 0) throw new SdkError("DYNAMIC_FEE", "dynamic fees are not allowed");
  if (feePips < grid.minFee || feePips > grid.maxFee) {
    throw new SdkError("FEE_OUT_OF_RANGE", `fee ${feePips} is outside ${grid.minFee}..${grid.maxFee}`);
  }
  if ((feePips - grid.minFee) % grid.feeStep !== 0) {
    throw new SdkError("FEE_NOT_ON_GRID", `fee ${feePips} is not ${grid.minFee} plus a multiple of ${grid.feeStep}`);
  }
}

/** Every fee on the grid, ascending. The default grid has 28 tiers. */
export function feeGrid(grid: FeeGrid = DEFAULT_FEE_GRID): number[] {
  const out: number[] = [];
  for (let fee = grid.minFee; fee <= grid.maxFee; fee += grid.feeStep) out.push(fee);
  return out;
}

/** Fee in pips to a percent string without float noise: 3000 gives "0.3", 30000 gives "3". */
export function feeToPercent(feePips: number): string {
  const whole = Math.floor(feePips / 10_000);
  const frac = feePips % 10_000;
  if (frac === 0) return String(whole);
  return `${whole}.${String(frac).padStart(4, "0").replace(/0+$/, "")}`;
}

/** Percent such as "0.3" or 1.5 to fee pips. Throws if it is not a whole number of pips. */
export function percentToFee(percent: string | number): number {
  const s = String(percent).trim();
  if (!/^\d+(\.\d{1,4})?$/.test(s)) throw new SdkError("INVALID_FEE", `not a percent with at most 4 decimals: ${s}`);
  const [w = "0", f = ""] = s.split(".");
  return Number(w) * 10_000 + Number(f.padEnd(4, "0"));
}

export interface FeeTier {
  /** Fee in hundredths of a basis point. */
  fee: number;
  /** Tick spacing the hook enforces for this fee. */
  tickSpacing: number;
  /** Fee as a percent string, "0.3" for 3000. */
  percent: string;
}

/** Every tier on the grid with its tick spacing and percent label, ascending. */
export function feeTiers(grid: FeeGrid = DEFAULT_FEE_GRID): FeeTier[] {
  return feeGrid(grid).map((fee) => ({ fee, tickSpacing: tickSpacingForFee(fee), percent: feeToPercent(fee) }));
}

/** True when the tick spacing is the one the hook requires for the fee (fee / 50, exact). */
export function isTickSpacingForFee(feePips: number, tickSpacing: number): boolean {
  return Number.isInteger(feePips) && feePips % TICK_SPACING_DIVISOR === 0 && feePips / TICK_SPACING_DIVISOR === tickSpacing;
}

/** Fee whose required tick spacing is the given one, or undefined if no tier on the grid uses it. */
export function feeForTickSpacing(tickSpacing: number, grid: FeeGrid = DEFAULT_FEE_GRID): number | undefined {
  return feeGrid(grid).find((fee) => tickSpacingForFee(fee) === tickSpacing);
}
