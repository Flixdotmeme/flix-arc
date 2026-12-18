/**
 * Low level typed reads against a single Flix Protocol deployment.
 *
 * Every function here takes an already constructed viem `PublicClient` so the
 * rest of the SDK never has to care about transports, retries or batching.
 */
import type { Address, PublicClient } from 'viem';
import { flixFeeEscrowAbi, flixRouterAbi, hatchFactoryAbi, issuanceHookAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';

export interface ProtocolConfig {
  readonly deployment: ProtocolDeployment;
  readonly chainId: number;
  readonly usdc: Address;
  readonly factory: Address;
  readonly router: Address;
  readonly hook: Address;
  readonly escrow: Address;
  readonly poolManager: Address;
  readonly virtualUsdc: bigint;
  readonly targetPrincipal: bigint;
  readonly graduationFee: bigint;
  readonly tradeFeeBps: number;
  readonly sniperWindowSeconds: number;
  readonly maxSniperFeeBps: number;
  readonly minCompoundUsdc: bigint;
  readonly maxCompoundUsdcPerCall: bigint;
  readonly minTwapWindowSeconds: number;
  readonly metadataBaseUri: string;
  readonly launchPaused: boolean;
  readonly swapPaused: boolean;
}

export async function readProtocolConfig(
  client: PublicClient,
  deployment: ProtocolDeployment,
): Promise<ProtocolConfig> {
  const [virtualUsdc, targetPrincipal, graduationFee, sniperWindowSeconds, maxSniperFeeBps, metadataBaseUri, launchPaused, swapPaused, minCompoundUsdc, maxCompoundUsdcPerCall, minTwapWindowSeconds] =
    await Promise.all([
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'virtualUsdc' }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'targetPrincipal' }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'graduationFee' }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'sniperWindowSeconds' }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'maxSniperFeeBps' }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'metadataBaseUri' }),
      client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'launchPaused' }),
      client.readContract({ address: deployment.router, abi: flixRouterAbi, functionName: 'swapPaused' }),
      client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MIN_COMPOUND_USDC' }),
      client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MAX_COMPOUND_USDC_PER_CALL' }),
      client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MIN_TWAP_WINDOW' }),
    ]);

  return {
    deployment,
    chainId: deployment.chainId,
    usdc: deployment.usdc,
    factory: deployment.factory,
    router: deployment.router,
    hook: deployment.hook,
    escrow: deployment.escrow,
    poolManager: deployment.poolManager,
    virtualUsdc,
    targetPrincipal,
    graduationFee,
    tradeFeeBps: deployment.economics.tradeFeeBps,
    sniperWindowSeconds,
    maxSniperFeeBps,
    minCompoundUsdc,
    maxCompoundUsdcPerCall,
    minTwapWindowSeconds,
    metadataBaseUri,
    launchPaused,
    swapPaused,
  };
}

export async function readEscrowState(client: PublicClient, deployment: ProtocolDeployment) {
  const [totalBacking, totalObligations, referralPoolBalance, platformClaimable, totalCreatorClaimable] =
    await Promise.all([
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'totalBacking' }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'totalEscrowedObligations' }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'referralPoolBalance' }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'platformClaimable' }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'totalCreatorClaimable' }),
    ]);
  return { totalBacking, totalObligations, referralPoolBalance, platformClaimable, totalCreatorClaimable };
}
