/**
 * Flix read-only client.
 *
 * ```ts
 * import { createFlixClient } from './sdk/src/index.ts';
 *
 * const flix = createFlixClient();
 * const config = await flix.getProtocolConfig();
 * ```
 *
 * The client only reads. It never signs, never sends a transaction and never
 * needs an API key, a wallet extension or test tokens: every quote is an
 * `eth_call` against a public RPC.
 */
import { createPublicClient, http, type Address, type Hash, type PublicClient, type Transport } from 'viem';
import { arcTestnet } from './chains.ts';
import { readProtocolConfig, type ProtocolConfig } from './contracts.ts';
import { readCurveState, type CurveState } from './curve.ts';
import { readToken, type TokenInfo } from './token.ts';
import {
  quoteBuy,
  quoteBuyWithImpact,
  quoteSell,
  quoteSellWithImpact,
  SIMULATION_WALLET,
  type ImpactQuote,
  type QuoteOptions,
  type TradeQuote,
} from './quotes.ts';
import { inspectSellApproval, readAllowance, type AllowanceReport } from './allowance.ts';
import { readMarketPool, readPoolDepth, type MarketPool, type PoolDepth } from './market.ts';
import { readCompoundingState, type CompoundingState } from './liquidity.ts';
import { readEscrowSummary, readIssuerRewards, type EscrowSummary, type IssuerRewards } from './rewards.ts';
import { decodeFeeBreakdown, type FeeBreakdown } from './settlement.ts';
import {
  addressArg,
  decodeTransaction,
  discoverTokenAddresses,
  eventNamed,
  type DecodedTransaction,
  type TokenAddresses,
} from './events.ts';
import { verifyDeployment, type DeploymentVerification } from './deployment.ts';
import { resolveDeployment, type DeploymentId, type ProtocolDeployment } from './deployments.ts';

export interface FlixClientOptions {
  /** `public` (default) or `demonstration`, or a full manifest. */
  readonly deployment?: DeploymentId | ProtocolDeployment;
  /** Override the RPC endpoint. The public Arc Testnet endpoint is the default. */
  readonly rpcUrl?: string;
  /** Custom viem transport, for example a retrying or batching transport. */
  readonly transport?: Transport;
  /** Wallet used when a quote call does not pass one. */
  readonly wallet?: Address;
}

export interface IssuanceRecord {
  readonly token: TokenInfo;
  readonly launchedAt: bigint;
  readonly sniperWindowSeconds: number;
}

export interface FlixClient {
  readonly deployment: ProtocolDeployment;
  readonly publicClient: PublicClient;
  getProtocolConfig(): Promise<ProtocolConfig>;
  getToken(token: Address): Promise<TokenInfo>;
  getIssuance(token: Address): Promise<IssuanceRecord>;
  getCurveState(token: Address): Promise<CurveState>;
  quoteBuy(token: Address, budget: bigint, options?: QuoteOptions): Promise<TradeQuote>;
  quoteSell(token: Address, amount: bigint, options?: QuoteOptions): Promise<TradeQuote>;
  quoteBuyWithImpact(token: Address, budget: bigint, options?: QuoteOptions): Promise<ImpactQuote>;
  quoteSellWithImpact(token: Address, amount: bigint, options?: QuoteOptions): Promise<ImpactQuote>;
  getAllowance(owner: Address, token: Address): Promise<{ tokenAllowance: bigint; usdcAllowance: bigint }>;
  inspectSellApproval(owner: Address, token: Address, sellAmount?: bigint): Promise<AllowanceReport>;
  getMarketPool(token: Address): Promise<MarketPool>;
  getPoolDepth(token: Address, options?: { wallet?: Address; probeBudget?: bigint }): Promise<PoolDepth>;
  getCompoundingState(token: Address): Promise<CompoundingState>;
  getIssuerRewards(issuer: Address, token?: Address): Promise<IssuerRewards>;
  getEscrowSummary(): Promise<EscrowSummary>;
  decodeTransaction(hash: Hash, tokens?: TokenAddresses): Promise<DecodedTransaction>;
  decodeFeeBreakdown(hash: Hash, tokens?: TokenAddresses): Promise<FeeBreakdown>;
  verifyDeployment(): Promise<DeploymentVerification>;
}

