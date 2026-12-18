# USDC settlement

Every trade has one total fee and one split. This page states the rules, then
recomputes the published 100 USDC purchase from its receipt.

![USDC flow for one 100 USDC purchase](../assets/diagrams/usdc-flow.svg)

## The rules

```
principal = amount the trade actually moves through the market
fee       = ceil(principal * 95 / 10_000)          (0.95%)

curve trade    fee -> issuer 30 bps + referral 35 bps + platform 30 bps
market trade   fee -> liquidity 20 bps + issuer 30 bps + referral 35 bps + platform 10 bps
```

Two details matter for reconciliation:

- Shares are always computed from **principal**, not from the fee, so a market
  trade's four shares and a curve trade's three shares both add up to the same
  0.95%.
- Curve trades have no liquidity share. The pool is funded from the graduation
  reserve instead, so on the curve the liquidity bps flows to the platform
  bucket.

## The published purchase

A wallet bought in the graduated pool with a single transaction that carried its
own USDC permit.

| Line | Amount | Where it went |
| --- | ---: | --- |
| Wallet paid | `100.000000 USDC` | — |
| Trading principal | `99.058940 USDC` | pool |
| Total fee | `0.941060 USDC` | split below |
| — permanent liquidity | `0.198117 USDC` | hook, ERC-6909 claim |
| — issuer | `0.297176 USDC` | escrow, creator bucket |
| — referral pool | `0.346706 USDC` | escrow, referral bucket |
| — platform | `0.099061 USDC` | escrow, platform bucket |

`99.058940 + 0.941060 = 100.000000`, and
`0.198117 + 0.297176 + 0.346706 + 0.099061 = 0.941060`.

## How the transaction reports it

One swap produces three events that describe the same money from different
angles. They must be reconciled, never added:

| Event | Emitted by | Reports |
| --- | --- | --- |
| `SettledTrade` | `IssuanceHook` | principal, fee, all four shares, wallet input and output |
| `MarketTrade` | `FlixRouter` | amount in and out of the wallet |
| `FeeEscrowAccrued` | `FlixFeeEscrow` | creator, referral and platform shares that reached the escrow |

`SettledTrade` is the source of truth for the split; `FeeEscrowAccrued` is used
only to cross-check it. Summing them would count the issuer, referral and
platform shares twice — `FeeEscrowAccrued` already describes part of the same
fee. The decoder in this repository enforces that:

```bash
npm run verify:settlement
```

The run fails if the four shares do not sum to the fee, if the wallet payment
does not equal principal plus fee, if the escrow accrual disagrees with the hook
settlement, or if escrowed fee plus retained liquidity does not equal the total
fee.

## Where the money physically sits

- **Curve:** USDC is a normal ERC-20 transfer from the curve to the escrow.
- **Market:** the hook mints ERC-6909 claims inside the pool manager. The escrow
  holds claims, not tokens, and redeems them lazily when it pays out.

`getEscrowSummary()` shows both: `usdcBalance` (curve fees and payouts in
transit) plus `erc6909Claims` (market fees still inside the pool manager) equals
`totalBacking`, which must be at least `totalObligations`.

## Precision

All amounts are integers in base units. `formatUsdcExact()` renders six decimals
so tables line up, and no published figure in this repository is rounded. Where
rounding exists in the protocol it is integer division in the contracts, and the
observed results in the walkthrough show it: the graduation reserve overshoots
the 7,200 USDC target by two base units because the closing buy is capped by the
remaining inventory.
