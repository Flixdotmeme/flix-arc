// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @title Flix Protocol shared types and factory interface
/// @notice Public interface of the Flix issuance factory as deployed on Arc Testnet.
/// @dev `PoolKey` mirrors the Uniswap v4 struct field for field. `address` and
/// `Currency` / `IHooks` encode identically, so this declaration is ABI
/// compatible with v4-core without pulling the dependency in.
struct PoolKey {
  address currency0;
  address currency1;
  uint24 fee;
  int24 tickSpacing;
  address hooks;
}

/// @notice One Flix deployment: issues tokens, owns the curve templates and
/// binds every token to exactly one curve and one issuer.
interface IIssuanceFactory {
  /// @notice Emitted for every launch, whether or not a first buy is attached.
  event Issued(
    bytes32 indexed operationId,
    address indexed issuer,
    address indexed token,
    bytes32 metadataHash,
    bytes32 mediaHash
  );

  /// @notice Emitted when an issuer rotates the metadata commitment of a token.
  event TokenMetadataUpdated(address indexed token, address indexed issuer, bytes32 metadataHash);

  /// @notice The USDC ERC-20 every trade is denominated in.
  function usdc() external view returns (address);

  /// @notice The Uniswap v4 PoolManager all graduated pools live in.
  function manager() external view returns (address);

  /// @notice The shared trading router.
  function router() external view returns (address);

  /// @notice The Uniswap v4 hook attached to every graduated pool.
  function hook() external view returns (address);

  /// @notice The shared USDC fee escrow.
  function escrow() external view returns (address);

  /// @notice Virtual USDC reserve that seeds the curve price, in USDC base units.
  function virtualUsdc() external view returns (uint256);

  /// @notice USDC principal the curve must raise before it graduates.
  function targetPrincipal() external view returns (uint256);

  /// @notice USDC moved to the platform escrow at graduation.
  function graduationFee() external view returns (uint256);

  /// @notice Length of the anti-sniper buy-fee decay window, in seconds.
  function sniperWindowSeconds() external view returns (uint32);

  /// @notice Buy fee ceiling applied at launch, in basis points.
  function maxSniperFeeBps() external view returns (uint16);

  /// @notice Base URI used to build the on-chain `contractURI()` of a token.
  function metadataBaseUri() external view returns (string memory);

  /// @notice True while new launches are paused.
  function launchPaused() external view returns (bool);

  /// @notice Issuer bound to a token at launch. Never changes.
  function issuerOf(address token) external view returns (address);

  /// @notice Curve bound to a token. Zero for tokens this factory did not issue.
  function curveOf(address token) external view returns (address);

  /// @notice True when `curve` is a curve deployed by this factory.
  function isCurve(address curve) external view returns (bool);

  /// @notice On-chain metadata commitment of a token.
  function metadataHash(address token) external view returns (bytes32);

  /// @notice On-chain media commitment of a token.
  function mediaHash(address token) external view returns (bytes32);

  /// @notice Idempotency record of an issuance operation.
  function launches(address issuer, bytes32 operationId) external view returns (address token, bytes32 inputHash);

  /// @notice Quote a first buy at the base fee, before any trade happened.
  function quoteFirstBuy(uint256 budget)
    external
    view
    returns (uint256 principal, uint256 fee, uint256 tokens, uint256 refund);

  /// @notice EIP-712 digest the media attestor signs to authorise a launch.
  function permitDigest(
    address issuer,
    bytes32 operationId,
    string calldata name,
    string calldata symbol,
    bytes32 metadata,
    bytes32 media,
    uint256 deadline
  ) external view returns (bytes32);
}
