// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

import {PoolKey} from "./IIssuanceFactory.sol";

/// @title Flix trading router
/// @notice Single entrypoint for issuance, curve trading and graduated market
/// trading, with one call that spans both phases.
/// @dev Every quote function is a simulated call: it executes the swap inside an
/// unlock and returns the result, so it must be read with `eth_call`.
interface IFlixRouter {
  /// @notice Emitted after every market swap.
  event MarketTrade(
    bytes32 indexed poolId,
    address indexed wallet,
    address indexed token,
    bool buying,
    uint256 amountIn,
    uint256 amountOut
  );

  /// @notice The issuance factory this router serves.
  function factory() external view returns (address);

  /// @notice The Uniswap v4 PoolManager.
  function manager() external view returns (address);

  /// @notice The USDC ERC-20 used as the quote asset.
  function usdc() external view returns (address);

  /// @notice ERC-6909 claim id that represents one unit of the USDC currency.
  function usdcClaimId() external view returns (uint256);

  /// @notice The Uniswap v4 hook attached to every Flix pool.
  function hook() external view returns (address);

  /// @notice The shared fee escrow.
  function escrow() external view returns (address);

  /// @notice True while swaps are paused for this deployment.
  function swapPaused() external view returns (bool);

  /// @notice Buy quote for both phases. Simulated call, never a transaction.
  function quoteBuy(address token, address wallet, uint256 budget)
    external
    returns (
      bool isMarket,
      uint256 amountIn,
      uint256 principal,
      uint256 fee,
      uint16 feeBps,
      uint256 refund,
      uint256 amountOut
    );

  /// @notice Sell quote for the same routing rules.
  function quoteSell(address token, address wallet, uint256 amount)
    external
    returns (
      bool isMarket,
      uint256 amountIn,
      uint256 principal,
      uint256 fee,
      uint16 feeBps,
      uint256 refund,
      uint256 amountOut
    );

  /// @notice Buy quote including spot, execution and post-trade price.
  function quoteBuyWithImpact(address token, address wallet, uint256 budget)
    external
    returns (
      bool isMarket,
      uint256 amountIn,
      uint256 principal,
      uint256 fee,
      uint16 feeBps,
      uint256 refund,
      uint256 amountOut,
      uint256 spotPriceX18,
      uint256 executionPriceX18,
      uint256 postPriceX18,
      uint16 priceImpactBps,
      uint256 poolUsdcLiquidity,
      uint64 sniperWindowEndsAt
    );

  /// @notice Sell quote including price impact.
  function quoteSellWithImpact(address token, address wallet, uint256 amount)
    external
    returns (
      bool isMarket,
      uint256 amountIn,
      uint256 principal,
      uint256 fee,
      uint16 feeBps,
      uint256 refund,
      uint256 amountOut,
      uint256 spotPriceX18,
      uint256 executionPriceX18,
      uint256 postPriceX18,
      uint16 priceImpactBps,
      uint256 poolUsdcLiquidity,
      uint64 sniperWindowEndsAt
    );

  /// @notice Pool key, pool id, curve and issuer of a graduated token.
  function poolIdentity(address token)
    external
    view
    returns (PoolKey memory key, bytes32 poolId, address curve, address issuer);

  /// @notice Current pool sqrt price of a graduated token.
  function spotPrice(address token) external view returns (uint160 sqrtPriceX96);

  /// @notice Buy on the curve or in the market, without a permit. Requires a
  /// standing USDC allowance for the router.
  function buy(address token, uint256 budget, uint256 minTokens, uint256 deadline) external returns (uint256);

  /// @notice Buy with a USDC EIP-2612 permit executed in the same transaction.
  function buyWithPermit(
    address token,
    uint256 budget,
    uint256 minTokens,
    uint256 deadline,
    uint256 usdcPermitValue,
    uint256 usdcPermitDeadline,
    uint8 v,
    bytes32 r,
    bytes32 s
  ) external returns (uint256);

  /// @notice Sell with a standing token allowance for the router.
  function sell(address token, uint256 amount, uint256 minUsdc, uint256 deadline) external returns (uint256);

  /// @notice Sell with an exact-amount EIP-2612 permit signed by the seller.
  /// @dev The permit value must equal the amount sold; the allowance is fully
  /// consumed by the transfer, so no standing approval is left behind.
  function sellWithPermit(
    address token,
    uint256 amount,
    uint256 minUsdc,
    uint256 deadline,
    uint256 permitValue,
    uint256 permitDeadline,
    bytes calldata permitSig
  ) external returns (uint256);
}
