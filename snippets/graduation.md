# Liquidity graduation

**Problem.** When a curve sells out, the token needs a real market immediately,
with a starting price that matches the price the last buyer paid, and with the
liquidity locked so it cannot be pulled.

**Approach.** The curve computes the pool price from its own closing reserves,
seeds a full-range position through the hook in the same transaction, and closes.

```solidity
function _graduate() private {
  uint256 finalReserve = reserve;
  if (graduated || inventory != 0 || finalReserve <= GRADUATION_FEE) revert InvalidTradeState();
  uint256 available = finalReserve - GRADUATION_FEE;
  PoolKey memory key = poolKey();
  bool usdcFirst = Currency.unwrap(key.currency0) == address(usdc);
  uint256 amount0 = usdcFirst ? available : LP_TOKENS;
  uint256 amount1 = usdcFirst ? LP_TOKENS : available;

  uint256 curveX = VIRTUAL_USDC + finalReserve;
  uint256 curveY = VIRTUAL_TOKENS - SALE;
  uint256 ratioNum = usdcFirst ? curveY : curveX;
  uint256 ratioDen = usdcFirst ? curveX : curveY;
  uint256 computedSqrtPrice = ... // sqrt(ratioNum / ratioDen) scaled by 2^96
  if (computedSqrtPrice <= LOWER_SQRT_PRICE_X96 || computedSqrtPrice >= UPPER_SQRT_PRICE_X96) {
    revert LiquidityRange();
  }
  initialSqrtPriceX96 = uint160(computedSqrtPrice);
```

Liquidity is then the smaller of the two single-sided amounts, so the position is
always backed by both sides of the pair:

```solidity
  uint256 l0 = FullMath.mulDiv(amount0,
    FullMath.mulDiv(initialSqrtPriceX96, UPPER_SQRT_PRICE_X96, Q96),
    UPPER_SQRT_PRICE_X96 - initialSqrtPriceX96);
  uint256 l1 = FullMath.mulDiv(amount1, Q96, initialSqrtPriceX96 - LOWER_SQRT_PRICE_X96);
  uint256 liquidity = l0 < l1 ? l0 : l1;
```

Finally the curve hands both sides to the hook, which owns the position, and
closes itself before moving the graduation fee:

```solidity
  reserve = 0;
  graduated = true;
  manager.initialize(key, initialSqrtPriceX96);
  IOfficialLiquiditySeeder(hookAddr).seedOfficialLiquidity(key, initialLiquidity, available, LP_TOKENS);
  escrow.accrueGraduationFee(address(hatchToken), GRADUATION_FEE);
```

**Why the price cannot jump.** The sqrt price is derived from the closing reserve,
not chosen by an operator, and the hook verifies that the pool it is asked to
seed belongs to a curve of this factory. The observed graduation seeded
`7,000.000002 USDC` and `279,999,999.999999999867638889` tokens, and the closing
reserve was exactly `7,200.000002 USDC` — the graduation fee plus the seed.

**Why `reserve = 0` before seeding matters.** The curve is marked closed before
any external call, so a re-entrant trade cannot reach a curve that is halfway
through graduation.

**Verify on chain.** Compare the `Graduated` and `OfficialLiquiditySeeded` events
of
[`0x598c0b04…e1ac`](https://explorer.testnet.arc.io/tx/0x598c0b0455b4c42e4c31489d221dcb5a6cd91f82f3431bf923928997a7d7e1ac)
with the curve state, and recompute the pool id from the pool key.

_Source: Flix Protocol `HatchCurve`. MIT licensed, © Flix._
