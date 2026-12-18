# Fee accounting

**Problem.** Fees arrive from two very different places — ERC-20 transfers from
curves, ERC-6909 claims minted by the hook — and must end up in three buckets
with different owners and different rules. A payout must never be able to drain
another bucket.

**Approach.** One singleton escrow, one accrual entrypoint, and a backing check
that runs before any bucket is credited.

```solidity
function accrueTradeFee(
  address token, address issuer, bool isMarket,
  uint256 creatorAmount, uint256 referralPoolAmount, uint256 platformAmount
) external override nonReentrant {
  // Only this factory's own curves and hook may report fees.
  if (isMarket) {
    if (msg.sender != factory.hook()) revert Unauthorized();
  } else {
    if (!factory.isCurve(msg.sender) || factory.curveOf(token) != msg.sender) revert Unauthorized();
  }
  if (token == address(0) || issuer == address(0) || factory.issuerOf(token) != issuer) {
    revert InvalidTokenIssuer();
  }

  // Refuse any accrual that is not already backed by USDC or ERC-6909 claims.
  uint256 incoming = creatorAmount + referralPoolAmount + platformAmount;
  if (totalBacking() < totalEscrowedObligations() + incoming) revert BackingShortfall();

  if (creatorAmount > 0) {
    creatorClaimable[issuer] += creatorAmount;
    tokenCreatorAccrued[token] += creatorAmount;
    totalCreatorClaimable += creatorAmount;
  }
  if (referralPoolAmount > 0) {
    referralPoolBalance += referralPoolAmount;
  }
  if (platformAmount > 0) {
    platformClaimable += platformAmount;
  }
  emit CreatorFeeAccrued(token, issuer, creatorAmount);
  emit FeeEscrowAccrued(token, issuer, isMarket, creatorAmount, referralPoolAmount, platformAmount);
}
```

Two properties come out of that shape:

- **The issuer is not caller-supplied.** It is read back from the factory, so a
  trade cannot accrue fees to an address that is not the registered issuer of the
  token.
- **Backing is checked before crediting.** `totalBacking()` is the USDC balance
  plus the ERC-6909 balance of the escrow, and `totalEscrowedObligations()` is the
  sum of the three buckets. An accrual that would make the escrow owe more than it
  holds reverts.

Payouts redeem claims lazily, which is what lets market fees be paid without the
escrow ever holding pool funds:

```solidity
function _transferUsdc(address to, uint256 amount) private {
  uint256 liquid = usdc.balanceOf(address(this));
  if (liquid < amount) {
    uint256 shortfall = amount - liquid;
    redeemingActive = true;
    manager.unlock(abi.encode(shortfall));   // burns claims, takes USDC
    redeemingActive = false;
  }
  if (!usdc.transfer(to, amount)) revert TransferFailed();
}
```

**Creator payouts are not pausable.** The guardian breaker sets `referralPaused`,
which is only read by `_consumeReferralVoucher`. `claimCreatorRewards` and the
creator half of `claimAll` never consult it.

**Verify on chain.**

```bash
npm run verify:rewards
npm run verify:settlement
```

The first checks that a claim was backed by the accrued balance and that the
escrow stayed solvent. The second checks that one trade's fee was split without
any share being counted twice.

_Source: Flix Protocol `FlixFeeEscrow`. MIT licensed, © Flix._
