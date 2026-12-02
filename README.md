<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/MemesPool/brand/main/logo/lockup.svg">
    <img src="https://raw.githubusercontent.com/MemesPool/brand/main/logo/lockup-ink.svg" alt="Memes Pool" width="320">
  </picture>
</p>

<h3 align="center">SDK</h3>

<p align="center">A small typed TypeScript library for Memes Pool on Elysium. Build pool keys, do the tick and liquidity math, encode PositionManager actions and read the pool registry.</p>

<p align="center">
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-e2705a"></a>
  <a href="https://github.com/MemesPool/sdk/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/MemesPool/sdk/actions/workflows/ci.yml/badge.svg"></a>
  <a href="https://elysium.kinetiq.xyz"><img alt="Chain: Elysium 99901" src="https://img.shields.io/badge/chain-Elysium%2099901-e2705a"></a>
  <img alt="Version 0.1.0" src="https://img.shields.io/badge/version-0.1.0-e2705a">
</p>

<p align="center">
  <a href="https://memespool.xyz">Website</a> ·
  <a href="https://memespool.xyz/docs">Docs</a> ·
  <a href="https://x.com/memespoolHQ">X</a> ·
  <a href="https://github.com/MemesPool/contracts">Contracts</a> ·
  <a href="https://github.com/MemesPool/protocol-spec">Protocol spec</a>
</p>

---

