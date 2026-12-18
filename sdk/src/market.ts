/**
 * The Uniswap v4 market that every graduated token trades in.
 *
 * The pool is created by the curve at graduation with the protocol hook
 * attached, the USDC/token pair sorted by address, fee 0 and tick spacing 60.
 * The pool id is derived from the pool key, so it can be recomputed and checked
 * against the value the router reports.
 */
import type { Address, Hex, PublicClient } from 'viem';
import { encodeAbiParameters, keccak256, parseAbiParameters } from 'viem';
import { flixRouterAbi, issuanceHookAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';
import { FlixError } from './errors.ts';

export interface PoolKey {
  readonly currency0: Address;
  readonly currency1: Address;
  readonly fee: number;
  readonly tickSpacing: number;
  readonly hooks: Address;
}

export interface MarketPool {
  readonly token: Address;
  readonly curve: Address;
  readonly issuer: Address;
  readonly poolKey: PoolKey;
  readonly poolId: Hex;
  /** Pool id recomputed from the pool key by the SDK. */
  readonly derivedPoolId: Hex;
  readonly poolIdMatches: boolean;
  readonly usdcFirst: boolean;
  /** Current pool sqrt price from the router. */
  readonly sqrtPriceX96: bigint;
  readonly spotPriceX18: bigint;
  readonly initialLiquidity: bigint;
  readonly compoundedLiquidity: bigint;
  readonly totalLockedLiquidity: bigint;
  readonly seeded: boolean;
}

/** Uniswap v4 pool id: keccak256 of the ABI encoded pool key. */
export function derivePoolId(key: PoolKey): Hex {
  return keccak256(
    encodeAbiParameters(parseAbiParameters('address,address,uint24,int24,address'), [
      key.currency0,
      key.currency1,
      key.fee,
      key.tickSpacing,
      key.hooks,
    ]),
  );
}

const Q192 = 2n ** 192n;
const PRICE_SCALE = 10n ** 30n;

/**
 * Convert a Uniswap v4 sqrt price into USDC per whole token, scaled by 1e18.
 *
 * Pool prices are ratios of raw balances: USDC has 6 decimals and project
 * tokens have 18, so the decimal adjustment is 1e12 on top of the 1e18 display
 * scale. This mirrors the router's `spotPriceX18` convention so both phases can
 * be compared directly.
 */
export function usdcPerTokenX18(sqrtPriceX96: bigint, usdcFirst: boolean): bigint {
  if (sqrtPriceX96 === 0n) return 0n;
  if (usdcFirst) return (PRICE_SCALE * Q192) / (sqrtPriceX96 * sqrtPriceX96);
  return (sqrtPriceX96 * sqrtPriceX96 * PRICE_SCALE) / Q192;
}

export async function readMarketPool(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
): Promise<MarketPool> {
  let identity: readonly [PoolKey, Hex, Address, Address];
  try {
    identity = (await client.readContract({
      address: deployment.router,
      abi: flixRouterAbi,
      functionName: 'poolIdentity',
      args: [token],
    })) as unknown as readonly [PoolKey, Hex, Address, Address];
  } catch (error) {
    throw new FlixError('not_graduated', `Token ${token} has not graduated to a Uniswap v4 pool`, {
      token,
      cause: error instanceof Error ? error.message : String(error),
    });
  }

  const [key, routerPoolId, curve, issuer] = identity;
  const derivedPoolId = derivePoolId(key);
  const sqrtPriceX96 = await client.readContract({
    address: deployment.router,
    abi: flixRouterAbi,
    functionName: 'spotPrice',
    args: [token],
  });
  const [seeded, initialLiquidity, compoundedLiquidity, totalLockedLiquidity] = await Promise.all([
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'poolSeeded', args: [routerPoolId] }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'initialPoolLiquidity', args: [routerPoolId] }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'compoundedLiquidity', args: [routerPoolId] }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'totalLockedLiquidity', args: [routerPoolId] }),
  ]);

  const usdcFirst = key.currency0.toLowerCase() === deployment.usdc.toLowerCase();
  const priceX18 = usdcPerTokenX18(sqrtPriceX96, usdcFirst);

  return {
    token,
    curve,
    issuer,
    poolKey: key,
    poolId: routerPoolId,
    derivedPoolId,
    poolIdMatches: derivedPoolId.toLowerCase() === routerPoolId.toLowerCase(),
    usdcFirst,
    sqrtPriceX96,
    spotPriceX18: priceX18,
    initialLiquidity,
    compoundedLiquidity,
    totalLockedLiquidity,
    seeded,
  };
}

export interface PoolDepth {
  readonly token: Address;
  readonly poolId: Hex;
  /** USDC held on the USDC side of the active range, in 6-decimal base units. */
  readonly usdcDepth: bigint;
  readonly sqrtPriceX96: bigint;
  readonly totalLockedLiquidity: bigint;
  /** USDC budget used for the depth probe, in 6-decimal base units. */
  readonly probeBudget: bigint;
}

/**
 * Read the USDC depth available on the USDC side of the pool.
 *
 * The depth figure is produced by the router's price-impact quote for a 1 USDC
 * probe, which computes it from pool liquidity and the current sqrt price.
 * Nothing is broadcast: the probe is a read-only simulated call.
 */
export async function readPoolDepth(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
  wallet: Address,
  probeBudget = 1_000_000n,
): Promise<PoolDepth> {
  const pool = await readMarketPool(client, deployment, token);
  // The impact quote is a non-view function that returns its result through a
  // simulated call, so it is read with `simulateContract` rather than `readContract`.
  const simulated = await client.simulateContract({
    address: deployment.router,
    abi: flixRouterAbi,
    functionName: 'quoteBuyWithImpact',
    args: [token, wallet, probeBudget],
  });
  const quote = simulated.result;
  return {
    token,
    poolId: pool.poolId,
    usdcDepth: quote.poolUsdcLiquidity,
    sqrtPriceX96: pool.sqrtPriceX96,
    totalLockedLiquidity: pool.totalLockedLiquidity,
    probeBudget,
  };
}
