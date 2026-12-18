# Bonding curve quoting

**Problem.** A buy specifies a budget, but the curve prices principal. The
protocol needs one function that turns a wallet budget into principal, fee,
tokens and refund, with integers only and no rounding surprises.

**Approach.** The fee is solved first so that `principal + fee` never exceeds the
budget, then the constant product formula is applied to principal. When the buy
would empty the inventory, the token amount is capped and the principal is
recomputed backwards, which is what produces the refund.

```solidity
function quoteBuyAtFee(uint256 budget, uint16 feeBps) public view returns (BuyQuote memory q) {
  if (!launched || graduated || budget > type(uint128).max || feeBps < BASE_FEE_BPS || feeBps > 8000) {
    revert InvalidTradeState();
  }
  uint256 x = VIRTUAL_USDC + reserve;
  uint256 y = VIRTUAL_TOKENS - SALE + inventory;

  q.principal = FullMath.mulDiv(budget, 10_000, 10_000 + uint256(feeBps));
  q.tokens    = FullMath.mulDiv(y, q.principal, x + q.principal);
  if (q.tokens >= inventory) {                       // buy larger than the curve
    q.tokens    = inventory;
    q.principal = FullMath.mulDivRoundingUp(x, inventory, y - inventory);
  }
  q.fee    = FullMath.mulDivRoundingUp(q.principal, feeBps, 10_000);
  q.refund = budget - q.principal - q.fee;
}
```

The sell side is symmetric and needs no refund, because the seller specifies an
exact token amount:

```solidity
function quoteSell(uint256 amount) public view returns (uint256 gross, uint256 fee, uint256 net) {
  if (!launched || graduated || amount == 0 || amount > SALE - inventory) revert InvalidTradeState();
  gross = FullMath.mulDiv(VIRTUAL_USDC + reserve, amount, VIRTUAL_TOKENS - SALE + inventory + amount);
  fee   = FullMath.mulDivRoundingUp(gross, BASE_FEE_BPS, 10_000);
  net   = gross - fee;
}
```

**Worked example.** On a fresh curve, a 100 USDC budget at the base fee gives
`principal = 99.0589 USDC`, `fee = 0.9411 USDC`, and a refund of zero because the
inventory is far from exhausted. The same function returns a non-zero refund for
the buy that graduates a curve, which is why the graduation transaction refunded
`55.199421 USDC` instead of keeping the excess budget.

**Fee independence.** `quoteBuyAtFee` takes the fee as a parameter so the router
can quote with the effective fee (including the decaying anti-sniper surcharge)
while the curve itself always settles at `currentBuyFeeBps()`.

**Verify on chain.**

```ts
const quote = await flix.quoteBuy(token, parseUsdc('100'));
// { amountIn, principal, fee, feeBps, refund, amountOut }
```

The SDK calls the router's quote entrypoint, which forwards to
`quoteBuyAtFee` with the block's effective fee.

_Source: Flix Protocol `HatchCurve`. MIT licensed, © Flix._
