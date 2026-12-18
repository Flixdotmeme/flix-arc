// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {PoolKey} from "./IIssuanceFactory.sol";

/// @title Flix liquidity hook
/// @notice Uniswap v4 hook that owns the official liquidity of every Flix pool.
/// @dev The hook address encodes the v4 permission flags (`address & 0x3fff ==
/// 0x2acc`). It settles market fees with ERC-6909 claims inside the PoolManager
/// and compounds retained fees into additional permanently locked liquidity.
interface IIssuanceHook {
  /// @notice Emitted once per pool, when the curve seeds the official liquidity.
  event OfficialLiquiditySeeded(
    bytes32 indexed poolId,
    address indexed token,
    uint128 liquidity,
    uint256 usdcSeeded,
    uint256 tokensSeeded
  );

  /// @notice Emitted when retained fees are converted into locked liquidity.
  event LiquidityCompounded(
    bytes32 indexed poolId,
    address indexed token,
    uint128 liquidityAdded,
    uint256 usdcUsed,
    uint256 tokensUsed
  );

  /// @notice Emitted for every market swap with the full fee split.
  event SettledTrade(
    bytes32 indexed poolId,
    address indexed token,
    address indexed wallet,
    bool authenticated,
    bool buying,
    uint256 principal,
    uint256 fee,
    uint256 lpRetentionAmount,
    uint256 issuerAmount,
    uint256 referralPoolAmount,
    uint256 platformAmount,
    uint256 walletInput,
    uint256 walletOutput
  );

  /// @notice The factory that owns this hook.
  function factory() external view returns (address);

  /// @notice The router allowed to pass an authenticated wallet through hook data.
  function router() external view returns (address);

  /// @notice The shared fee escrow that receives the non-liquidity fee shares.
  function escrow() external view returns (address);

  /// @notice One unit of the USDC currency as an ERC-6909 claim id.
  function usdcClaimId() external view returns (uint256);

  /// @notice Minimum retained USDC before compounding is allowed, in base units.
  function MIN_COMPOUND_USDC() external view returns (uint256);

  /// @notice Maximum USDC a single compounding call may deploy.
  function MAX_COMPOUND_USDC_PER_CALL() external view returns (uint256);

  /// @notice Minimum TWAP observation window, in seconds.
  function MIN_TWAP_WINDOW() external view returns (uint32);

  /// @notice True once the official liquidity of a pool has been seeded.
  function poolSeeded(bytes32 poolId) external view returns (bool);

  /// @notice Liquidity seeded by the curve at graduation.
  function initialPoolLiquidity(bytes32 poolId) external view returns (uint128);

  /// @notice Liquidity added by compounding after graduation.
  function compoundedLiquidity(bytes32 poolId) external view returns (uint128);

  /// @notice USDC retained for compounding and not yet deployed, in base units.
  function lpCompoundingUsdc(bytes32 poolId) external view returns (uint256);

  /// @notice Residual tokens held for the next compounding round.
  function lpCompoundingToken(bytes32 poolId) external view returns (uint256);

  /// @notice Initial plus compounded liquidity of a pool.
  function totalLockedLiquidity(bytes32 poolId) external view returns (uint128);

  /// @notice Permissionless compounding of retained fees into locked liquidity.
  /// @dev Reverts below the threshold, outside the price band, or when the TWAP
  /// gate or the minimum-liquidity floor is not met.
  function compoundPoolLiquidity(PoolKey calldata key, uint128 minLiquidityOut)
    external
    returns (uint128 liquidityAdded, uint256 usdcUsed, uint256 tokensUsed);
}
