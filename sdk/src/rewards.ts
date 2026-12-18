/**
 * Issuer rewards.
 *
 * Every trade accrues 30 bps of its principal to the token issuer inside the
 * shared fee escrow. The balance is claimable at any time and is never pausable:
 * the referral circuit breaker in the same escrow cannot block creator payouts.
 */
import type { Address, PublicClient } from 'viem';
import { flixFeeEscrowAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';

export interface IssuerRewards {
  /** USDC the issuer can withdraw now, in 6-decimal base units. */
  readonly claimable: bigint;
  /** Lifetime creator fees accrued for this token, in 6-decimal base units. */
  readonly tokenAccrued: bigint;
  /** Referral balance already claimed by the issuer (0 when the issuer never referred). */
  readonly referralClaimed: bigint;
  readonly referralPaused: boolean;
  readonly escrow: Address;
}

export interface EscrowSummary {
  readonly usdcBalance: bigint;
  readonly erc6909Claims: bigint;
  readonly totalBacking: bigint;
  readonly totalObligations: bigint;
  readonly referralPoolBalance: bigint;
  readonly platformClaimable: bigint;
  readonly totalCreatorClaimable: bigint;
  readonly funded: boolean;
}

export async function readIssuerRewards(
  client: PublicClient,
  deployment: ProtocolDeployment,
  issuer: Address,
  token?: Address,
): Promise<IssuerRewards> {
  const [claimable, referralClaimed, referralPaused] = await Promise.all([
    client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'creatorClaimable', args: [issuer] }),
    client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'referralClaimed', args: [issuer] }),
    client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'referralPaused' }),
  ]);
  const tokenAccrued = token
    ? await client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'tokenCreatorAccrued', args: [token] })
    : 0n;

  return {
    claimable,
    tokenAccrued,
    referralClaimed,
    referralPaused,
    escrow: deployment.escrow,
  };
}

/**
 * Read the escrow solvency picture: what it owes versus what it actually holds.
 *
 * The escrow keeps market fee claims as ERC-6909 balances inside the pool
 * manager and curve fees as plain USDC, so both are counted as backing.
 */
export async function readEscrowSummary(
  client: PublicClient,
  deployment: ProtocolDeployment,
): Promise<EscrowSummary> {
  const [usdcBalance, totalBacking, totalObligations, referralPoolBalance, platformClaimable, totalCreatorClaimable] =
    await Promise.all([
      client.readContract({ address: deployment.usdc, abi: erc20AbiMinimal, functionName: 'balanceOf', args: [deployment.escrow] }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'totalBacking' }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'totalEscrowedObligations' }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'referralPoolBalance' }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'platformClaimable' }),
      client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'totalCreatorClaimable' }),
    ]);

  return {
    usdcBalance,
    erc6909Claims: totalBacking - usdcBalance,
    totalBacking,
    totalObligations,
    referralPoolBalance,
    platformClaimable,
    totalCreatorClaimable,
    funded: totalBacking >= totalObligations,
  };
}

const erc20AbiMinimal = [
  {
    type: 'function',
    name: 'balanceOf',
    stateMutability: 'view',
    inputs: [{ name: 'owner', type: 'address' }],
    outputs: [{ name: '', type: 'uint256' }],
  },
] as const;
