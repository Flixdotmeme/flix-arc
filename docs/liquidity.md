# Liquidity and compounding

20 bps of every market trade is retained by the hook as USDC. Once enough has
accumulated, anyone can turn it into more permanently locked liquidity. The
process is permissionless but gated, and it is **not** automatic: it needs an
external trigger.

![Liquidity compounding](../assets/diagrams/liquidity-compounding.svg)

## Accounting model

The hook never moves USDC out of the pool manager. Market fees arrive as ERC-6909
claims on the USDC currency, and compounding burns claims against the pool:

| Storage | Meaning |
| --- | --- |
| `lpCompoundingUsdc[poolId]` | retained USDC not yet deployed |
| `lpCompoundingToken[poolId]` | residual tokens held for the next round |
| `initialPoolLiquidity[poolId]` | liquidity seeded by the curve |
| `compoundedLiquidity[poolId]` | liquidity added by compounding |
| `totalLockedLiquidity(poolId)` | the sum, used as the protocol's locked depth |

## Gates

`compoundPoolLiquidity(key, minLiquidityOut)` reverts unless all of the following
hold:

| Gate | Value | Why |
| --- | --- | --- |
| Threshold | `lpCompoundingUsdc >= 50 USDC` | avoids dust-sized positions |
| Per-call cap | `500 USDC` | bounds the price impact of one round |
| TWAP window | `>= 300 s` since seeding | a 5-minute sqrt-price TWAP must exist |
| Drift band | `<= 1%` from the TWAP | blocks same-block manipulation |
| Tick band | inside the full range, away from the edges | keeps the position valid |
| Liquidity floor | `>= 95%` of the fair full-range liquidity | protects against a bad fill |

The internal swap that converts half the budget into tokens is bounded the same
way: it must receive at least 95% of the fair token amount.

## The observed round

| Quantity | Value |
| --- | ---: |
| Retained USDC before | `67.532522 USDC` |
| Consumed by this round | `67.532521 USDC` |
| Swapped USDC to tokens | `33.766261 USDC` |
| USDC added to the position | `33.766260 USDC` |
| Tokens added to the position | `16,635,242.862621745621791683` |
| Liquidity added | `23,700,420,580,315,860` units |
| Retained USDC after | `0.000001 USDC` |

The numbers have to balance, and they do:
`33.766261 + 33.766260 = 67.532521`. One base unit is left behind by integer
division; it stays in the budget for the next round.

```bash
npm run verify:compounding
```

The command checks the budget delta, the internal swap amount, the liquidity
position, the TWAP window that elapsed since graduation, and that the hook's
`compoundedLiquidity` now reports the added liquidity. It fails if any of them
disagrees, including if a transaction tried to count the same USDC twice.

## Why this is not "automatic"

Compounding needs a caller. Nothing in the protocol schedules it, and no keeper
is part of the protocol. A deployment can run a keeper, and the live product
does, but that is an operational choice outside the contracts. The honest
description is: **permissionless and threshold-gated, with an external trigger**.
