/**
 * Shared runtime for the verification commands.
 */
import { createFlixClient, type FlixClient } from '../../sdk/src/index.ts';
import type { DecodedTransaction, TokenAddresses } from '../../sdk/src/events.ts';
import { buildDecodedTransaction } from '../../sdk/src/events.ts';
import { DEMONSTRATION_DEPLOYMENT, PUBLIC_DEPLOYMENT } from '../../sdk/src/deployments.ts';
import { evidenceTransaction, loadEvidence, type Evidence } from './evidence.ts';
import { stageById, type StageId } from '../walkthrough.ts';

export interface VerifyContext {
  readonly mode: 'live' | 'offline';
  readonly rpcUrl: string;
  readonly evidence: Evidence;
  /** Client bound to the walkthrough deployment. Null in offline mode. */
  readonly flix: FlixClient | null;
  /** Client bound to the public deployment. Null in offline mode. */
  readonly publicFlix: FlixClient | null;
  readonly tokens: TokenAddresses;
}

export interface CliOptions {
  readonly offline: boolean;
  readonly json: boolean;
  readonly help: boolean;
  readonly rpcUrl: string | null;
}

export function parseArgs(argv: readonly string[]): CliOptions {
  let offline = false;
  let json = false;
  let help = false;
  let rpcUrl: string | null = null;

  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    if (arg === '--offline') offline = true;
    else if (arg === '--json') json = true;
    else if (arg === '--help' || arg === '-h') help = true;
    else if (arg === '--rpc') {
      const value = argv[index + 1];
      if (!value) throw new Error('--rpc requires a URL');
      rpcUrl = value;
      index += 1;
    } else if (arg.startsWith('--rpc=')) {
      rpcUrl = arg.slice('--rpc='.length);
    } else if (arg.startsWith('-')) {
      throw new Error(`Unknown option ${arg}`);
    }
  }

  return { offline, json, help, rpcUrl };
}

export function createContext(options: CliOptions): VerifyContext {
  const evidence = loadEvidence();
  const rpcUrl = options.rpcUrl ?? process.env.FLIX_RPC_URL ?? DEMONSTRATION_DEPLOYMENT.rpcUrl;
  const tokens: TokenAddresses = {
    token: evidence.actors.token,
    curve: evidence.actors.curve,
  };

  if (options.offline) {
    return { mode: 'offline', rpcUrl, evidence, flix: null, publicFlix: null, tokens };
  }

  return {
    mode: 'live',
    rpcUrl,
    evidence,
    flix: createFlixClient({ deployment: DEMONSTRATION_DEPLOYMENT, rpcUrl }),
    publicFlix: createFlixClient({ deployment: PUBLIC_DEPLOYMENT, rpcUrl }),
    tokens,
  };
}

export function requireLive(context: VerifyContext): { flix: FlixClient; publicFlix: FlixClient } {
  if (!context.flix || !context.publicFlix) {
    throw new Error('This check requires live chain access');
  }
  return { flix: context.flix, publicFlix: context.publicFlix };
}

/** Load a walkthrough transaction, live from chain or from the evidence file. */
export async function loadStage(context: VerifyContext, stage: StageId): Promise<DecodedTransaction> {
  const { hash } = stageById(stage);
  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    return flix.decodeTransaction(hash, context.tokens);
  }

  const transaction = evidenceTransaction(context.evidence, stage);
  return buildDecodedTransaction(
    {
      hash: transaction.hash,
      blockNumber: BigInt(transaction.blockNumber),
      from: transaction.from,
      to: transaction.to,
      input: transaction.input,
      gasUsed: BigInt(transaction.gasUsed),
      status: transaction.status,
    },
    transaction.logs,
    DEMONSTRATION_DEPLOYMENT,
    context.tokens,
  );
}

/**
 * Compare a live record against the committed evidence snapshot.
 * Offline runs report the recorded value instead of pretending to observe it.
 */
export function historicalValue(
  context: VerifyContext,
  recorded: string,
  live: bigint | null,
): { value: bigint; source: 'live' | 'evidence'; matches: boolean | null } {
  const recordedValue = BigInt(recorded);
  if (context.mode === 'offline' || live === null) {
    return { value: recordedValue, source: 'evidence', matches: null };
  }
  return { value: live, source: 'live', matches: live === recordedValue };
}
