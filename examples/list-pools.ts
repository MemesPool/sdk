// Read the pool registry from the hook. Read only.
// Run: npm run example:list-pools
import { createPublicClient, http } from "viem";
import { elysium, feeToPercent, getFeeConfig, getPairAssets, getPoolCount, getPoolState, listPools, pairAssets } from "../src/index.js";

const client = createPublicClient({ chain: elysium, transport: http() });

const grid = await getFeeConfig(client);
const pairs = await getPairAssets(client);
console.log(`fee grid ${feeToPercent(grid.minFee)}% to ${feeToPercent(grid.maxFee)}%, step ${feeToPercent(grid.feeStep)}%`);
console.log(`pair assets ${pairs.map((a) => pairAssets.find((p) => p.address.toLowerCase() === a.toLowerCase())?.symbol ?? a).join(", ")}`);

const total = await getPoolCount(client);
console.log(`${total} pool(s) in the registry`);

for (const pool of await listPools(client, { offset: 0, limit: 10 })) {
  const state = await getPoolState(client, pool.poolId);
  console.log(
    `${pool.poolId.slice(0, 10)}  token ${pool.record.token}  pair ${pool.record.pair}  fee ${feeToPercent(pool.record.fee)}%  ` +
      `tick ${state.tick}  liquidity ${state.liquidity}`,
  );
}
