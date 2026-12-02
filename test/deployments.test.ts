import { getAddress } from "viem";
import { describe, expect, it } from "vitest";
import {
  ELYSIUM_CHAIN_ID,
  deployments,
  elysiumDeployment,
  getDeployment,
  infrastructure,
  memesPool,
  sourcifyApiUrl,
  sourcifyUrl,
} from "../src/index.js";

describe("Elysium deployment", () => {
  it("is keyed by chain id 99901", () => {
    expect(ELYSIUM_CHAIN_ID).toBe(99901);
    expect(elysiumDeployment.chainId).toBe(99901);
    expect(getDeployment(99901)).toBe(elysiumDeployment);
    expect(getDeployment(1)).toBeUndefined();
    expect(Object.keys(deployments)).toEqual(["99901"]);
  });

  it("carries the deployed addresses", () => {
    expect(elysiumDeployment.contracts.feeTierHook.address).toBe("0x24DB6c3058E518Df626d07A79d7707Cbd804e000");
    expect(elysiumDeployment.contracts.launchStageVerifier.address).toBe("0xaB249c3bf80027139f5318350E9bC6d33f12D7f3");
    expect(elysiumDeployment.contracts.feeTierHook.address).toBe(memesPool.feeTierHook);
    expect(elysiumDeployment.uniswapV4.poolManager).toBe(infrastructure.poolManager);
    expect(elysiumDeployment.uniswapV4.positionManager).toBe(infrastructure.positionManager);
    for (const a of [
      ...Object.values(elysiumDeployment.contracts).map((c) => c.address),
      ...Object.values(elysiumDeployment.uniswapV4),
    ]) {
      expect(getAddress(a)).toBe(a);
    }
  });

  it("has the hook flag in its address", () => {
    // The hook address ends in exactly the beforeInitialize flag 0x2000 in its low 14 bits.
    const flags = BigInt(elysiumDeployment.contracts.feeTierHook.address) & 0x3fffn;
    expect(flags).toBe(0x2000n);
  });

  it("builds Sourcify and explorer links", () => {
    const hook = elysiumDeployment.contracts.feeTierHook;
    expect(hook.sourcify).toBe("https://repo.sourcify.dev/99901/0x24DB6c3058E518Df626d07A79d7707Cbd804e000");
    expect(hook.explorer).toBe("https://elysium.kinetiq.xyz/address/0x24DB6c3058E518Df626d07A79d7707Cbd804e000");
    expect(sourcifyUrl(memesPool.launchStageVerifier)).toBe(
      "https://repo.sourcify.dev/99901/0xaB249c3bf80027139f5318350E9bC6d33f12D7f3",
    );
    expect(sourcifyApiUrl(memesPool.launchStageVerifier, 99901)).toBe(
      "https://sourcify.dev/server/v2/contract/99901/0xaB249c3bf80027139f5318350E9bC6d33f12D7f3",
    );
  });

  it("records the deployment date and block", () => {
    expect(elysiumDeployment.deployedAt).toBe("2026-12-01");
    expect(elysiumDeployment.deployBlock).toBe(14_639_202n);
  });
});
