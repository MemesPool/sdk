import type { Address } from "viem";

/** Memes Pool contracts, deployed on Elysium mainnet (chain id 99901). Internal review only, no third-party audit yet. */
export const memesPool = {
  feeTierHook: "0x24DB6c3058E518Df626d07A79d7707Cbd804e000",
  launchStageVerifier: "0xaB249c3bf80027139f5318350E9bC6d33f12D7f3",
} as const satisfies Record<string, Address>;

/** Uniswap v4 deployment and shared infrastructure on Elysium. */
export const infrastructure = {
  poolManager: "0xE2e105d3F7209A9DA11f83cCf3E7398a753823F1",
  positionManager: "0x1d1C51b9d07fD27d36412A2b66CC23D19Eb3E518",
  universalRouter: "0x1B341FDD55d56F8E08409A2C25DDFad93Eb03C1a",
  stateView: "0x27eD73aE0652fdCf71d6793412A7525f32bE9dfE",
  v4Quoter: "0x379F556c5a748BD7Cc9baF0F7A344094Ac1814f5",
  permit2: "0x000000000022D473030F116dDEE9F6B43aC78BA3",
  create2Factory: "0x4e59b44847b379578588920cA78FbF26c0B4956C",
  /** Wrapped HYPE. Not a pair asset: pools use native HYPE, and a WHYPE key is rejected. */
  whype: "0xbA876237B0F021A6c6D852d6c26E107997cC5E81",
} as const satisfies Record<string, Address>;

/** Native HYPE as a pool currency is the zero address. */
export const NATIVE_HYPE: Address = "0x0000000000000000000000000000000000000000";

export const KNTQ: Address = "0xe45a355d9e9cAd2aD85F2d03E3eE3102A036acF0";
export const MONTRA: Address = "0x063F7Cc5339f92a5FD7BaF3D22233044FdA1F327";

/** The three assets a token can be paired with in the deployed hook. */
export const pairAssets = [
  { symbol: "HYPE", address: NATIVE_HYPE, decimals: 18 },
  { symbol: "KNTQ", address: KNTQ, decimals: 18 },
  { symbol: "MONTRA", address: MONTRA, decimals: 18 },
] as const;

/** Launchpad hook the verifier accepts. Read only. */
export const launchpad = {
  hook: "0x6b1216A40B65c83e9c9e18a562C446697B8cf8EC",
  registry: "0xF1E2FA75422F889e565F3142bdbf60B28dce2aa7",
} as const satisfies Record<string, Address>;

export function isNative(currency: Address): boolean {
  return currency.toLowerCase() === NATIVE_HYPE;
}
