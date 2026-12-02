import type { Address } from "viem";
import { ELYSIUM_CHAIN_ID, ELYSIUM_EXPLORER_URL } from "./chain.js";
import { infrastructure, memesPool } from "./addresses.js";

/** Base of the Sourcify repository for contract source and metadata. */
export const SOURCIFY_REPO_URL = "https://repo.sourcify.dev";

/** Sourcify page of a verified contract on the given chain (Elysium by default). */
export function sourcifyUrl(address: Address, chainId: number = ELYSIUM_CHAIN_ID): string {
  return `${SOURCIFY_REPO_URL}/${chainId}/${address}`;
}

/** Sourcify server API endpoint for a contract's verification record. */
export function sourcifyApiUrl(address: Address, chainId: number = ELYSIUM_CHAIN_ID): string {
  return `https://sourcify.dev/server/v2/contract/${chainId}/${address}`;
}

export interface DeployedContract {
  address: Address;
  /** Sourcify page. */
  sourcify: string;
  /** Block explorer page. */
  explorer: string;
}

export interface Deployment {
  chainId: number;
  network: string;
  /** Date of the deployment, ISO 8601. */
  deployedAt: string;
  /** First block of the deployment (the verifier CREATE). Log scans can start here. */
  deployBlock: bigint;
  /** Solidity compiler used for the deployed bytecode. */
  compiler: string;
  contracts: {
    feeTierHook: DeployedContract;
    launchStageVerifier: DeployedContract;
  };
  uniswapV4: {
    poolManager: Address;
    positionManager: Address;
  };
}

function contract(address: Address): DeployedContract {
  return { address, sourcify: sourcifyUrl(address), explorer: `${ELYSIUM_EXPLORER_URL}/address/${address}` };
}

/** The Memes Pool deployment on Elysium mainnet. PoolRepricer is not deployed. */
export const elysiumDeployment: Deployment = {
  chainId: ELYSIUM_CHAIN_ID,
  network: "Elysium",
  deployedAt: "2026-12-01",
  deployBlock: 14_639_202n,
  compiler: "0.8.26",
  contracts: {
    feeTierHook: contract(memesPool.feeTierHook),
    launchStageVerifier: contract(memesPool.launchStageVerifier),
  },
  uniswapV4: {
    poolManager: infrastructure.poolManager,
    positionManager: infrastructure.positionManager,
  },
};

/** Deployments by chain id. Only Elysium exists. */
export const deployments: Readonly<Record<number, Deployment>> = {
  [ELYSIUM_CHAIN_ID]: elysiumDeployment,
};

/** Deployment for a chain id, or undefined if Memes Pool is not deployed there. */
export function getDeployment(chainId: number): Deployment | undefined {
  return deployments[chainId];
}