export function createFlixClient(options: FlixClientOptions = {}): FlixClient {
  const deployment = resolveDeployment(options.deployment ?? 'public');
  const transport = options.transport ?? http(options.rpcUrl ?? deployment.rpcUrl, {
    timeout: 30_000,
    retryCount: 4,
  });
  const publicClient = createPublicClient({ chain: arcTestnet, transport }) as PublicClient;
  const wallet = options.wallet;

  const quoteOptions = (override?: QuoteOptions): QuoteOptions => ({
    wallet: override?.wallet ?? wallet,
  });

  /**
   * A receipt that contains an issuance event also reveals the token, and
   * therefore the curve that emitted the trade events. Re-decoding with that
   * mapping is what lets a single call attribute every log in a launch.
   */
  async function resolveTokensFromIssuance(
    decoded: DecodedTransaction,
    tokens: TokenAddresses | undefined,
  ): Promise<TokenAddresses | null> {
    if (tokens?.curve) return null;
    const issued = decoded.events.find((event) => event.eventName === 'Issued');
    if (!issued) return null;
    const resolved = await discoverTokenAddresses(publicClient, deployment, addressArg(issued, 'token'));
    return resolved.curve ? { ...tokens, ...resolved } : null;
  }

  return {
    deployment,
    publicClient,
    getProtocolConfig: () => readProtocolConfig(publicClient, deployment),
    getToken: (token) => readToken(publicClient, deployment, token),
    async getIssuance(token) {
      const info = await readToken(publicClient, deployment, token);
      const curve = await readCurveState(publicClient, info.curve);
      return { token: info, launchedAt: curve.launchedAt, sniperWindowSeconds: curve.sniperWindowSeconds };
    },
    async getCurveState(token) {
      const info = await readToken(publicClient, deployment, token);
      return readCurveState(publicClient, info.curve);
    },
    quoteBuy: (token, budget, override) => quoteBuy(publicClient, deployment, token, budget, quoteOptions(override)),
    quoteSell: (token, amount, override) => quoteSell(publicClient, deployment, token, amount, quoteOptions(override)),
    quoteBuyWithImpact: (token, budget, override) =>
      quoteBuyWithImpact(publicClient, deployment, token, budget, quoteOptions(override)),
    quoteSellWithImpact: (token, amount, override) =>
      quoteSellWithImpact(publicClient, deployment, token, amount, quoteOptions(override)),
    getAllowance: (owner, token) => readAllowance(publicClient, deployment, owner, token),
    inspectSellApproval: (owner, token, sellAmount) =>
      inspectSellApproval(publicClient, deployment, owner, token, sellAmount ?? null),
    getMarketPool: (token) => readMarketPool(publicClient, deployment, token),
    getPoolDepth: (token, probe = {}) =>
      readPoolDepth(publicClient, deployment, token, probe.wallet ?? wallet ?? SIMULATION_WALLET, probe.probeBudget),
    getCompoundingState: (token) => readCompoundingState(publicClient, deployment, token),
    getIssuerRewards: (issuer, token) => readIssuerRewards(publicClient, deployment, issuer, token),
    getEscrowSummary: () => readEscrowSummary(publicClient, deployment),
    async decodeTransaction(hash, tokens) {
      const first = await decodeTransaction(publicClient, deployment, hash, tokens ?? {});
      const resolved = await resolveTokensFromIssuance(first, tokens);
      if (!resolved) return first;
      return decodeTransaction(publicClient, deployment, hash, resolved);
    },
    async decodeFeeBreakdown(hash, tokens) {
      if (tokens?.curve) return decodeFeeBreakdown(publicClient, deployment, hash, tokens);
      const decoded = await decodeTransaction(publicClient, deployment, hash, tokens ?? {});
      const resolved = (await resolveTokensFromIssuance(decoded, tokens)) ?? tokens ?? {};
      return decodeFeeBreakdown(publicClient, deployment, hash, resolved);
    },
    verifyDeployment: () => verifyDeployment(publicClient, deployment),
  };
}

/** Pick one decoded event by name from a decoded transaction. */
export { eventNamed };
