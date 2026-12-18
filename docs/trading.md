# Trading

The router is phase-agnostic: the same `buy` / `sell` call works before and after
graduation, and the same quote functions return a result for either market.

## Quotes are simulated calls

`quoteBuy`, `quoteSell`, `quoteBuyWithImpact` and `quoteSellWithImpact` are not
`view` functions. They run the swap inside a PoolManager unlock and return the
result, which means they must be executed as a call and cannot be read from
storage. In practice:

```ts
const quote = await flix.quoteBuyWithImpact(token, 100_000_000n);
```

Under the hood that is one `eth_call`. Nothing is signed, nothing is broadcast,
and the simulated state is discarded.

## Quote fields

| Field | Meaning |
| --- | --- |
| `isMarket` | `false` on the curve, `true` in the pool |
| `amountIn` | what the wallet pays (buy) or sells (sell) |
| `principal` | the part of the trade that moves through the market |
| `fee` | 0.95% of principal, rounded up |
| `refund` | USDC returned when a curve buy is capped by remaining inventory |
| `amountOut` | tokens received (buy) or USDC received (sell) |
| `spotPriceX18` | USDC per whole token before the trade, scaled by 1e18 |
| `executionPriceX18` | price actually realised by this trade |
| `postPriceX18` | price after the trade |
| `priceImpactBps` | difference between spot and execution price |
| `poolUsdcLiquidity` | USDC on the USDC side of the active range |
| `sniperWindowEndsAt` | when the anti-sniper surcharge reaches the base fee (curve only) |

Prices use the router's convention: USDC base units per whole token, scaled by
`1e18`. A value of `2029802647315` therefore means `0.000002029802647315` USDC per
token.

## Curve buys can be capped

A buy large enough to empty the curve is reduced to exactly the remaining
inventory, and the unspent budget is refunded in the same transaction. This is
how the walkthrough graduated: a 7,320 USDC buy paid `7,196.434451` principal plus
`68.366128` fee and refunded `55.199421 USDC`.

Quoting a capped buy returns the capped amounts and a non-zero `refund`, so a
front end can show the real cost before the user signs.

## Anti-sniper protection

The buy fee starts at 50% and decays linearly to 0.95% over the first 10 seconds
of a token's life. The issuer's first buy and all sells use the base fee. The
current fee is always readable:

```ts
const curve = await flix.getCurveState(token);
curve.currentBuyFeeBps;  // 95 once the window has elapsed
```

## Slippage limits

Every trade entrypoint takes a minimum output. The hook enforces it inside the
swap, so an unfavourable fill reverts instead of partially filling:
`MinimumOutput` for tokens out (buy) or USDC out (sell), `InvalidAmount` for zero
amounts, and `DeadlineExpired` for stale quotes.

## Sell paths

Selling is the part of the flow with a real authorisation decision, so it has its
own page: [approvals](approvals.md).
