import { getAddress } from "viem";
import { describe, expect, it } from "vitest";
import {
  ELYSIUM_CHAIN_ID,
  KNTQ,
  MONTRA,
  elysium,
  explorerAddressUrl,
  feeTierHookAbi,
  infrastructure,
  launchStageVerifierAbi,
  launchpad,
  memesPool,
  pairAssets,
} from "../src/index.js";

describe("constants", () => {
  it("has checksummed addresses", () => {
    const all = [...Object.values(memesPool), ...Object.values(infrastructure), ...Object.values(launchpad), KNTQ, MONTRA];
    for (const a of all) expect(getAddress(a)).toBe(a);
  });

  it("describes Elysium", () => {
    expect(ELYSIUM_CHAIN_ID).toBe(99901);
    expect(elysium.id).toBe(99901);
    expect(elysium.nativeCurrency.symbol).toBe("HYPE");
    expect(explorerAddressUrl(memesPool.feeTierHook)).toBe(`https://elysium.kinetiq.xyz/address/${memesPool.feeTierHook}`);
  });

  it("lists exactly HYPE, KNTQ and MONTRA as pair assets", () => {
    expect(pairAssets.map((p) => p.symbol)).toEqual(["HYPE", "KNTQ", "MONTRA"]);
  });

  it("carries the generated contract ABIs", () => {
    const names = (abi: readonly { type: string; name?: string }[]) => abi.filter((i) => i.type === "function").map((i) => i.name);
    expect(names(feeTierHookAbi)).toEqual(expect.arrayContaining(["buildPoolKey", "checkKey", "getPoolIds", "poolRecord", "isEligible", "feeConfig"]));
    expect(names(launchStageVerifierAbi)).toEqual(expect.arrayContaining(["isEligible", "inspect"]));
  });
});
