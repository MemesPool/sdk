import { defineChain, type Chain } from "viem";

/** Chain id of Elysium mainnet. */
export const ELYSIUM_CHAIN_ID = 99901;

export const ELYSIUM_RPC_URL = "https://rpc.elysium.kinetiq.xyz";
export const ELYSIUM_EXPLORER_URL = "https://elysium.kinetiq.xyz";

/** viem chain definition for Elysium. HYPE is the native gas token. */
export const elysium: Chain = defineChain({
  id: ELYSIUM_CHAIN_ID,
  name: "Elysium",
  nativeCurrency: { name: "HYPE", symbol: "HYPE", decimals: 18 },
  rpcUrls: { default: { http: [ELYSIUM_RPC_URL] } },
  blockExplorers: { default: { name: "Elysium Explorer", url: ELYSIUM_EXPLORER_URL } },
});

export function explorerAddressUrl(address: string): string {
  return `${ELYSIUM_EXPLORER_URL}/address/${address}`;
}

export function explorerTxUrl(hash: string): string {
  return `${ELYSIUM_EXPLORER_URL}/tx/${hash}`;
}
