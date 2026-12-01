// Add, collect, remove and close a position. Offline: builds calldata only.
// Run: npm run example:manage-position
import { formatEther } from "viem";
import {
  MONTRA,
  NATIVE_HYPE,
  buildModifyLiquidities,
  buildPoolKey,
  planBurn,
  planCollect,
  planDecrease,
  planExit,
  planIncrease,
} from "../src/index.js";

const key = buildPoolKey(MONTRA, NATIVE_HYPE, 10_000);
const owner = "0x000000000000000000000000000000000000dEaD"; // replace with your wallet
const tokenId = 1n; // your PositionManager NFT
const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);

const show = (label: string, tx: { to: string; data: string; value: bigint }) =>
  console.log(`${label.padEnd(10)} to ${tx.to} value ${formatEther(tx.value)} HYPE, ${(tx.data.length - 2) / 2} bytes`);

// Add liquidity to an existing position. For a HYPE pair, attach the HYPE maximum as value.
const increase = planIncrease({ poolKey: key, tokenId, liquidity: 10n ** 20n, amount0Max: 10n ** 18n, amount1Max: 10n ** 21n, sweepTo: owner });
show("increase", buildModifyLiquidities(increase, deadline, 10n ** 18n));

// Collect fees only. Liquidity stays in place.
show("collect", buildModifyLiquidities(planCollect({ poolKey: key, tokenId, recipient: owner }), deadline));

// Remove part of the liquidity.
const decrease = planDecrease({ poolKey: key, tokenId, liquidity: 5n * 10n ** 19n, amount0Min: 0n, amount1Min: 0n, recipient: owner });
show("decrease", buildModifyLiquidities(decrease, deadline));

// Close the position. Burning removes remaining liquidity and pays owed fees.
show("burn", buildModifyLiquidities(planBurn({ poolKey: key, tokenId, recipient: owner }), deadline));

// Or the explicit sequence from the fork tests: decrease, take, burn.
const exit = planExit({ poolKey: key, tokenId, liquidity: 10n ** 20n, amount0Min: 0n, amount1Min: 0n, recipient: owner });
show("exit", buildModifyLiquidities(exit, deadline));
