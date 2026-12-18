/**
 * Transaction decoding.
 *
 * Every log emitted by a Flix transaction is attributed to a protocol role
 * (factory, curve, token, router, hook, escrow, pool manager) so callers can see
 * which contract said what instead of trusting an address found in a receipt.
 * Logs from contracts outside the deployment are kept out of the protocol event
 * list.
 *
 * Decoding is split into a pure part (`decodeProtocolLogs`) and a live part
 * (`decodeTransaction`) so offline evidence captured from the same transactions
 * goes through exactly the same code path as a live read.
 */
import { getAddress, decodeEventLog, toEventSelector, type Address, type Hash, type Hex, type PublicClient } from 'viem';
import { hatchFactoryAbi, protocolEventAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';

export type ContractRole =
  | 'factory'
  | 'curve'
  | 'token'
  | 'router'
  | 'hook'
  | 'escrow'
  | 'poolManager'
  | 'usdc'
  | 'external';

export interface RawLog {
  readonly address: Address;
  readonly topics: readonly Hex[];
  readonly data: Hex;
  readonly logIndex: number;
}

export interface DecodedEvent {
  readonly role: ContractRole;
  readonly contract: Address;
  readonly eventName: string;
  readonly args: Readonly<Record<string, unknown>>;
  readonly logIndex: number;
  readonly topic0: Hex;
}

export interface DecodedTransaction {
  readonly hash: Hash;
  readonly blockNumber: bigint;
  readonly status: 'success' | 'reverted';
  readonly from: Address;
  readonly to: Address | null;
  readonly functionSelector: Hex | null;
  readonly gasUsed: bigint;
  readonly events: readonly DecodedEvent[];
  readonly externalLogs: number;
}

/** Per-token addresses that a deployment manifest cannot know in advance. */
export interface TokenAddresses {
  readonly curve?: Address;
  readonly token?: Address;
}

/**
 * Every protocol event signature keyed by topic0.
 *
 * ERC-20 `Transfer`/`Approval` are indexed under one topic0 regardless of the
 * third parameter's name, so decoded logs always expose it as `amount`.
 */
export const protocolEvents: Map<Hex, { name: string }> = buildEventIndex();

function buildEventIndex(): Map<Hex, { name: string }> {
  const index = new Map<Hex, { name: string }>();
  for (const item of protocolEventAbi) {
    const topic = toEventSelector(item) as Hex;
    if (!index.has(topic)) index.set(topic, { name: item.name });
  }
  return index;
}

export function listProtocolEvents(): ReadonlyArray<{ topic0: Hex; name: string }> {
  return [...protocolEvents.entries()].map(([topic0, meta]) => ({ topic0, name: meta.name }));
}

/** Map an address onto a protocol role using the manifest plus per-token addresses. */
export function roleOf(address: Address, deployment: ProtocolDeployment, tokens: TokenAddresses = {}): ContractRole {
  const key = address.toLowerCase();
  if (key === deployment.factory.toLowerCase()) return 'factory';
  if (key === deployment.router.toLowerCase()) return 'router';
  if (key === deployment.hook.toLowerCase()) return 'hook';
  if (key === deployment.escrow.toLowerCase()) return 'escrow';
  if (key === deployment.poolManager.toLowerCase()) return 'poolManager';
  if (key === deployment.usdc.toLowerCase()) return 'usdc';
  if (tokens.curve && key === tokens.curve.toLowerCase()) return 'curve';
  if (tokens.token && key === tokens.token.toLowerCase()) return 'token';
  return 'external';
}

/**
 * Decode raw logs into protocol events. Pure: no RPC access.
 *
 * An event is only accepted when its topic matches a protocol signature AND its
 * emitting address maps to a protocol role, so a look-alike event from an
 * unrelated contract can never be counted as settlement.
 */
export function decodeProtocolLogs(
  logs: readonly RawLog[],
  deployment: ProtocolDeployment,
  tokens: TokenAddresses = {},
): { events: DecodedEvent[]; externalLogs: number } {
  const events: DecodedEvent[] = [];
  let externalLogs = 0;

  for (const log of logs) {
    const contract = getAddress(log.address);
    const role = roleOf(contract, deployment, tokens);
    const topic0 = (log.topics[0] ?? '0x') as Hex;
    const meta = protocolEvents.get(topic0);
    if (!meta || role === 'external') {
      externalLogs += 1;
      continue;
    }
    try {
      const decoded = decodeEventLog({ abi: protocolEventAbi, data: log.data, topics: log.topics as [Hex, ...Hex[]] });
      events.push({
        role,
        contract,
        eventName: decoded.eventName,
        args: decoded.args as Readonly<Record<string, unknown>>,
        logIndex: log.logIndex,
        topic0,
      });
    } catch {
      externalLogs += 1;
    }
  }

  return { events, externalLogs };
}

/**
 * Resolve the per-token addresses of a deployment so curve and token logs are
 * attributed correctly.
 */
export async function discoverTokenAddresses(
  client: PublicClient,
  deployment: ProtocolDeployment,
  token: Address,
): Promise<TokenAddresses> {
  const curve = await client.readContract({
    address: deployment.factory,
    abi: hatchFactoryAbi,
    functionName: 'curveOf',
    args: [token],
  });
  return { token, curve: curve === '0x0000000000000000000000000000000000000000' ? undefined : curve };
}

/** Fetch a receipt and decode it against a deployment. */
export async function decodeTransaction(
  client: PublicClient,
  deployment: ProtocolDeployment,
  hash: Hash,
  tokens: TokenAddresses = {},
): Promise<DecodedTransaction> {
  const [transaction, receipt] = await Promise.all([
    client.getTransaction({ hash }),
    client.getTransactionReceipt({ hash }),
  ]);
  return buildDecodedTransaction(
    {
      hash,
      blockNumber: receipt.blockNumber,
      from: transaction.from,
      to: transaction.to,
      input: transaction.input,
      gasUsed: receipt.gasUsed,
      status: receipt.status === 'success' ? 'success' : 'reverted',
    },
    receipt.logs.map((log) => ({
      address: log.address,
      topics: log.topics,
      data: log.data,
      logIndex: log.logIndex,
    })),
    deployment,
    tokens,
  );
}

export interface TransactionHeader {
  readonly hash: Hash;
  readonly blockNumber: bigint;
  readonly from: Address;
  readonly to: Address | null;
  readonly input: Hex;
  readonly gasUsed: bigint;
  readonly status: 'success' | 'reverted';
}

/** Assemble a decoded transaction from a header and its raw logs. */
export function buildDecodedTransaction(
  header: TransactionHeader,
  logs: readonly RawLog[],
  deployment: ProtocolDeployment,
  tokens: TokenAddresses = {},
): DecodedTransaction {
  const { events, externalLogs } = decodeProtocolLogs(logs, deployment, tokens);
  return {
    hash: header.hash,
    blockNumber: header.blockNumber,
    status: header.status,
    from: getAddress(header.from),
    to: header.to ? getAddress(header.to) : null,
    functionSelector: header.input.length >= 10 ? (header.input.slice(0, 10) as Hex) : null,
    gasUsed: header.gasUsed,
    events,
    externalLogs,
  };
}

/** All decoded events with a given name. */
export function eventsNamed(decoded: DecodedTransaction, name: string): readonly DecodedEvent[] {
  return decoded.events.filter((event) => event.eventName === name);
}

/** The single event with a given name, or `null` when it is absent. */
export function eventNamed(decoded: DecodedTransaction, name: string): DecodedEvent | null {
  return decoded.events.find((event) => event.eventName === name) ?? null;
}

/** Read a bigint argument and fail loudly when it is missing. */
export function bigintArg(event: DecodedEvent, name: string): bigint {
  const value = event.args[name];
  if (typeof value !== 'bigint') {
    throw new Error(`Event ${event.eventName} has no bigint argument "${name}"`);
  }
  return value;
}

/** Read an address argument and fail loudly when it is missing. */
export function addressArg(event: DecodedEvent, name: string): Address {
  const value = event.args[name];
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{40}$/.test(value)) {
    throw new Error(`Event ${event.eventName} has no address argument "${name}"`);
  }
  return getAddress(value);
}

/** Read a boolean argument and fail loudly when it is missing. */
export function boolArg(event: DecodedEvent, name: string): boolean {
  const value = event.args[name];
  if (typeof value !== 'boolean') {
    throw new Error(`Event ${event.eventName} has no boolean argument "${name}"`);
  }
  return value;
}

/** Read a bytes32 argument and fail loudly when it is missing. */
export function bytes32Arg(event: DecodedEvent, name: string): Hex {
  const value = event.args[name];
  if (typeof value !== 'string' || !/^0x[0-9a-fA-F]{64}$/.test(value)) {
    throw new Error(`Event ${event.eventName} has no bytes32 argument "${name}"`);
  }
  return value as Hex;
}
