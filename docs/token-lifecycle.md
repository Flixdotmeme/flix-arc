# Token lifecycle

One token, from launch to locked liquidity. Every step below happened on Arc
Testnet and is linked to its transaction.

![Token lifecycle](../assets/diagrams/token-lifecycle.svg)

## 1. Media commitment and issuance

A launch carries four pieces of identity:

| Field | Meaning |
| --- | --- |
| `operationId` | Client-side idempotency key; a repeated launch with the same inputs returns the same token |
| `name`, `symbol` | Token identity, up to 128 and 32 bytes |
| `metadataHash` | Commitment to the off-chain token metadata |
| `mediaHash` | Commitment to the video this token belongs to |

The factory accepts a launch only when the media attestor signed an EIP-712
`MediaPermit` over exactly those fields plus a deadline. The attestor never
touches funds; it only asserts that the media and metadata payloads were
accepted. The result is a token whose issuer and media reference cannot be
changed later.

The optional first buy is funded in the same transaction, so a token never opens
with an empty curve.

> A media commitment is an attestation record, not a copyright claim, not a
> proof of originality, and not a hash of the video file itself.

## 2. Bonding curve

The curve is a constant product market maker over virtual reserves:

```
tokensOut = y * principal / (x + principal)
grossUsdc = (x * tokensIn) / (y + tokensIn)

x = VIRTUAL_USDC + reserve          VIRTUAL_USDC  = 4,800 USDC
y = VIRTUAL_TOKENS - SALE + inventory
```

| Constant | Value | Meaning |
| --- | --- | --- |
| `VIRTUAL_USDC` | 4,800 USDC | Seed for the price curve |
| `VIRTUAL_TOKENS` | 1,200,000,000 | Virtual token reserve |
| `SALE` | 720,000,000 | Supply offered on the curve |
| `LP_TOKENS` | 280,000,000 | Supply reserved for the pool |
| `targetPrincipal` | 7,200 USDC | Reserve the curve must raise to graduate |
| `BASE_FEE_BPS` | 95 | 0.95% trade fee |
| Anti-sniper window | 10 s | Buy fee decays from 50% to 0.95%, issuer first buy exempt |

`targetPrincipal` is not configured independently: it is derived from
`virtualUsdc * SALE / (VIRTUAL_TOKENS - SALE)`, which keeps the price continuous
across graduation.

## 3. Graduation

When the last curve token is sold, the curve closes in the same transaction:

1. The excess buy budget is refunded to the buyer.
2. `available = reserve - graduationFee` becomes the pool's USDC side.
3. The sqrt price that matches the closing curve price is computed, and the
   full-range liquidity implied by `available` and `LP_TOKENS` is seeded.
4. `LP_TOKENS` and any USDC dust are returned to the curve, `graduationFee` goes
   to the escrow, and the pool id is emitted.

The observed transaction closed at a reserve of `7,200.000002 USDC`, seeded
`7,000.000002 USDC` with `279,999,999.999999999867638889` tokens, and moved
`200.000000 USDC` to the escrow. The two sides add up exactly; the two-base-unit
overshoot comes from the integer rounding of the final buy.

## 4. Market trading

From that block on, the router sends the token to the Uniswap v4 pool instead of
the curve. The pool key is fixed and checkable:

```
currency0 = USDC           (lower address)
currency1 = token
fee       = 0              the hook charges the 0.95% itself
tickSpacing = 60
hooks     = IssuanceHook
poolId    = keccak256(abi.encode(poolKey))
```

Setting `fee = 0` and taking the fee in the hook is what allows the same 0.95% to
be split four ways after the swap, with 20 bps minted back to the hook as
liquidity funding.

## 5. Fees, rewards and liquidity

- 30 bps of every trade principal accrues to the issuer in the escrow.
- 35 bps is reserved for referral payouts.
- 20 bps of market trades is retained by the hook for liquidity compounding.
- The remainder is the platform share.

After the walkthrough trades, the issuer claimed `122.888087 USDC`, and the hook
later compounded `67.532521 USDC` of retained fees into additional locked
liquidity.

See [usdc-settlement](usdc-settlement.md), [rewards](rewards.md) and
[liquidity](liquidity.md) for the exact rules.

## Reading the lifecycle from the SDK

```ts
const token = await flix.getToken(address);      // issuer, curve, commitments, phase
const curve = await flix.getCurveState(address); // reserve, inventory, progress
const pool  = await flix.getMarketPool(address); // pool key, id, locked liquidity
```
