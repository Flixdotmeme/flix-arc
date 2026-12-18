/**
 * Settlement accounting.
 *
 * A Flix trade moves one wallet payment into a principal and a fee, and the fee
 * is split between permanent liquidity, the issuer, the referral pool and the
 * platform. The same fee is also reported by the escrow, so this module
 * reconciles both descriptions of one payment instead of adding them up.
 *
 * Curve trades and market trades split the fee differently:
 *
 *   curve   0.95% total -> 0.30% issuer, 0.35% referral pool, 0.30% platform
 *   market  0.95% total -> 0.20% liquidity, 0.30% issuer, 0.35% referral, 0.10% platform
 *
 * On the curve nothing is retained for liquidity: the pool is seeded from the
 * graduation reserve instead.
 */
import type { Address, Hash, PublicClient } from 'viem';
import type { ProtocolDeployment } from './deployments.ts';
import {
  addressArg,
  bigintArg,
  decodeTransaction,
  eventsNamed,
  type DecodedEvent,
  type DecodedTransaction,
  type TokenAddresses,
} from './events.ts';
import { FlixError } from './errors.ts';

export type TradePhase = 'curve' | 'market';

export interface FeeSplit {
  /** Fee retained by the hook for permanent liquidity. Zero on curve trades. */
  readonly liquidity: bigint;
  readonly issuer: bigint;
  readonly referralPool: bigint;
  readonly platform: bigint;
}

export interface SettlementCheck {
  readonly id: string;
  readonly label: string;
  readonly ok: boolean;
  readonly detail: string;
}

export interface FeeBreakdown {
  readonly hash: Hash;
  readonly phase: TradePhase;
  readonly sourceEvent: 'SettledTrade' | 'CurveTrade';
  readonly token: Address;
  readonly wallet: Address;
  readonly buying: boolean;
  readonly poolId: Hash | null;
  readonly principal: bigint;
  readonly fee: bigint;
  readonly feeSplit: FeeSplit;
  readonly refund: bigint;
  /** Amount the wallet actually paid on a buy. */
  readonly walletInput: bigint;
  /** Amount the wallet actually received on a sell, or tokens on a buy. */
  readonly walletOutput: bigint;
  readonly escrowAccrual: {
    readonly creatorAmount: bigint;
    readonly referralPoolAmount: bigint;
    readonly platformAmount: bigint;
  } | null;
  readonly checks: readonly SettlementCheck[];
  /** True when every check passed. */
  readonly balanced: boolean;
}

function sum(values: readonly bigint[]): bigint {
  return values.reduce((total, value) => total + value, 0n);
}

/**
 * Build the fee breakdown of a trade transaction from its own events.
 *
 * The `SettledTrade` (market) or `CurveTrade` (curve) event is the source of
 * truth for the split; `FeeEscrowAccrued` is only used to cross-check it.
 */
export async function decodeFeeBreakdown(
  client: PublicClient,
  deployment: ProtocolDeployment,
  hash: Hash,
  tokens: TokenAddresses = {},
): Promise<FeeBreakdown> {
  const decoded = await decodeTransaction(client, deployment, hash, tokens);
  return breakdownFromDecoded(decoded);
}

