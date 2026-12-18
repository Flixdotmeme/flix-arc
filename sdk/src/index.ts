/**
 * Flix - video-native token markets on Arc.
 *
 * Public, read-only protocol SDK: deployment manifests, bonding curve state,
 * Uniswap v4 market reads, exact-amount permit inspection, issuer rewards and
 * transaction settlement decoding.
 */
export { createFlixClient, eventNamed } from './client.ts';
export type { FlixClient, FlixClientOptions, IssuanceRecord } from './client.ts';

export {
  ARC_TESTNET,
  DEMONSTRATION_DEPLOYMENT,
  DEPLOYMENTS,
  PUBLIC_DEPLOYMENT,
  resolveDeployment,
} from './deployments.ts';
export type { DeploymentId, ProtocolDeployment, ProtocolEconomics } from './deployments.ts';
export { arcTestnet } from './chains.ts';

export { readProtocolConfig } from './contracts.ts';
export type { ProtocolConfig } from './contracts.ts';
export { readToken } from './token.ts';
export type { TokenInfo } from './token.ts';
export { curveSpotPriceX18, readCurveState } from './curve.ts';
export type { CurveState } from './curve.ts';
export {
  quoteBuy,
  quoteBuyWithImpact,
  quoteSell,
  quoteSellWithImpact,
  SIMULATION_WALLET,
} from './quotes.ts';
export type { ImpactQuote, QuoteOptions, TradeQuote } from './quotes.ts';
export { inspectSellApproval, readAllowance } from './allowance.ts';
export type { AllowanceReport, SellPath } from './allowance.ts';
export { derivePoolId, readMarketPool, readPoolDepth, usdcPerTokenX18 } from './market.ts';
export type { MarketPool, PoolDepth, PoolKey } from './market.ts';
export { readCompoundingState } from './liquidity.ts';
export type { CompoundingState } from './liquidity.ts';
export { readEscrowSummary, readIssuerRewards } from './rewards.ts';
export type { EscrowSummary, IssuerRewards } from './rewards.ts';
export { breakdownFromDecoded, decodeFeeBreakdown } from './settlement.ts';
export type { FeeBreakdown, FeeSplit, SettlementCheck, TradePhase } from './settlement.ts';
export {
  addressArg,
  bigintArg,
  boolArg,
  buildDecodedTransaction,
  bytes32Arg,
  decodeProtocolLogs,
  decodeTransaction,
  discoverTokenAddresses,
  eventsNamed,
  listProtocolEvents,
  protocolEvents,
  roleOf,
} from './events.ts';
export type {
  ContractRole,
  DecodedEvent,
  DecodedTransaction,
  RawLog,
  TokenAddresses,
  TransactionHeader,
} from './events.ts';
export { runtimeCodeHash, verifyDeployment } from './deployment.ts';
export type { CheckStatus, DeploymentCheck, DeploymentVerification } from './deployment.ts';
export { FlixError, isFlixError } from './errors.ts';
export type { FlixErrorCode } from './errors.ts';
export {
  BPS_DENOMINATOR,
  TOKEN_DECIMALS,
  USDC_DECIMALS,
  bpsOf,
  formatPriceX18,
  formatTokenAmount,
  formatUsdc,
  formatUsdcExact,
  parseTokenAmount,
  parseUsdc,
  priceX18,
  shortAddress,
} from './amounts.ts';
export {
  erc20Abi,
  flixFeeEscrowAbi,
  flixRouterAbi,
  hatchCurveAbi,
  hatchFactoryAbi,
  hatchTokenAbi,
  issuanceHookAbi,
  poolManagerAbi,
  protocolEventAbi,
} from './abis.ts';
