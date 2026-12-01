// Open a pool and seed it in one transaction. This example builds and prints the transaction. It never signs or sends.
// Run: npm run example:open-pool
import { createPublicClient, formatEther, http } from "viem";
import {
  MONTRA,
  NATIVE_HYPE,
  assessOpen,
  buildOpenAndSeed,
  elysium,
  feeToPercent,
  fullRangeTicks,
  getMintAmountsMax,
  getSqrtPriceAtTick,
  sqrtPriceForOpen,
} from "../src/index.js";

const client = createPublicClient({ chain: elysium, transport: http() });

const token = MONTRA; // a graduated launchpad token
const pair = NATIVE_HYPE; // HYPE, KNTQ or MONTRA
const fee = 10_000; // 1%
const pricePerToken = "0.001"; // HYPE per token, an example price
const recipient = "0x000000000000000000000000000000000000dEaD"; // replace with your wallet

// 1. Preflight: the hook's own check plus the live price, so a squatted pool is caught before any funds move.
const sqrtPriceX96 = sqrtPriceForOpen({ token, pair, pricePerToken });
const assessment = await assessOpen(client, { token, pair, fee, intendedSqrtPriceX96: sqrtPriceX96 });
console.log(`pool ${assessment.poolId}`);
console.log(`status ${assessment.status}`);
if (assessment.status !== "ready") {
  console.log(assessment.status === "rejected" ? `hook rejects the key: ${assessment.check.reason}` : "pool already exists, add liquidity to it instead");
  process.exit(0);
}

// 2. Full range liquidity. Amounts are rounded up and padded by 0.5% so a moved price makes the mint revert.
const { key } = assessment;
const { tickLower, tickUpper } = fullRangeTicks(key.tickSpacing);
const liquidity = 1_000n * 10n ** 18n;
const max = getMintAmountsMax(sqrtPriceX96, getSqrtPriceAtTick(tickLower), getSqrtPriceAtTick(tickUpper), liquidity, 50);

// 3. One multicall: initializePool, then modifyLiquidities(MINT_POSITION, SETTLE_PAIR, SWEEP).
const tx = buildOpenAndSeed({
  poolKey: key,
  sqrtPriceX96,
  tickLower,
  tickUpper,
  liquidity,
  amount0Max: max.amount0,
  amount1Max: max.amount1,
  recipient,
  deadline: BigInt(Math.floor(Date.now() / 1000) + 600),
});

console.log(`fee tier ${feeToPercent(key.fee)}%, tick spacing ${key.tickSpacing}`);
console.log(`to ${tx.to}`);
console.log(`value ${formatEther(tx.value)} HYPE`);
console.log(`data ${tx.data.slice(0, 74)}... (${(tx.data.length - 2) / 2} bytes)`);
console.log("ERC-20 sides need token.approve(Permit2) and Permit2.approve(token, PositionManager, amount, expiry) first.");
