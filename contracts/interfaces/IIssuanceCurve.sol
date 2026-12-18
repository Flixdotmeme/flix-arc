// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {PoolKey} from "./IIssuanceFactory.sol";

/// @title Flix bonding curve
/// @notice Public interface of a per-token bonding curve.
/// @dev The curve holds the USDC reserve and the unsold token inventory until it
/// graduates, then transfers both into the Uniswap v4 pool it creates.
interface IIssuanceCurve {
  /// @notice Emitted once, when the curve is initialised by the factory.
  event Launched(bytes32 indexed requestId, address indexed token, address indexed issuer);

  /// @notice Emitted for every curve trade with the full fee split.
  event CurveTrade(
    address indexed wallet,
    bool buying,
    uint256 principal,
    uint256 fee,
    uint16 feeBps,
    uint256 tokenAmount,
    uint256 refund,
    uint256 issuerReward,
    uint256 referralPoolAmount,
    uint256 platformAmount,
    uint256 reserveAfter,
    uint256 inventoryAfter
  );

  /// @notice Emitted when the curve seeds its pool and closes.
  event Graduated(
    bytes32 indexed poolId,
    address indexed token,
    uint160 sqrtPriceX96,
    uint128 liquidity,
    uint256 usdcSeeded,
    uint256 tokensSeeded,
    uint256 usdcDust,
    uint256 tokenDust,
    uint256 graduationFee
  );

  /// @notice The project token this curve sells.
  function token() external view returns (address);

  /// @notice The issuer bound at launch. Receives the creator fee share.
  function issuer() external view returns (address);

  /// @notice The factory that deployed this curve.
  function launchFactory() external view returns (address);

  /// @notice Total token supply offered on the curve.
  function SALE() external view returns (uint256);

  /// @notice Token supply reserved for the graduated pool.
  function LP_TOKENS() external view returns (uint256);

  /// @notice Virtual token reserve used by the constant product formula.
  function VIRTUAL_TOKENS() external view returns (uint256);

  /// @notice Virtual USDC reserve used by the constant product formula.
  function VIRTUAL_USDC() external view returns (uint256);

  /// @notice Base trade fee in basis points.
  function BASE_FEE_BPS() external view returns (uint16);

  /// @notice Unix timestamp of the launch.
  function launchedAt() external view returns (uint64);

  /// @notice Anti-sniper window length in seconds.
  function sniperWindowSeconds() external view returns (uint32);

  /// @notice Buy fee right now, including any decaying anti-sniper surcharge.
  function currentBuyFeeBps() external view returns (uint16);

  /// @notice USDC principal held by the curve.
  function reserve() external view returns (uint256);

  /// @notice Tokens still available on the curve.
  function inventory() external view returns (uint256);

  /// @notice False until the factory initialises the curve.
  function launched() external view returns (bool);

  /// @notice True once the curve has seeded its pool and closed.
  function graduated() external view returns (bool);

  /// @notice Pool key of the graduated Uniswap v4 pool.
  function poolKey() external view returns (PoolKey memory key);

  /// @notice Quote a buy at the effective fee for the current block.
  function quoteBuy(uint256 budget)
    external
    view
    returns (uint256 principal, uint256 fee, uint256 tokens, uint256 refund);

  /// @notice Quote a buy at an explicit fee, used by the router for simulation.
  function quoteBuyAtFee(uint256 budget, uint16 feeBps)
    external
    view
    returns (uint256 principal, uint256 fee, uint256 tokens, uint256 refund);

  /// @notice Quote a sell of `amount` tokens into USDC.
  function quoteSell(uint256 amount) external view returns (uint256 gross, uint256 fee, uint256 net);
}
