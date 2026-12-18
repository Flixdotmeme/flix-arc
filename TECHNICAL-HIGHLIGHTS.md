# Technical highlights

Seven design decisions that shaped the Flix Protocol, each with the problem it
solves, the mechanism, the file to read, and the on-chain fact that proves it.
This is an index, not a substitute for the code: every snippet is quoted from the
deployed implementation and every number was read from Arc Testnet.

**Jump to:** [1 curve](#1-bonding-curve-that-cannot-overcharge) ·
[2 graduation](#2-graduation-inside-the-trade-that-empties-the-curve) ·
[3 hook fees](#3-a-zero-fee-pool-that-charges-095) ·
[4 claims](#4-fees-that-never-leave-the-pool-manager) ·
[5 permits](#5-approvals-that-expire-with-the-trade) ·
[6 escrow](#6-an-escrow-that-refuses-money-it-cannot-back) ·
[7 issuance](#7-issuance-that-survives-a-retry) ·
[8 compounding](#8-liquidity-that-only-grows) ·
[testing](#testing-posture)

---

## 1. Bonding curve that cannot overcharge

**Problem.** A buy specifies a budget, but the curve prices principal. Solving
the fee afterwards means the wallet can be charged more than it authorised, or a
capped buy can silently keep the excess.

**Mechanism.** The fee is solved first, then the constant product is applied to
principal. When the buy would empty the inventory, the token amount is capped and
principal is recomputed backwards, so the difference becomes a refund inside the
same transaction.

```
principal = budget * 10_000 / (10_000 + feeBps)
tokens    = y * principal / (x + principal)
if tokens >= inventory:  tokens = inventory
                         principal = ceil(x * inventory / (y - inventory))
fee       = ceil(principal * feeBps / 10_000)
refund    = budget - principal - fee
```

**Read:** [`snippets/bonding-curve.md`](snippets/bonding-curve.md)

**Proven by:** the graduating buy paid `7,196.434451` principal + `68.366128` fee and
**refunded `55.199421 USDC`** instead of keeping it —
[`0x598c0b04…`](https://explorer.testnet.arc.io/tx/0x598c0b0455b4c42e4c31489d221dcb5a6cd91f82f3431bf923928997a7d7e1ac).

---

## 2. Graduation inside the trade that empties the curve

**Problem.** If graduation were a second transaction, a token would have a window
with no market, and whoever calls second controls the seed price.

**Mechanism.** The closing trade refunds its excess, derives the pool price from
the curve's own closing reserves, computes full-range liquidity on both sides,
takes the smaller of the two, marks the curve closed **before** any external call,
hands both sides to the hook, and moves the graduation fee. All in one frame.

**Read:** [`snippets/graduation.md`](snippets/graduation.md) ·
[`docs/graduation.md`](docs/graduation.md)

**Proven by:** reserve `7,200.000002` = `7,000.000002` seeded + `200.000000` fee,
liquidity `1,400,000,000,116,666,666`, and `inventory == 0` afterwards.

---

## 3. A zero-fee pool that charges 0.95%

**Problem.** A Uni v4 pool charges one LP fee and pays it to whoever provided
liquidity. Flix needs 0.95% split four ways, with one share staying inside the pool
as *funding* for permanent liquidity — and it needs to know whether a swap came
from the protocol.

**Mechanism.** The pool is created with `fee = 0`. The hook withholds the fee from
the swap itself in `beforeSwap`, then distributes it in `afterSwap`: the issuer,
referral and platform shares are minted as ERC-6909 claims for the escrow, and the
20 bps liquidity share is minted to the hook. The router is authenticated through
hook data, so a direct swap settles for its sender and a routed swap settles for
the wallet.

**Read:** [`snippets/liquidity-hooks.md`](snippets/liquidity-hooks.md) ·
[`docs/usdc-settlement.md`](docs/usdc-settlement.md)

**Proven by:** `100.000000 USDC = 99.058940 principal + 0.941060 fee`, split
`0.198117 / 0.297176 / 0.346706 / 0.099061`.

---

## 4. Fees that never leave the pool manager

**Problem.** Moving USDC out of the PoolManager on every trade means two balance
systems to reconcile, and an escrow that physically holds other people's pool
funds.

**Mechanism.** Market fees stay inside the manager as ERC-6909 claims on the USDC
currency. The escrow holds claims, not tokens, and redeems lazily only when it
pays out. Curve fees are plain ERC-20 transfers. `totalBacking()` counts both
shapes, so solvency is one number.

**Read:** [`docs/usdc-settlement.md`](docs/usdc-settlement.md) ·
[`sdk/src/rewards.ts`](sdk/src/rewards.ts)

**Proven by:** `getEscrowSummary()` reports `usdcBalance + erc6909Claims ==
totalBacking >= totalObligations`; `npm run verify:rewards` asserts it.

---

## 5. Approvals that expire with the trade

**Problem.** An unlimited approval is a standing liability, and "revoke after
selling" is a habit nobody keeps.

**Mechanism.** Tokens are issued with a **zero** router allowance.
`sellWithPermit` validates an EIP-2612 permit for exactly the sold amount, then
performs the transfer, so the approval is fully consumed by the sale. Contract
wallets use the same flow through ERC-1271 with an opaque signature.
`buyWithPermit` does the same on the USDC side.

**Read:** [`snippets/exact-amount-permit.md`](snippets/exact-amount-permit.md) ·
[`docs/approvals.md`](docs/approvals.md)

**Proven by:** router allowance `0` at block `77,715,332`, `0` at `77,715,334`, and
a permit approval event for exactly `707,721,638.709660553946373422` tokens.

---

## 6. An escrow that refuses money it cannot back

**Problem.** Three buckets with different owners share one balance. A bug that
credits a bucket before the funds arrive becomes an unfunded liability.

**Mechanism.** `accrueTradeFee` checks the caller (only this factory's curves or
its hook), re-reads the issuer from the factory instead of trusting the argument,
and rejects any accrual where `totalBacking() < totalEscrowedObligations() +
incoming`. Creator payouts are never behind the referral circuit breaker.

**Read:** [`snippets/fee-accounting.md`](snippets/fee-accounting.md) ·
[`docs/rewards.md`](docs/rewards.md)

**Proven by:** the issuer withdrew `122.888087 USDC` with no admin transaction, and
the escrow's backing still covers its obligations.

---

## 7. Issuance that survives a retry

**Problem.** Launching is a wallet-signed request that can be retried by a user, a
relayer or a flaky client. A retry must not mint a second token, and must not be
reusable with different inputs.

**Mechanism.** Launches are keyed by `(issuer, operationId)` and store a hash of
every field that determines the token. Same inputs return the existing token;
different inputs revert. The launch itself is authorised by an EIP-712
`MediaPermit` from the media attestor that covers the issuer, the key, the name,
the symbol and both commitments.

**Read:** [`snippets/token-issuance.md`](snippets/token-issuance.md) ·
[`snippets/media-commitment.md`](snippets/media-commitment.md)

**Proven by:** `issuerOf`, `curveOf`, `metadataHash` and `mediaHash` on the factory
match the `Issued` event of the published launch.

---

## 8. Liquidity that only grows

**Problem.** Graduation liquidity must be unwithdrawable, and fees retained for
liquidity must actually become liquidity — not accumulate in a contract forever.

**Mechanism.** The hook owns the position. Removing liquidity as the curve
reverts, and transfers of a token to the pool manager are blocked until the curve
reports graduated. Retained fees compound through a permissionless call gated by a
50 USDC threshold, a 5-minute TWAP, a 1% drift band and a 95% liquidity floor.

**Read:** [`docs/liquidity.md`](docs/liquidity.md) ·
[`docs/graduation.md`](docs/graduation.md)

**Proven by:** `67.532521 USDC` consumed = `33.766261` swapped + `33.766260` into
the position, adding `23,700,420,580,315,860` liquidity units 585 seconds after
graduation.

---

## Testing posture

| Layer | Coverage |
| --- | --- |
| Unit and evidence tests | 68 tests: ABI/manifest consistency, receipt decoding, fee conservation, approval paths, lifecycle accounting |
| Live verification | 103 assertions against Arc Testnet, including historical state |
| Offline verification | 57 assertions from a committed evidence snapshot, 8 explicit `N/A` |
| CI | typecheck, build, tests, doc links, hygiene, offline verification; live verification on demand |

The tests are not decoration: they fail when a published number, an ABI file or a
manifest drifts from the chain. See
[`docs/verification.md`](docs/verification.md).
