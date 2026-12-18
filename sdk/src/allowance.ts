/**
 * Token approvals.
 *
 * Project tokens ship with a zero default Router allowance: the protocol never
 * asks for an unlimited approval on a seller's behalf. Selling therefore takes
 * one of three paths, and `inspectSellApproval` reports which ones are open.
 */
import type { Address, PublicClient } from 'viem';
import { erc20Abi, hatchTokenAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';

export type SellPath = 'existing-allowance' | 'permit-and-sell' | 'approve-then-sell';

export interface AllowanceReport {
  readonly owner: Address;
  readonly token: Address;
  readonly router: Address;
  readonly tokenAllowance: bigint;
  readonly usdcAllowance: bigint;
  readonly usdcBalance: bigint;
  readonly tokenBalance: bigint;
  readonly sellAmount: bigint | null;
  readonly canSellWithExistingAllowance: boolean;
  readonly requiresApproval: boolean;
  readonly paths: readonly SellPath[];
  readonly explanation: string;
}

export async function readAllowance(
  client: PublicClient,
  deployment: ProtocolDeployment,
  owner: Address,
  token: Address,
): Promise<{ tokenAllowance: bigint; usdcAllowance: bigint }> {
  const [tokenAllowance, usdcAllowance] = await Promise.all([
    client.readContract({
      address: token,
      abi: hatchTokenAbi,
      functionName: 'allowance',
      args: [owner, deployment.router],
    }),
    client.readContract({
      address: deployment.usdc,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [owner, deployment.router],
    }),
  ]);
  return { tokenAllowance, usdcAllowance };
}

/**
 * Explain the current sell path for `owner`.
 *
 * `sellAmount` is optional: without it the report only describes the raw
 * allowance and balance state.
 */
export async function inspectSellApproval(
  client: PublicClient,
  deployment: ProtocolDeployment,
  owner: Address,
  token: Address,
  sellAmount: bigint | null = null,
): Promise<AllowanceReport> {
  const [{ tokenAllowance, usdcAllowance }, usdcBalance, tokenBalance] = await Promise.all([
    readAllowance(client, deployment, owner, token),
    client.readContract({ address: deployment.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [owner] }),
    client.readContract({ address: token, abi: hatchTokenAbi, functionName: 'balanceOf', args: [owner] }),
  ]);

  const needsToken = sellAmount !== null && sellAmount > 0n;
  const canSellWithExistingAllowance = needsToken ? tokenAllowance >= sellAmount : tokenAllowance > 0n;
  const paths: SellPath[] = canSellWithExistingAllowance
    ? ['existing-allowance']
    : ['permit-and-sell', 'approve-then-sell'];

  let explanation: string;
  if (!needsToken) {
    explanation = tokenAllowance === 0n
      ? 'No Router allowance is set. The seller can sign an EIP-2612 permit for the exact amount and sell in one transaction.'
      : 'An explicit Router allowance is set. Selling can reuse it until it is spent or revoked.';
  } else if (canSellWithExistingAllowance) {
    explanation = 'The existing Router allowance covers the sell amount, so `sell` can be called directly.';
  } else {
    explanation = 'The Router allowance is below the sell amount. Sell with an exact-amount EIP-2612 permit, or approve first and sell in a second transaction.';
  }

  return {
    owner,
    token,
    router: deployment.router,
    tokenAllowance,
    usdcAllowance,
    usdcBalance,
    tokenBalance,
    sellAmount,
    canSellWithExistingAllowance,
    requiresApproval: !canSellWithExistingAllowance,
    paths,
    explanation,
  };
}
