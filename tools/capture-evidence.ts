/**
 * Capture the walkthrough evidence from Arc Testnet.
 *
 * Read-only: it fetches the six transactions and a handful of historical
 * contract reads, then writes `verification/evidence/demonstration.json`.
 * Re-running it never changes protocol state.
 *
 *   npm run evidence:capture
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createPublicClient, http } from 'viem';
import { arcTestnet } from '../sdk/src/chains.ts';
import { erc20Abi, flixFeeEscrowAbi, hatchTokenAbi, issuanceHookAbi } from '../sdk/src/abis.ts';
import { DEMONSTRATION_DEPLOYMENT, PUBLIC_DEPLOYMENT } from '../sdk/src/deployments.ts';
import {
  WALKTHROUGH_CURVE,
  WALKTHROUGH_ISSUER,
  WALKTHROUGH_POOL_ID,
  WALKTHROUGH_STAGES,
  WALKTHROUGH_TOKEN,
  type StageId,
} from '../verification/walkthrough.ts';

const here = dirname(fileURLToPath(import.meta.url));
const outputPath = join(here, '..', 'verification', 'evidence', 'demonstration.json');

const rpcUrl = process.env.FLIX_RPC_URL ?? DEMONSTRATION_DEPLOYMENT.rpcUrl;
const client = createPublicClient({
  chain: arcTestnet,
  transport: http(rpcUrl, { timeout: 40_000, retryCount: 4 }),
});

function asStage(id: StageId) {
  const stage = WALKTHROUGH_STAGES.find((candidate) => candidate.id === id);
  if (!stage) throw new Error(`missing stage ${id}`);
  return stage;
}

async function capture() {
  const chainId = await client.getChainId();
  const blockNumbers: Record<string, string> = {};
  const blockTimestamps: Record<string, string> = {};
  const transactions: Record<string, unknown> = {};

  for (const stage of WALKTHROUGH_STAGES) {
    const [transaction, receipt] = await Promise.all([
      client.getTransaction({ hash: stage.hash }),
      client.getTransactionReceipt({ hash: stage.hash }),
    ]);
    blockNumbers[stage.id] = receipt.blockNumber.toString();
    const block = await client.getBlock({ blockNumber: receipt.blockNumber });
    blockTimestamps[stage.id] = block.timestamp.toString();
    transactions[stage.id] = {
      hash: stage.hash,
      blockNumber: receipt.blockNumber.toString(),
      from: transaction.from,
      to: transaction.to,
      input: transaction.input,
      gasUsed: receipt.gasUsed.toString(),
      status: receipt.status,
      logs: receipt.logs.map((log) => ({
        address: log.address,
        topics: log.topics,
        data: log.data,
        logIndex: log.logIndex,
      })),
    };
  }

  const permitSell = asStage('permit-sell');
  const marketTrade = asStage('market-trade');
  const graduation = asStage('graduation');
  const rewardClaim = asStage('reward-claim');
  const compounding = asStage('compounding');

  const allowance = async (block: bigint) =>
    client.readContract({
      address: WALKTHROUGH_TOKEN,
      abi: hatchTokenAbi,
      functionName: 'allowance',
      args: [WALKTHROUGH_ISSUER, DEMONSTRATION_DEPLOYMENT.router],
      blockNumber: block,
    });

  const claimable = async (block: bigint) =>
    client.readContract({
      address: DEMONSTRATION_DEPLOYMENT.escrow,
      abi: flixFeeEscrowAbi,
      functionName: 'creatorClaimable',
      args: [WALKTHROUGH_ISSUER],
      blockNumber: block,
    });

  const totalCreatorClaimable = async (block: bigint) =>
    client.readContract({
      address: DEMONSTRATION_DEPLOYMENT.escrow,
      abi: flixFeeEscrowAbi,
      functionName: 'totalCreatorClaimable',
      blockNumber: block,
    });

  const compoundingBudget = async (block: bigint) =>
    client.readContract({
      address: DEMONSTRATION_DEPLOYMENT.hook,
      abi: issuanceHookAbi,
      functionName: 'lpCompoundingUsdc',
      args: [WALKTHROUGH_POOL_ID],
      blockNumber: block,
    });

  const usdcAllowance = async (block: bigint) =>
    client.readContract({
      address: DEMONSTRATION_DEPLOYMENT.usdc,
      abi: erc20Abi,
      functionName: 'allowance',
      args: [WALKTHROUGH_ISSUER, DEMONSTRATION_DEPLOYMENT.router],
      blockNumber: block,
    });

  const historical = {
    usdcAllowance: {
      beforeTradeBlock: (marketTrade.block - 1n).toString(),
      beforeTrade: (await usdcAllowance(marketTrade.block - 1n)).toString(),
      afterTradeBlock: (marketTrade.block + 1n).toString(),
      afterTrade: (await usdcAllowance(marketTrade.block + 1n)).toString(),
      beforeGraduationBlock: (graduation.block - 1n).toString(),
      beforeGraduation: (await usdcAllowance(graduation.block - 1n)).toString(),
    },
    permitAllowance: {
      beforeBlock: (permitSell.block - 1n).toString(),
      before: (await allowance(permitSell.block - 1n)).toString(),
      atBlock: (await allowance(permitSell.block)).toString(),
      afterBlock: (permitSell.block + 1n).toString(),
      after: (await allowance(permitSell.block + 1n)).toString(),
    },
    issuerClaimable: {
      beforeBlock: (rewardClaim.block - 1n).toString(),
      before: (await claimable(rewardClaim.block - 1n)).toString(),
      totalBefore: (await totalCreatorClaimable(rewardClaim.block - 1n)).toString(),
      afterBlock: (rewardClaim.block).toString(),
      after: (await claimable(rewardClaim.block)).toString(),
      totalAfter: (await totalCreatorClaimable(rewardClaim.block)).toString(),
    },
    compoundingBudget: {
      beforeBlock: (compounding.block - 1n).toString(),
      before: (await compoundingBudget(compounding.block - 1n)).toString(),
      afterBlock: compounding.block.toString(),
      after: (await compoundingBudget(compounding.block)).toString(),
    },
  };

  const [usdcSupply, issuerNativeBalance, issuerUsdc] = await Promise.all([
    client.readContract({ address: DEMONSTRATION_DEPLOYMENT.usdc, abi: erc20Abi, functionName: 'totalSupply' }),
    client.getBalance({ address: WALKTHROUGH_ISSUER }),
    client.readContract({
      address: DEMONSTRATION_DEPLOYMENT.usdc,
      abi: erc20Abi,
      functionName: 'balanceOf',
      args: [WALKTHROUGH_ISSUER],
    }),
  ]);

  const evidence = {
    version: 1,
    network: {
      name: DEMONSTRATION_DEPLOYMENT.network,
      chainId,
      rpcUrl,
      explorerUrl: DEMONSTRATION_DEPLOYMENT.explorerUrl,
    },
    capturedAt: new Date().toISOString(),
    capturedAtBlock: (await client.getBlockNumber()).toString(),
    deploymentId: 'demonstration',
    deployment: {
      factory: DEMONSTRATION_DEPLOYMENT.factory,
      router: DEMONSTRATION_DEPLOYMENT.router,
      hook: DEMONSTRATION_DEPLOYMENT.hook,
      escrow: DEMONSTRATION_DEPLOYMENT.escrow,
      poolManager: DEMONSTRATION_DEPLOYMENT.poolManager,
      usdc: DEMONSTRATION_DEPLOYMENT.usdc,
    },
    publicDeployment: {
      factory: PUBLIC_DEPLOYMENT.factory,
      router: PUBLIC_DEPLOYMENT.router,
      hook: PUBLIC_DEPLOYMENT.hook,
      escrow: PUBLIC_DEPLOYMENT.escrow,
    },
    actors: {
      token: WALKTHROUGH_TOKEN,
      issuer: WALKTHROUGH_ISSUER,
      curve: WALKTHROUGH_CURVE,
      poolId: WALKTHROUGH_POOL_ID,
    },
    blocks: blockNumbers,
    blockTimestamps,
    transactions,
    historical,
    balances: {
      usdcTotalSupply: usdcSupply.toString(),
      issuerUsdc: issuerUsdc.toString(),
      issuerNativeUsdcWei: issuerNativeBalance.toString(),
    },
  } satisfies Record<string, unknown>;

  writeFileSync(outputPath, `${JSON.stringify(evidence, jsonReplacer, 2)}\n`, 'utf8');
  console.log(`Wrote ${outputPath}`);
}

function jsonReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value;
}

await capture();
