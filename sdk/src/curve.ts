/**
 * Bonding curve state for a project token, before and after graduation.
 *
 * The curve is a fixed-supply constant product market maker. `VIRTUAL_TOKENS`
 * and `VIRTUAL_USDC` seed the price, `SALE` tokens are offered on the curve and
 * `LP_TOKENS` are reserved for the Uniswap v4 pool that the curve creates when
 * the sale inventory reaches zero.
 */
import type { Address, PublicClient } from 'viem';
import { hatchCurveAbi } from './abis.ts';
import { BPS_DENOMINATOR } from './amounts.ts';

export interface CurveState {
  readonly curve: Address;
  readonly token: Address;
  readonly issuer: Address;
  readonly launchedAt: bigint;
  readonly graduated: boolean;
  /** USDC principal currently held by the curve, in 6-decimal base units. */
  readonly reserve: bigint;
  /** Tokens still available on the curve, in 18-decimal base units. */
  readonly inventory: bigint;
  readonly saleTokens: bigint;
  readonly lpTokens: bigint;
  readonly virtualUsdc: bigint;
  readonly virtualTokens: bigint;
  readonly targetPrincipal: bigint;
  readonly graduationFee: bigint;
  /** Current buy fee in basis points (the anti-sniper surcharge decays to the base fee). */
  readonly currentBuyFeeBps: number;
  readonly baseFeeBps: number;
  readonly sniperWindowSeconds: number;
  readonly maxSniperFeeBps: number;
  /** Tokens sold so far, in 18-decimal base units. */
  readonly tokensSold: bigint;
  /** Fraction of the graduation principal raised, in basis points (10000 once graduated). */
  readonly progressBps: number;
  /**
   * Curve spot price in USDC per whole token, scaled by 1e18.
   * Zero once graduated: the curve reserve is emptied into the pool, so read the
   * market price from `getMarketPool` instead.
   */
  readonly spotPriceX18: bigint;
  /** USDC side seeded into the pool at graduation (0 before graduation). */
  readonly lpUsdc: bigint;
  readonly lpTokensSeeded: bigint;
  readonly lpUsdcDust: bigint;
  readonly lpTokenDust: bigint;
  readonly initialSqrtPriceX96: bigint;
  readonly initialLiquidity: bigint;
}

export const PRICE_SCALE = 10n ** 30n;

/**
 * Curve spot price expressed as USDC base units per whole token, scaled by 1e18.
 * `x` is USDC (6 decimals) and `y` is the token (18 decimals), so the scale
 * factor is 1e6 * 1e18 / 1e18 * 1e18 = 1e30, matching the router's convention.
 */
export function curveSpotPriceX18(reserve: bigint, inventory: bigint, virtualUsdc: bigint, virtualTokens: bigint, sale: bigint): bigint {
  const x = virtualUsdc + reserve;
  const y = virtualTokens - sale + inventory;
  if (y === 0n) return 0n;
  return (x * PRICE_SCALE) / y;
}

export async function readCurveState(client: PublicClient, curve: Address): Promise<CurveState> {
  const [
    token,
    issuer,
    launchedAt,
    graduated,
    reserve,
    inventory,
    saleTokens,
    lpTokens,
    virtualUsdc,
    virtualTokens,
    targetPrincipal,
    graduationFee,
    currentBuyFeeBps,
    baseFeeBps,
    sniperWindowSeconds,
    maxSniperFeeBps,
    lpUsdc,
    lpTokensSeeded,
    lpUsdcDust,
    lpTokenDust,
    initialSqrtPriceX96,
    initialLiquidity,
  ] = await Promise.all([
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'token' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'issuer' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'launchedAt' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'graduated' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'reserve' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'inventory' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'SALE' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'LP_TOKENS' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'VIRTUAL_USDC' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'VIRTUAL_TOKENS' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'targetPrincipal' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'graduationFee' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'currentBuyFeeBps' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'BASE_FEE_BPS' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'sniperWindowSeconds' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'maxSniperFeeBps' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'lpUsdc' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'lpTokens' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'lpUsdcDust' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'lpTokenDust' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'initialSqrtPriceX96' }),
    client.readContract({ address: curve, abi: hatchCurveAbi, functionName: 'initialLiquidity' }),
  ]);

  const tokensSold = saleTokens - inventory;
  const progressBps = graduated
    ? Number(BPS_DENOMINATOR)
    : targetPrincipal === 0n
      ? 0
      : Number((reserve * BPS_DENOMINATOR) / targetPrincipal);

  return {
    curve,
    token,
    issuer,
    launchedAt,
    graduated,
    reserve,
    inventory,
    saleTokens,
    lpTokens,
    virtualUsdc,
    virtualTokens,
    targetPrincipal,
    graduationFee,
    currentBuyFeeBps: Number(currentBuyFeeBps),
    baseFeeBps: Number(baseFeeBps),
    sniperWindowSeconds: Number(sniperWindowSeconds),
    maxSniperFeeBps: Number(maxSniperFeeBps),
    tokensSold,
    progressBps,
    spotPriceX18: graduated
      ? 0n
      : curveSpotPriceX18(reserve, inventory, virtualUsdc, virtualTokens, saleTokens),
    lpUsdc,
    lpTokensSeeded,
    lpUsdcDust,
    lpTokenDust,
    initialSqrtPriceX96,
    initialLiquidity,
  };
}
