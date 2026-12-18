# Liquidity graduation

Graduation is the moment a curve becomes a market. It happens inside the trade
that sells the last curve token, not in a follow-up transaction, so a token is
never between markets.

## The closing arithmetic

```
available = reserve - graduationFee
amount0   = available          (USDC, full range)
amount1   = LP_TOKENS         (token, full range)
sqrtPriceX96 = sqrt( (VIRTUAL_USDC + reserve) / (VIRTUAL_TOKENS - SALE) )
liquidity = min( L(amount0), L(amount1) )
```

The observed graduation:

| Quantity | Value |
| --- | ---: |
| Reserve when the curve emptied | `7,200.000002 USDC` |
| USDC seeded into the pool | `7,000.000002 USDC` |
| Graduation fee to the escrow | `200.000000 USDC` |
| Tokens seeded | `279,999,999.999999999867638889` |
| Token dust returned to the curve | `0.000000000132361111` |
| Liquidity units | `1,400,000,000,116,666,666` |
| Pool id | `0x7a77420d…d4777e03` |

`7,000.000002 + 200.000000 = 7,200.000002`. The two-base-unit overshoot over the
7,200 USDC target is the integer rounding of the capped closing buy, and the
graduation fee is not taken from anyone's budget: it comes out of the reserve
that the curve holds.

## The pool the curve creates

| Field | Value |
| --- | --- |
| `currency0` | USDC (`0x3600…0000`, lower address) |
| `currency1` | the project token |
| `fee` | `0` |
| `tickSpacing` | `60` |
| `hooks` | the `IssuanceHook` of the deployment |
| range | full range (`-887220` to `887220`) |

The initial sqrt price sits at the closing curve price, so a buyer who was
watching the curve sees no jump at graduation. `getMarketPool(token)` returns the
pool key, the pool id the router reports, and the pool id the SDK derives from
that key. They must match:

```bash
npm run verify:lifecycle
```

## Liquidity is locked from the first block

The hook owns the liquidity position, not the curve and not the issuer:

- `beforeAddLiquidity` requires the pool to be graduated.
- `beforeRemoveLiquidity` reverts when the caller is the curve, so the initial
  position can never be pulled back.
- `poolSeeded[poolId]` and `initialPoolLiquidity[poolId]` record the seed, and
  `compoundedLiquidity[poolId]` records everything added later.
  `totalLockedLiquidity(poolId)` is their sum and is what the SDK reports as the
  protocol's own liquidity.

Anyone may add liquidity to the pool after graduation. `totalLockedLiquidity`
deliberately counts only what the protocol itself locked, so third-party
liquidity is never presented as protocol depth.

## The pool block on transfers

Before graduation, a project token cannot be transferred to the pool manager. A
`transfer`/`transferFrom` to the pool manager reverts with `ShadowPoolBlocked`
until the curve reports `graduated`. This prevents a parallel pool from being
seeded with pre-graduation supply while the curve is still running.

## What the router checks before a market swap

`poolIdentity(token)` is the single source of market truth. Before routing a
swap it verifies that:

1. the token is registered to a curve of this deployment,
2. the curve is graduated,
3. the pool key is USDC against this token, with this hook, and `fee == 0`,
4. the pool has a non-zero sqrt price.

A token that fails any of these is rejected, never routed.