> **Version 0.1.0, not published to npm, not audited.** This library builds calldata. It holds no keys and sends nothing. The contracts it targets have an [internal security review](https://github.com/MemesPool/audits) and no third-party audit yet. Check every transaction before you sign it.

## What is in it

| Area | What you get |
| --- | --- |
| Chain | `elysium` viem chain, chain id 99901, HYPE as gas, explorer links |
| Addresses | Deployed `FeeTierHook` and `LaunchStageVerifier`, the Uniswap v4 stack, KNTQ, MONTRA |
| Deployment | `elysiumDeployment`: chain id 99901, deploy date and block, contract addresses with Sourcify and explorer links |
| ABIs | `FeeTierHook` and `LaunchStageVerifier` generated from the Foundry build, minimal PositionManager, StateView, Permit2 and ERC-20 |
| Fees | The 28 tier grid (3000 to 30000 pips, step 1000), validation, `tickSpacing = fee / 50`, `feeTiers()`, percent conversion |
| Pool keys | `buildPoolKey` with currency sorting, `getPoolId` |
| Ticks and price | v4 tick math, usable ticks, full range, `sqrtPriceX96` from a human price |
| Liquidity | Amounts to liquidity and back, rounding that matches v4, slippage helpers |
| Encoders | Mint, increase, decrease, collect, burn and exit for `modifyLiquidities`, and open plus seed in one `multicall` |
| Reads | Pool registry paging, pool records, live price and liquidity, key check, eligibility, squat detection |

## Install

Not on npm yet. Use it from a clone:

```sh
git clone https://github.com/MemesPool/sdk
cd sdk
npm ci
npm run build
```

`viem` is a peer dependency (`^2.21`). Node 22 or newer.

## Quickstart

```ts
import { createPublicClient, http } from "viem";
import {
  MONTRA, NATIVE_HYPE, elysium, assessOpen, buildOpenAndSeed,
  fullRangeTicks, getSqrtPriceAtTick, getMintAmountsMax, sqrtPriceForOpen,
} from "@memespool/sdk";

const client = createPublicClient({ chain: elysium, transport: http() });

// 1 MONTRA = 0.001 HYPE, 1% fee tier, paired with native HYPE.
const sqrtPriceX96 = sqrtPriceForOpen({ token: MONTRA, pair: NATIVE_HYPE, pricePerToken: "0.001" });

// Preflight: hook validation and the live price. Blocks squatted pools before funds move.
const a = await assessOpen(client, { token: MONTRA, pair: NATIVE_HYPE, fee: 10_000, intendedSqrtPriceX96: sqrtPriceX96 });
if (a.status !== "ready") throw new Error(`cannot open: ${a.status}`);

const { tickLower, tickUpper } = fullRangeTicks(a.key.tickSpacing);
const liquidity = 1_000n * 10n ** 18n;
const max = getMintAmountsMax(sqrtPriceX96, getSqrtPriceAtTick(tickLower), getSqrtPriceAtTick(tickUpper), liquidity, 50);

const tx = buildOpenAndSeed({
  poolKey: a.key, sqrtPriceX96, tickLower, tickUpper, liquidity,
  amount0Max: max.amount0, amount1Max: max.amount1,
  recipient: "0xYourWallet", deadline: BigInt(Math.floor(Date.now() / 1000) + 600),
}); // { to, data, value }
// Send it with your wallet. ERC-20 sides need a Permit2 approval for the PositionManager first.
```

The mint maximums are the protection against a pool that someone else initialized first at a bad price. `initializePool` does not revert when the pool exists, so the mint would run at their price. Tight `amount0Max` and `amount1Max` make it revert instead. See the [integration guide](https://github.com/MemesPool/contracts/blob/main/docs/integration.md).

## Fee grid and pool keys

```ts
import { feeGrid, tickSpacingForFee, buildPoolKey, getPoolId, KNTQ } from "@memespool/sdk";

feeGrid();                 // [3000, 4000, ..., 30000], 28 tiers
tickSpacingForFee(10_000); // 200

const key = buildPoolKey("0xToken", KNTQ, 5_000); // sorts the currencies, hooks = FeeTierHook
getPoolId(key);                                   // keccak256(abi.encode(key))
```

Fees are in hundredths of a basis point: 3000 is 0.3%, 30000 is 3%. `buildPoolKey` throws `SdkError` for a fee outside the grid, a dynamic fee, or the same currency twice. Pass `{ grid: null }` to read pools that were opened under an older grid.

## Deployment

```ts
import { elysiumDeployment, feeTiers } from "@memespool/sdk";

elysiumDeployment.chainId;                              // 99901
elysiumDeployment.contracts.feeTierHook.address;        // 0x24DB6c3058E518Df626d07A79d7707Cbd804e000
elysiumDeployment.contracts.feeTierHook.sourcify;       // https://repo.sourcify.dev/99901/0x24DB...
elysiumDeployment.uniswapV4.positionManager;            // PositionManager used for every pool action
feeTiers()[0];                                          // { fee: 3000, tickSpacing: 60, percent: "0.3" }
```

Both contracts are verified on Sourcify. `PoolRepricer` is not deployed.

## Manage a position

```ts
import { planCollect, planDecrease, planBurn, planIncrease, buildModifyLiquidities } from "@memespool/sdk";

const deadline = BigInt(Math.floor(Date.now() / 1000) + 600);

buildModifyLiquidities(planCollect({ poolKey, tokenId, recipient }), deadline);          // fees only
buildModifyLiquidities(planDecrease({ poolKey, tokenId, liquidity, amount0Min, amount1Min, recipient }), deadline);
buildModifyLiquidities(planBurn({ poolKey, tokenId, recipient }), deadline);             // close completely
buildModifyLiquidities(planIncrease({ poolKey, tokenId, liquidity, amount0Max, amount1Max, sweepTo }), deadline, hypeValue);
```

Every plan is `{ actions, params }`, the pair the PositionManager decodes. Use `encodeUnlockData(plan)` if you call `modifyLiquidities` yourself.

## Read the registry

```ts
import { listPools, getPoolState, checkPoolKey, isTokenEligible } from "@memespool/sdk";

const pools = await listPools(client, { offset: 0, limit: 50 }); // { poolId, key, record }[]
const state = await getPoolState(client, pools[0].poolId);       // price, tick, liquidity
const check = await checkPoolKey(client, key);                   // { ok, reason?: "FeeNotOnGrid" | ... }
const ok = await isTokenEligible(client, token);
```

Reads take any object with a viem `readContract`, so a `PublicClient` works and so does a test double.

## API

| Module | Exports |
| --- | --- |
| `chain` | `elysium`, `ELYSIUM_CHAIN_ID`, `ELYSIUM_RPC_URL`, `ELYSIUM_EXPLORER_URL`, `explorerAddressUrl`, `explorerTxUrl` |
| `addresses` | `memesPool`, `infrastructure`, `launchpad`, `pairAssets`, `NATIVE_HYPE`, `KNTQ`, `MONTRA` |
| `abis` | `feeTierHookAbi`, `launchStageVerifierAbi`, `positionManagerAbi`, `stateViewAbi`, `permit2Abi`, `erc20Abi` |
| `deployments` | `elysiumDeployment`, `deployments`, `getDeployment`, `sourcifyUrl`, `sourcifyApiUrl`, `SOURCIFY_REPO_URL` |
| `fees` | `feeGrid`, `feeTiers`, `isFeeOnGrid`, `assertFeeOnGrid`, `tickSpacingForFee`, `isTickSpacingForFee`, `feeForTickSpacing`, `feeToPercent`, `percentToFee`, `DEFAULT_FEE_GRID` |
| `poolKey` | `buildPoolKey`, `sortCurrencies`, `encodePoolKey`, `getPoolId` |
| `ticks` | `getSqrtPriceAtTick`, `getTickAtSqrtPrice`, `minUsableTick`, `maxUsableTick`, `fullRangeTicks`, `floorTick`, `ceilTick` |
| `price` | `priceToSqrtPriceX96`, `sqrtPriceX96ToPrice`, `sqrtPriceForOpen` |
| `liquidity` | `getLiquidityForAmounts`, `getAmountsForLiquidity`, `getAmount0Delta`, `getAmount1Delta`, `getMintAmountsMax`, `addSlippage`, `subSlippage` |
| `position` | `planMint`, `planIncrease`, `planDecrease`, `planCollect`, `planBurn`, `planExit`, `encodeModifyLiquidities`, `buildOpenAndSeed`, `buildModifyLiquidities`, `Actions` |
| `read` | `listPools`, `getAllPoolIds`, `getPoolRecord`, `getPoolState`, `checkPoolKey`, `assessOpen`, `isTokenEligible`, `inspectLaunchToken`, `getFeeConfig`, `getPairAssets` |

All amounts, liquidity values and sqrt prices are `bigint`. Validation failures throw `SdkError` with a stable `code`.

## How it was checked

- Tests with vitest: fee grid, pool keys, tick and liquidity math, the exact bytes of every encoder, and the read helpers against a test double.
- The pool id and the `modifyLiquidities` parameter bytes are pinned to values produced by `cast abi-encode`. The action lists mirror the Foundry fork tests in [contracts](https://github.com/MemesPool/contracts/blob/main/test/fork/ForkBase.sol).
- Tick math is checked against the `TickMath` edge constants and against the price and tick of a live Elysium pool.
- `buildPoolKey` was compared with `FeeTierHook.buildPoolKey` on the deployed hook, and `encodeInitializePool` was run as an `eth_call` against the PositionManager on Elysium.

Nothing in this repository has sent a mainnet transaction. The full mint path is covered by the encoders' byte-level tests and the fork tests in the contracts repository, not by a live mainnet mint.

## Examples

| File | What it does |
| --- | --- |
| [`examples/open-pool.ts`](examples/open-pool.ts) | Preflight and build the open-and-seed transaction. Prints it, never sends it |
| [`examples/manage-position.ts`](examples/manage-position.ts) | Build increase, collect, decrease, burn and exit calldata |
| [`examples/list-pools.ts`](examples/list-pools.ts) | Read the fee grid, pair assets and registry from Elysium |

```sh
npm run example:open-pool
npm run example:manage-position
npm run example:list-pools
```

## Development

```sh
npm ci
npm run typecheck
npm test
npm run build
npm run check:dashes
```

Regenerate the contract ABIs with `npm run gen:abis -- <path to contracts/out>`. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Related

- [contracts](https://github.com/MemesPool/contracts): the Solidity source, docs and tests.
- [protocol-spec](https://github.com/MemesPool/protocol-spec): the formal specification.
- [mips](https://github.com/MemesPool/mips): Memes Pool Improvement Proposals.

## Security

Report problems privately, see [SECURITY.md](SECURITY.md). Participation is governed by the [Code of Conduct](CODE_OF_CONDUCT.md).

## License

[MIT](LICENSE)
