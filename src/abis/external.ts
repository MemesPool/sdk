import { parseAbi } from "viem";

const poolKeyTuple = "(address currency0, address currency1, uint24 fee, int24 tickSpacing, address hooks)";

/** Uniswap v4 PositionManager: the functions this library encodes or reads. */
export const positionManagerAbi = parseAbi([
  `function initializePool(${poolKeyTuple} key, uint160 sqrtPriceX96) payable returns (int24)`,
  "function modifyLiquidities(bytes unlockData, uint256 deadline) payable",
  "function multicall(bytes[] data) payable returns (bytes[] results)",
  "function nextTokenId() view returns (uint256)",
  "function getPositionLiquidity(uint256 tokenId) view returns (uint128)",
  "function ownerOf(uint256 tokenId) view returns (address)",
  "function WETH9() view returns (address)",
]);

/** Uniswap v4 StateView: pool state reads. */
export const stateViewAbi = parseAbi([
  "function getSlot0(bytes32 poolId) view returns (uint160 sqrtPriceX96, int24 tick, uint24 protocolFee, uint24 lpFee)",
  "function getLiquidity(bytes32 poolId) view returns (uint128 liquidity)",
]);

/** Minimal ERC-20. */
export const erc20Abi = parseAbi([
  "function approve(address spender, uint256 amount) returns (bool)",
  "function allowance(address owner, address spender) view returns (uint256)",
  "function balanceOf(address account) view returns (uint256)",
  "function decimals() view returns (uint8)",
  "function symbol() view returns (string)",
]);

/** Permit2 AllowanceTransfer: the approval PositionManager pulls ERC-20 funds through. */
export const permit2Abi = parseAbi([
  "function approve(address token, address spender, uint160 amount, uint48 expiration)",
  "function allowance(address owner, address token, address spender) view returns (uint160 amount, uint48 expiration, uint48 nonce)",
]);