export function breakdownFromDecoded(decoded: DecodedTransaction): FeeBreakdown {
  const settledEvents = eventsNamed(decoded, 'SettledTrade');
  const curveEvents = eventsNamed(decoded, 'CurveTrade');

  if (settledEvents.length === 0 && curveEvents.length === 0) {
    throw new FlixError('unsupported_token', `Transaction ${decoded.hash} contains no Flix trade event`, {
      hash: decoded.hash,
    });
  }
  if (settledEvents.length > 1 || curveEvents.length > 1) {
    // A transaction with several trades would need an explicit index; refusing
    // is safer than silently reporting only one of them as the settlement.
    throw new FlixError('unsupported_token', `Transaction ${decoded.hash} contains more than one trade event`, {
      hash: decoded.hash,
      settledTrades: settledEvents.length,
      curveTrades: curveEvents.length,
    });
  }

  const settled = settledEvents[0] ?? null;
  const curveTrade = settled ? null : curveEvents[0] ?? null;

  // The escrow accrual must belong to the same trade; a second accrual would
  // mean two settlements in one transaction.
  const escrowEvents = eventsNamed(decoded, 'FeeEscrowAccrued');
  const escrowEvent = escrowEvents.length === 1 ? escrowEvents[0]! : null;
  if (escrowEvents.length > 1) {
    throw new FlixError('unsupported_token', `Transaction ${decoded.hash} contains more than one escrow accrual`, {
      hash: decoded.hash,
      accruals: escrowEvents.length,
    });
  }

  let phase: TradePhase;
  let sourceEvent: 'SettledTrade' | 'CurveTrade';
  let token: Address;
  let wallet: Address;
  let buying: boolean;
  let principal: bigint;
  let fee: bigint;
  let liquidity: bigint;
  let issuer: bigint;
  let referralPool: bigint;
  let platform: bigint;
  let refund: bigint;
  let walletInput: bigint;
  let walletOutput: bigint;
  let poolId: Hash | null;

  if (settled) {
    phase = 'market';
    sourceEvent = 'SettledTrade';
    token = addressArg(settled, 'token');
    wallet = addressArg(settled, 'wallet');
    buying = settled.args.buying === true;
    principal = bigintArg(settled, 'principal');
    fee = bigintArg(settled, 'fee');
    liquidity = bigintArg(settled, 'lpRetentionAmount');
    issuer = bigintArg(settled, 'issuerAmount');
    referralPool = bigintArg(settled, 'referralPoolAmount');
    platform = bigintArg(settled, 'platformAmount');
    refund = 0n;
    walletInput = bigintArg(settled, 'walletInput');
    walletOutput = bigintArg(settled, 'walletOutput');
    poolId = settled.args.poolId as Hash;
  } else if (curveTrade) {
    phase = 'curve';
    sourceEvent = 'CurveTrade';
    token = tokenFromCurveTrade(decoded, curveTrade);
    wallet = addressArg(curveTrade, 'wallet');
    buying = curveTrade.args.buying === true;
    principal = bigintArg(curveTrade, 'principal');
    fee = bigintArg(curveTrade, 'fee');
    liquidity = 0n;
    issuer = bigintArg(curveTrade, 'issuerReward');
    referralPool = bigintArg(curveTrade, 'referralPoolAmount');
    platform = bigintArg(curveTrade, 'platformAmount');
    refund = bigintArg(curveTrade, 'refund');
    walletInput = buying ? principal + fee : principal;
    walletOutput = buying ? bigintArg(curveTrade, 'tokenAmount') : principal - fee;
    poolId = null;
  } else {
    throw new FlixError('unknown_token', 'unreachable');
  }

  const feeSplit: FeeSplit = { liquidity, issuer, referralPool, platform };
  const splitTotal = sum([liquidity, issuer, referralPool, platform]);

  const escrowAccrual = escrowEvent
    ? {
        creatorAmount: bigintArg(escrowEvent, 'creatorAmount'),
        referralPoolAmount: bigintArg(escrowEvent, 'referralPoolAmount'),
        platformAmount: bigintArg(escrowEvent, 'platformAmount'),
      }
    : null;

  const checks: SettlementCheck[] = [];

  checks.push({
    id: 'fee-split-sum',
    label: 'Fee split adds up to the total fee',
    ok: splitTotal === fee,
    detail: `${liquidity} + ${issuer} + ${referralPool} + ${platform} = ${splitTotal} (fee ${fee})`,
  });

  if (buying) {
    checks.push({
      id: 'wallet-input',
      label: 'Wallet payment equals principal plus fee',
      ok: walletInput === principal + fee,
      detail: `${principal} + ${fee} = ${principal + fee} (wallet paid ${walletInput})`,
    });
  } else {
    checks.push({
      id: 'wallet-output',
      label: 'Wallet proceeds equal principal minus fee',
      ok: walletOutput === principal - fee,
      detail: `${principal} - ${fee} = ${principal - fee} (wallet received ${walletOutput})`,
    });
  }

  checks.push({
    id: 'escrow-consistency',
    label: 'Escrow accrual matches the trade split',
    ok:
      escrowAccrual === null ||
      (escrowAccrual.creatorAmount === issuer &&
        escrowAccrual.referralPoolAmount === referralPool &&
        escrowAccrual.platformAmount === platform),
    detail: escrowAccrual === null
      ? 'no escrow accrual event in this transaction'
      : `creator ${escrowAccrual.creatorAmount} == ${issuer}, referral ${escrowAccrual.referralPoolAmount} == ${referralPool}, platform ${escrowAccrual.platformAmount} == ${platform}`,
  });

  const escrowTotal = escrowAccrual
    ? sum([escrowAccrual.creatorAmount, escrowAccrual.referralPoolAmount, escrowAccrual.platformAmount])
    : 0n;
  checks.push({
    id: 'no-double-count',
    label: 'Escrowed fee plus retained liquidity equals the total fee',
    ok: escrowTotal + liquidity === fee,
    detail: `${escrowTotal} + ${liquidity} = ${escrowTotal + liquidity} (fee ${fee})`,
  });

  return {
    hash: decoded.hash,
    phase,
    sourceEvent,
    token,
    wallet,
    buying,
    poolId,
    principal,
    fee,
    feeSplit,
    refund,
    walletInput,
    walletOutput,
    escrowAccrual,
    checks,
    balanced: checks.every((check) => check.ok),
  };
}

/** The `CurveTrade` event does not carry the token; take it from the curve log address. */
function tokenFromCurveTrade(decoded: DecodedTransaction, curveTrade: DecodedEvent): Address {
  const launched = decoded.events.find((event) => event.eventName === 'Launched');
  if (launched) return addressArg(launched, 'token');
  const transfer = decoded.events.find(
    (event) => event.eventName === 'Transfer' && event.role === 'token' && event.logIndex > curveTrade.logIndex,
  );
  if (transfer) return transfer.contract;
  throw new FlixError('unknown_token', 'Unable to attribute a CurveTrade event to a token', {
    hash: decoded.hash,
  });
}
