// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @title Flix fee escrow
/// @notice Single USDC escrow that holds every fee share the protocol owes.
/// @dev Market fees arrive as ERC-6909 claims inside the PoolManager, curve fees
/// as plain USDC transfers. `creatorClaimable` accrues on chain and is never
/// pausable; the referral circuit breaker only affects referral payouts.
interface IFlixFeeEscrow {
  /// @notice Creator fees accrued for a token's issuer on every trade.
  event CreatorFeeAccrued(address indexed token, address indexed issuer, uint256 amount);

  /// @notice Full fee accrual of one trade, split between the three escrow buckets.
  event FeeEscrowAccrued(
    address indexed token,
    address indexed issuer,
    bool isMarket,
    uint256 creatorAmount,
    uint256 referralPoolAmount,
    uint256 platformAmount
  );

  /// @notice Graduation fee moved to the platform bucket.
  event GraduationFeeAccrued(address indexed token, uint256 amount);

  /// @notice Any withdrawal from the escrow.
  event RewardClaimed(address indexed wallet, uint256 creatorAmount, uint256 referralAmount, uint256 totalAmount);

  /// @notice The factory that is allowed to report fee accruals.
  function factory() external view returns (address);

  /// @notice The Uniswap v4 PoolManager that holds ERC-6909 fee claims.
  function manager() external view returns (address);

  /// @notice The USDC ERC-20 the escrow pays out.
  function usdc() external view returns (address);

  /// @notice One unit of the USDC currency as an ERC-6909 claim id.
  function usdcClaimId() external view returns (uint256);

  /// @notice USDC withdrawable by the platform.
  function platformClaimable() external view returns (uint256);

  /// @notice USDC withdrawable right now by an issuer, in base units.
  function creatorClaimable(address issuer) external view returns (uint256);

  /// @notice Lifetime creator fees accrued for a token, in base units.
  function tokenCreatorAccrued(address token) external view returns (uint256);

  /// @notice Sum of all issuer balances.
  function totalCreatorClaimable() external view returns (uint256);

  /// @notice USDC reserved for referral payouts.
  function referralPoolBalance() external view returns (uint256);

  /// @notice Cumulative referral amount already paid to a wallet.
  function referralClaimed(address wallet) external view returns (uint256);

  /// @notice Sum of all referral payouts.
  function totalReferralClaimed() external view returns (uint256);

  /// @notice True while referral payouts are halted by the guardian breaker.
  /// @dev Creator payouts are not affected by this flag.
  function referralPaused() external view returns (bool);

  /// @notice USDC the escrow owes: creator, referral and platform buckets.
  function totalEscrowedObligations() external view returns (uint256);

  /// @notice USDC the escrow actually holds, including ERC-6909 claims.
  function totalBacking() external view returns (uint256);

  /// @notice EIP-712 domain used for referral vouchers.
  function DOMAIN_SEPARATOR() external view returns (bytes32);

  /// @notice Digest the voucher signer signs for a cumulative referral payout.
  function voucherDigest(address wallet, uint256 cumulativeTotal, uint256 deadline) external view returns (bytes32);
}
