/**
 * Read-only trade quotes.
 *
 * The router exposes both an amount quote and a price-impact quote. Neither is a
 * `view` function: they execute the pool swap inside a simulated call and revert
 * with the result, so the only way to read them is `eth_call`. viem's
 * `simulateContract` does exactly that and never broadcasts a transaction.
 */
import type { Address, PublicClient } from 'viem';
import { flixRouterAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';

/** Neutral address used when a quote does not specify a wallet. */
export const SIMULATION_WALLET: Address = '0x0000000000000000000000000000000000000001';

export interface TradeQuote {
  /** True when the token has graduated and the quote comes from the v4 pool. */
  readonly isMarket: boolean;
  /** Amount the wallet pays (buy) or sells (sell), in base units of that asset. */
  readonly amountIn: bigint;
  /** Trade principal before fees, in USDC base units. */
  readonly principal: bigint;
  readonly fee: bigint;
  readonly feeBps: number;
  /** USDC returned to the wallet when the curve accepts more than it needs. */
  readonly refund: bigint;
  /** Tokens received on a buy, or USDC received on a sell, in base units. */
  readonly amountOut: bigint;
}

export interface ImpactQuote extends TradeQuote {
  /** Spot price before the trade, USDC per whole token scaled by 1e18. */
  readonly spotPriceX18: bigint;
  readonly executionPriceX18: bigint;
  readonly postPriceX18: bigint;
  readonly priceImpactBps: number;
  /** USDC on the USDC side of the pool (0 while the token is on the curve). */
  readonly poolUsdcLiquidity: bigint;
  /** Unix timestamp when the anti-sniper surcharge reaches the base fee, 0 in market. */
  readonly sniperWindowEndsAt: bigint;
}

export interface QuoteOptions {
  /** Wallet used for the simulated call. Amounts do not depend on it. */
  readonly wallet?: Address;
}

export async function quoteBuy(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
  budget: bigint,
  options: QuoteOptions = {},
): Promise<TradeQuote> {
  const result = await client.simulateContract({
    address: deployment.router,
    abi: flixRouterAbi,
    functionName: 'quoteBuy',
    args: [token, options.wallet ?? SIMULATION_WALLET, budget],
  });
  const q = result.result;
  return {
    isMarket: q.isMarket,
    amountIn: q.amountIn,
    principal: q.principal,
    fee: q.fee,
    feeBps: Number(q.feeBps),
    refund: q.refund,
    amountOut: q.amountOut,
  };
}

export async function quoteSell(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
  amount: bigint,
  options: QuoteOptions = {},
): Promise<TradeQuote> {
  const result = await client.simulateContract({
    address: deployment.router,
    abi: flixRouterAbi,
    functionName: 'quoteSell',
    args: [token, options.wallet ?? SIMULATION_WALLET, amount],
  });
  const q = result.result;
  return {
    isMarket: q.isMarket,
    amountIn: q.amountIn,
    principal: q.principal,
    fee: q.fee,
    feeBps: Number(q.feeBps),
    refund: q.refund,
    amountOut: q.amountOut,
  };
}

export async function quoteBuyWithImpact(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
  budget: bigint,
  options: QuoteOptions = {},
): Promise<ImpactQuote> {
  const result = await client.simulateContract({
    address: deployment.router,
    abi: flixRouterAbi,
    functionName: 'quoteBuyWithImpact',
    args: [token, options.wallet ?? SIMULATION_WALLET, budget],
  });
  return toImpactQuote(result.result);
}

export async function quoteSellWithImpact(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
  amount: bigint,
  options: QuoteOptions = {},
): Promise<ImpactQuote> {
  const result = await client.simulateContract({
    address: deployment.router,
    abi: flixRouterAbi,
    functionName: 'quoteSellWithImpact',
    args: [token, options.wallet ?? SIMULATION_WALLET, amount],
  });
  return toImpactQuote(result.result);
}

interface RawImpactQuote {
  readonly isMarket: boolean;
  readonly amountIn: bigint;
  readonly principal: bigint;
  readonly fee: bigint;
  readonly feeBps: number;
  readonly refund: bigint;
  readonly amountOut: bigint;
  readonly spotPriceX18: bigint;
  readonly executionPriceX18: bigint;
  readonly postPriceX18: bigint;
  readonly priceImpactBps: number;
  readonly poolUsdcLiquidity: bigint;
  readonly sniperWindowEndsAt: bigint;
}

function toImpactQuote(raw: RawImpactQuote): ImpactQuote {
  return {
    isMarket: raw.isMarket,
    amountIn: raw.amountIn,
    principal: raw.principal,
    fee: raw.fee,
    feeBps: Number(raw.feeBps),
    refund: raw.refund,
    amountOut: raw.amountOut,
    spotPriceX18: raw.spotPriceX18,
    executionPriceX18: raw.executionPriceX18,
    postPriceX18: raw.postPriceX18,
    priceImpactBps: Number(raw.priceImpactBps),
    poolUsdcLiquidity: raw.poolUsdcLiquidity,
    sniperWindowEndsAt: raw.sniperWindowEndsAt,
  };
}
