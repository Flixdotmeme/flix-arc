/**
 * Liquidity compounding.
 *
 * 20 bps of every market trade is retained by the hook as USDC. Once a pool has
 * accumulated at least `MIN_COMPOUND_USDC`, anyone may call
 * `compoundPoolLiquidity` to convert that balance into additional permanently
 * locked full-range liquidity. The call is permissionless but gated: it needs a
 * 5-minute TWAP, stays inside a 1% drift band, and enforces a minimum liquidity
 * output, so it is not a fully automatic process and needs an external trigger.
 */
import type { Address, Hex, PublicClient } from 'viem';
import { issuanceHookAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';
import { FlixError } from './errors.ts';
import { readMarketPool } from './market.ts';

export interface CompoundingState {
  readonly token: Address;
  readonly poolId: Hex;
  readonly seeded: boolean;
  /** USDC retained for compounding and not yet deployed, in 6-decimal base units. */
  readonly pendingUsdc: bigint;
  /** Residual tokens held by the hook for the next compounding round, in 18-decimal base units. */
  readonly pendingTokens: bigint;
  readonly minCompoundUsdc: bigint;
  readonly maxCompoundUsdcPerCall: bigint;
  readonly minTwapWindowSeconds: number;
  readonly initialLiquidity: bigint;
  readonly compoundedLiquidity: bigint;
  readonly totalLockedLiquidity: bigint;
  /** True when the pending balance already meets the protocol threshold. */
  readonly thresholdReached: boolean;
  /** USDC that the next compounding call can deploy. */
  readonly deployableUsdc: bigint;
}

export async function readCompoundingState(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
): Promise<CompoundingState> {
  let pool;
  try {
    pool = await readMarketPool(client, deployment, token);
  } catch (error) {
    if (error instanceof FlixError && error.code === 'not_graduated') {
      throw new FlixError('not_graduated', 'Liquidity compounding starts only after graduation', { token });
    }
    throw error;
  }

  const [pendingUsdc, pendingTokens, minCompoundUsdc, maxCompoundUsdcPerCall, minTwapWindowSeconds] =
    await Promise.all([
      client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'lpCompoundingUsdc', args: [pool.poolId] }),
      client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'lpCompoundingToken', args: [pool.poolId] }),
      client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MIN_COMPOUND_USDC' }),
      client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MAX_COMPOUND_USDC_PER_CALL' }),
      client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MIN_TWAP_WINDOW' }),
    ]);

  const thresholdReached = pendingUsdc >= minCompoundUsdc;
  return {
    token,
    poolId: pool.poolId,
    seeded: pool.seeded,
    pendingUsdc,
    pendingTokens,
    minCompoundUsdc,
    maxCompoundUsdcPerCall,
    minTwapWindowSeconds: Number(minTwapWindowSeconds),
    initialLiquidity: pool.initialLiquidity,
    compoundedLiquidity: pool.compoundedLiquidity,
    totalLockedLiquidity: pool.totalLockedLiquidity,
    thresholdReached,
    deployableUsdc: thresholdReached
      ? pendingUsdc > maxCompoundUsdcPerCall
        ? maxCompoundUsdcPerCall
        : pendingUsdc
      : 0n,
  };
}
