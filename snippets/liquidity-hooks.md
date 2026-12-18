# Liquidity hooks

**Problem.** A Uni v4 pool charges the LP fee it is configured with, but Flix needs
0.95% to be split four ways after the swap, with one share staying inside the pool
as funding for permanent liquidity. The pool also has to distinguish a swap that
came through the protocol router from a direct one.

**Approach.** The hook sets the pool fee to zero, withholds the fee from the swap
itself in `beforeSwap`, and distributes it in `afterSwap` using ERC-6909 claims
instead of transfers.

```solidity
// beforeSwap: withhold 95 bps from an exact-input buy so the pool swap only
// sees the principal. The withheld amount is returned as a delta.
if (p.buying && p.exactInput) {
  uint256 maxPrincipal = absAmount * 10_000 / 10_095;
  if (maxPrincipal == 0) revert NonzeroPrincipal();
  p.withheldSpecified = absAmount - maxPrincipal;
} else if (!p.buying && !p.exactInput) {
  uint256 targetGross = FullMath.mulDivRoundingUp(absAmount, 10_000, 9_905);
  if (targetGross > uint256(uint128(type(int128).max))) revert SwapBounds();
  p.withheldSpecified = targetGross - absAmount;
}

pending = p;
return (IHooks.beforeSwap.selector, toBeforeSwapDelta(int128(int256(p.withheldSpecified)), 0), 0);
```

The caller identity is decided from the hook data, so a swap routed by
`FlixRouter` can settle on behalf of a user wallet while a direct swap settles for
its sender:

```solidity
if (data.length == 0) {
  p.wallet = sender;
} else {
  uint8 mode = uint8(uint256(bytes32(data[:32])));
  if (mode != HOOK_MODE_ROUTER_DIRECT) revert InvalidHookMode();
  if (sender != router || !p.exactInput) revert Unauthorized();
  (, address wallet, uint256 minOutput) = abi.decode(data, (uint8, address, uint256));
  if (wallet == address(0)) revert WalletRequired();
  p.wallet = wallet;
  p.minOutput = minOutput;
  p.authenticated = true;
}
```

`afterSwap` then splits the fee. Nothing leaves the pool manager: the escrow, the
hook and any refund recipient each receive ERC-6909 claims.

```solidity
if (escrowFee > 0) {
  manager.mint(address(escrow), usdcClaimId, escrowFee);
  escrow.accrueTradeFee(p.token, p.issuer, true, issuerAmount, referralPoolAmount, platformAmount);
}
if (lpRetention > 0) {
  manager.mint(address(this), usdcClaimId, lpRetention);
  lpCompoundingUsdc[a.poolId] += lpRetention;
}
```

**Why claims instead of transfers.** Using `manager.mint` keeps the caller's
balance delta exactly equal to the currency delta, so a router can settle a swap
with one `transferFrom` and one `settle()` and never needs a special case for
trades that had a fee. It also means the escrow can hold market fees without
being able to move pool funds.

**Verify on chain.** The `SettledTrade` event of the 100 USDC purchase reports
`principal = 99.058940`, `fee = 0.941060`, and the four shares. See
[usdc-settlement](../docs/usdc-settlement.md).

_Source: Flix Protocol `IssuanceHook`. MIT licensed, © Flix._
