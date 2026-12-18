// SPDX-License-Identifier: MIT
pragma solidity 0.8.26;

/// @title Flix project token
/// @notice ERC-20 with EIP-2612 permit, ERC-1271 signature validation and an
/// on-chain metadata URI. Every token is issued with a zero default Router
/// allowance: selling requires an explicit permit or approval.
interface IHatchToken {
  event Transfer(address indexed from, address indexed to, uint256 amount);
  event Approval(address indexed owner, address indexed spender, uint256 amount);

  function name() external view returns (string memory);

  function symbol() external view returns (string memory);

  function decimals() external view returns (uint8);

  function totalSupply() external view returns (uint256);

  function balanceOf(address owner) external view returns (uint256);

  function allowance(address owner, address spender) external view returns (uint256);

  /// @notice EIP-2612 nonce of an owner, incremented by every permit.
  function nonces(address owner) external view returns (uint256);

  /// @notice EIP-712 domain separator, derived from the token name and chain id.
  function DOMAIN_SEPARATOR() external view returns (bytes32);

  /// @notice The curve bound to this token at launch.
  function curve() external view returns (address);

  /// @notice The factory that issued this token.
  function factory() external view returns (address);

  /// @notice The Uniswap v4 PoolManager used after graduation.
  function poolManager() external view returns (address);

  /// @notice Metadata URI of the token, built from the factory base URI.
  function contractURI() external view returns (string memory);

  /// @notice Sign an exact allowance with an EIP-2612 permit.
  /// @dev Tokens can only be transferred to the PoolManager after graduation,
  /// which keeps the pre-graduation supply out of any shadow pool.
  function permit(
    address owner,
    address spender,
    uint256 value,
    uint256 deadline,
    uint8 v,
    bytes32 r,
    bytes32 s
  ) external;

  /// @notice Permit with an opaque signature, so ERC-1271 smart wallets can sell
  /// without a separate approval transaction.
  function permitSignature(
    address owner,
    address spender,
    uint256 value,
    uint256 deadline,
    bytes calldata signature
  ) external;
}
