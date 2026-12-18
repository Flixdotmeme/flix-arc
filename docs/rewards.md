# Issuer rewards

30 bps of every trade principal accrues to the token's issuer. The balance lives
in a shared escrow, is claimable at any time, and cannot be paused.

## Accounting

```
creatorClaimable[issuer]  += principal * 30 / 10_000     per trade
tokenCreatorAccrued[token]+= principal * 30 / 10_000     per trade
totalCreatorClaimable     += principal * 30 / 10_000     per trade
```

Three buckets are tracked separately, because they have different owners and
different rules:

| Bucket | Owner | Can be paused |
| --- | --- | --- |
| `creatorClaimable` | token issuers | no |
| `referralPoolBalance` | referred wallets, against a signed cumulative voucher | yes, by a guardian circuit breaker |
| `platformClaimable` | the platform treasury, including graduation fees | no |

The referral breaker exists so that a suspected voucher problem can be stopped
without touching creator earnings. `claimCreatorRewards` and the creator half of
`claimAll` keep working while `referralPaused` is true.

## Solvency invariant

The escrow refuses any accrual it cannot back:

```
totalBacking() >= totalEscrowedObligations() + incoming
```

`totalBacking` counts both shapes the money can take: the USDC ERC-20 balance
plus the escrow's ERC-6909 claims inside the pool manager. `totalObligations`
is the sum of the three buckets. Payouts redeem claims lazily when the liquid
balance is short, so a claim is always paid from backed funds.

```ts
const summary = await flix.getEscrowSummary();
summary.funded; // totalBacking >= totalObligations
```

## The observed claim

| Quantity | Value |
| --- | ---: |
| Claimable before, block `77,715,676` | `122.888087 USDC` |
| Claimed | `122.888087 USDC` |
| Claimable after | `0.000000 USDC` |
| Referral component | `0.000000 USDC` |
| Recipient | the issuer wallet |

`122.888087 USDC` is the balance the issuer had accumulated across all of its
trades by that block. It is not the fee of a single 100 USDC purchase — the
individual splits for that purchase are `0.297176 USDC` to the issuer. Lifetime
accrual for the token is slightly higher (`122.904134 USDC`) because fees kept
accruing for other trades after the claim.

```bash
npm run verify:rewards
```

The command checks the claim event, the recipient, the payout transfer, the
balance before and after at historical blocks, the total obligations, and the
current solvency of the escrow.

## Referral payouts

Referral rewards are attributed off chain and paid against an EIP-712 voucher
that carries a cumulative total per wallet. The escrow only pays the difference
against what that wallet already claimed, so a replayed voucher cannot pay twice.
Vouchers expire, and the payout is capped by the referral pool balance.

This repository does not include the attribution system. It reads the escrow
state, so the referral pool balance and per-wallet claimed totals are public, but
the attribution rules that produce a voucher are not part of the public protocol.
