/**
 * Evidence file types and loader.
 *
 * The file is produced by `npm run evidence:capture`, which only reads chain
 * state. It is committed so the repository can be verified offline, and so a
 * live run can compare today's chain against the recorded snapshot.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { getAddress, type Address, type Hash, type Hex } from 'viem';
import type { RawLog } from '../../sdk/src/events.ts';
import type { StageId } from '../walkthrough.ts';

export interface EvidenceTransaction {
  readonly hash: Hash;
  readonly blockNumber: string;
  readonly from: Address;
  readonly to: Address | null;
  readonly input: Hex;
  readonly gasUsed: string;
  readonly status: 'success' | 'reverted';
  readonly logs: readonly RawLog[];
}

export interface Evidence {
  readonly version: number;
  readonly network: {
    readonly name: string;
    readonly chainId: number;
    readonly rpcUrl: string;
    readonly explorerUrl: string;
  };
  readonly capturedAt: string;
  readonly capturedAtBlock: string;
  readonly deploymentId: 'demonstration';
  readonly deployment: {
    readonly factory: Address;
    readonly router: Address;
    readonly hook: Address;
    readonly escrow: Address;
    readonly poolManager: Address;
    readonly usdc: Address;
  };
  readonly publicDeployment: {
    readonly factory: Address;
    readonly router: Address;
    readonly hook: Address;
    readonly escrow: Address;
  };
  readonly actors: {
    readonly token: Address;
    readonly issuer: Address;
    readonly curve: Address;
    readonly poolId: Hash;
  };
  readonly blocks: Record<string, string>;
  readonly blockTimestamps: Record<string, string>;
  readonly transactions: Record<string, EvidenceTransaction>;
  readonly historical: {
    readonly usdcAllowance: {
      readonly beforeTradeBlock: string;
      readonly beforeTrade: string;
      readonly afterTradeBlock: string;
      readonly afterTrade: string;
      readonly beforeGraduationBlock: string;
      readonly beforeGraduation: string;
    };
    readonly permitAllowance: {
      readonly beforeBlock: string;
      readonly before: string;
      readonly atBlock: string;
      readonly afterBlock: string;
      readonly after: string;
    };
    readonly issuerClaimable: {
      readonly beforeBlock: string;
      readonly before: string;
      readonly totalBefore: string;
      readonly afterBlock: string;
      readonly after: string;
      readonly totalAfter: string;
    };
    readonly compoundingBudget: {
      readonly beforeBlock: string;
      readonly before: string;
      readonly afterBlock: string;
      readonly after: string;
    };
  };
  readonly balances: {
    readonly usdcTotalSupply: string;
    readonly issuerUsdc: string;
    readonly issuerNativeUsdcWei: string;
  };
}

const here = dirname(fileURLToPath(import.meta.url));
export const DEFAULT_EVIDENCE_PATH = join(here, '..', 'evidence', 'demonstration.json');

export function loadEvidence(path = DEFAULT_EVIDENCE_PATH): Evidence {
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as Evidence;
  if (parsed.version !== 1) {
    throw new Error(`Unsupported evidence version ${String(parsed.version)} in ${path}`);
  }
  return parsed;
}

export function evidenceTransaction(evidence: Evidence, stage: StageId): EvidenceTransaction {
  const transaction = evidence.transactions[stage];
  if (!transaction) throw new Error(`Evidence file has no transaction for stage "${stage}"`);
  return {
    ...transaction,
    from: getAddress(transaction.from),
    to: transaction.to ? getAddress(transaction.to) : null,
  };
}
