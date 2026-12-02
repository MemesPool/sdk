# Changelog

All notable changes are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Added

- `elysiumDeployment`, `deployments` and `getDeployment`: the Elysium deployment (chain id 99901, deploy date and block, hook and verifier, PoolManager and PositionManager) as typed constants.
- `sourcifyUrl` and `sourcifyApiUrl` for the verified contracts.
- Fee tier helpers `feeTiers`, `isTickSpacingForFee` and `feeForTickSpacing`.

### Changed

- Documentation links the internal security review in MemesPool/audits and says there is no third-party audit yet.

## [0.1.0] - 2026-12-01

First version. Not published to npm.

### Added

- Elysium chain definition for viem, and the explorer helpers.
- Addresses of the Memes Pool contracts and the Uniswap v4 infrastructure on Elysium, and the pair assets HYPE, KNTQ and MONTRA.
- ABIs of `FeeTierHook` and `LaunchStageVerifier`, generated from the Foundry build, and minimal ABIs for PositionManager, StateView, Permit2 and ERC-20.
- Fee grid helpers: grid, validation, tick spacing, percent conversion.
- `buildPoolKey` with currency sorting and grid validation, `encodePoolKey` and `getPoolId`.
- Tick math: `getSqrtPriceAtTick`, `getTickAtSqrtPrice`, usable ticks and full range.
- Price helpers: `priceToSqrtPriceX96`, `sqrtPriceX96ToPrice` and `sqrtPriceForOpen`, which handles currency order and decimals.
- Liquidity math: amounts to liquidity and back, slippage helpers, mint maximums.
- PositionManager encoders: mint, increase, decrease, collect, burn, exit, plus `buildOpenAndSeed` for opening and seeding a pool in one multicall.
- Read helpers: pool registry paging, pool records, live pool state, key check, eligibility, verifier inspection, and `assessOpen` to detect squatted pools.
- Examples for opening a pool, managing a position and listing pools.
