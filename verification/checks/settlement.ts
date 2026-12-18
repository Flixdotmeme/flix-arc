/**
 * Settlement checks for the 100 USDC secondary market purchase.
 */
import { toFunctionSelector, type Address } from 'viem';
import { addressArg, bigintArg, boolArg, eventNamed, eventsNamed } from '../../sdk/src/events.ts';
import { erc20Abi } from '../../sdk/src/abis.ts';
import { breakdownFromDecoded } from '../../sdk/src/settlement.ts';
import { fail, pass, type Check } from '../lib/report.ts';
import { equalsAddress, findTransfer, usdc } from '../lib/format.ts';
import { historicalValue, loadStage, requireLive, type VerifyContext } from '../lib/context.ts';
import { PUBLISHED_FIGURES } from '../walkthrough.ts';

// The purchase is a single transaction: a USDC EIP-2612 permit followed by the
// pool swap, so the wallet never needs a standing USDC allowance.
const MARKET_SWAP_SELECTOR = toFunctionSelector(
  'buyWithPermit(address,uint256,uint256,uint256,uint256,uint256,uint8,bytes32,bytes32)',
);

function walletOf(context: VerifyContext): Address {
  return context.evidence.actors.issuer;
}

export async function runSettlementChecks(context: VerifyContext): Promise<Check[]> {
  const checks: Check[] = [];
  const source = context.mode === 'live' ? 'live' : 'evidence';
  const decoded = await loadStage(context, 'market-trade');
  const published = PUBLISHED_FIGURES.marketTrade;

  checks.push(
    decoded.status === 'success'
      ? pass(source, 'trade-receipt', 'Market purchase succeeded', `block ${decoded.blockNumber}`)
      : fail(source, 'trade-receipt', 'Market purchase succeeded', `status ${decoded.status}`),
  );
  checks.push(
    decoded.functionSelector === MARKET_SWAP_SELECTOR
      ? pass(source, 'trade-selector', 'Transaction called the router permit-buy entrypoint', MARKET_SWAP_SELECTOR)
      : fail(source, 'trade-selector', 'Transaction called the router permit-buy entrypoint', String(decoded.functionSelector)),
  );

  const settlementSource = context.mode === 'live' ? 'live' : 'evidence';
  const recordedAllowance = context.evidence.historical.usdcAllowance;
  let liveUsdcBefore: bigint | null = null;
  let liveUsdcAfter: bigint | null = null;
  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    [liveUsdcBefore, liveUsdcAfter] = await Promise.all([
      flix.publicClient.readContract({
        address: flix.deployment.usdc,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [walletOf(context), flix.deployment.router],
        blockNumber: BigInt(recordedAllowance.beforeTradeBlock),
      }),
      flix.publicClient.readContract({
        address: flix.deployment.usdc,
        abi: erc20Abi,
        functionName: 'allowance',
        args: [walletOf(context), flix.deployment.router],
        blockNumber: BigInt(recordedAllowance.afterTradeBlock),
      }),
    ]);
  }
  const usdcBefore = historicalValue(context, recordedAllowance.beforeTrade, liveUsdcBefore);
  const usdcAfter = historicalValue(context, recordedAllowance.afterTrade, liveUsdcAfter);

  const permitApproval = decoded.events.find((event) => event.role === 'usdc' && event.eventName === 'Approval');
  checks.push(
    permitApproval && bigintArg(permitApproval, 'amount') === published.walletPaid
      ? pass(
          source,
          'trade-usdc-permit',
          'The USDC permit authorised exactly the purchase amount',
          `${usdc(published.walletPaid)} USDC approved to the router in the same transaction`,
        )
      : fail(
          source,
          'trade-usdc-permit',
          'The USDC permit authorised exactly the purchase amount',
          permitApproval ? `${bigintArg(permitApproval, 'amount')} base units approved` : 'no USDC Approval event',
        ),
  );
  checks.push(
    usdcBefore.value === 0n && usdcAfter.value === 0n
      ? pass(
          settlementSource,
          'trade-usdc-allowance',
          'No standing USDC allowance existed before and none is left afterwards',
          `blocks ${recordedAllowance.beforeTradeBlock} and ${recordedAllowance.afterTradeBlock}: 0`,
        )
      : fail(
          settlementSource,
          'trade-usdc-allowance',
          'No standing USDC allowance existed before and none is left afterwards',
          `before ${usdcBefore.value}, after ${usdcAfter.value}`,
        ),
  );
  checks.push(
    decoded.to && equalsAddress(decoded.to, context.evidence.deployment.router)
      ? pass(source, 'trade-entrypoint', 'Transaction was sent to the deployment router', decoded.to)
      : fail(source, 'trade-entrypoint', 'Transaction was sent to the deployment router', String(decoded.to)),
  );

  const breakdown = breakdownFromDecoded(decoded);
  for (const entry of breakdown.checks) {
    checks.push(
      entry.ok
        ? pass(source, `trade-${entry.id}`, entry.label, entry.detail)
        : fail(source, `trade-${entry.id}`, entry.label, entry.detail),
    );
  }

  const split = breakdown.feeSplit;
  checks.push(
    breakdown.principal === published.principal &&
      breakdown.fee === published.fee &&
      split.liquidity === published.liquidity &&
      split.issuer === published.issuer &&
      split.referralPool === published.referralPool &&
      split.platform === published.platform &&
      breakdown.walletInput === published.walletPaid
      ? pass(
          source,
          'trade-published-figures',
          'The published 100 USDC breakdown matches the chain',
          `${usdc(breakdown.walletInput)} paid = ${usdc(breakdown.principal)} principal + ${usdc(breakdown.fee)} fee (${usdc(split.liquidity)} liquidity, ${usdc(split.issuer)} issuer, ${usdc(split.referralPool)} referral, ${usdc(split.platform)} platform)`,
        )
      : fail(
          source,
          'trade-published-figures',
          'The published 100 USDC breakdown matches the chain',
          `chain reported ${usdc(breakdown.walletInput)} paid, ${usdc(breakdown.principal)} principal, ${usdc(breakdown.fee)} fee`,
        ),
  );

  const setters: ReadonlyArray<readonly [string, string]> = [
    ['SettledTrade', 'hook'],
    ['MarketTrade', 'router'],
    ['FeeEscrowAccrued', 'escrow'],
  ];
  for (const [eventName, role] of setters) {
    const event = eventNamed(decoded, eventName);
    checks.push(
      event && event.role === role
        ? pass(source, `trade-source-${eventName}`, `${eventName} was emitted by the ${role}`, event.contract)
        : fail(
            source,
            `trade-source-${eventName}`,
            `${eventName} was emitted by the ${role}`,
            event ? `emitted by ${event.role} at ${event.contract}` : 'event missing',
          ),
    );
  }

  const wallet = walletOf(context);
  const manager = context.evidence.deployment.poolManager;
  const payment = findTransfer(decoded, 'usdc', { from: wallet, to: manager, value: published.walletPaid });
  checks.push(
    payment
      ? pass(
          source,
          'trade-usdc-transfer',
          'The wallet paid exactly the quoted USDC amount to the pool manager',
          `${usdc(payment.value)} USDC from ${payment.from} to ${payment.to}`,
        )
      : fail(
          source,
          'trade-usdc-transfer',
          'The wallet paid exactly the quoted USDC amount to the pool manager',
          `no USDC transfer of ${usdc(published.walletPaid)} from ${wallet} to ${manager}`,
        ),
  );

  const settled = eventNamed(decoded, 'SettledTrade');
  const marketTrade = eventNamed(decoded, 'MarketTrade');
  checks.push(
    settled &&
      marketTrade &&
      bigintArg(settled, 'walletInput') === bigintArg(marketTrade, 'amountIn') &&
      bigintArg(settled, 'walletOutput') === bigintArg(marketTrade, 'amountOut') &&
      boolArg(settled, 'buying') &&
      boolArg(marketTrade, 'buying')
      ? pass(
          source,
          'trade-amounts-agree',
          'Router and hook agree on amounts and direction',
          `in ${bigintArg(marketTrade, 'amountIn')}, out ${bigintArg(marketTrade, 'amountOut')}`,
        )
      : fail(source, 'trade-amounts-agree', 'Router and hook agree on amounts and direction', 'events disagree'),
  );

  checks.push(
    eventsNamed(decoded, 'SettledTrade').length === 1 && eventsNamed(decoded, 'FeeEscrowAccrued').length === 1
      ? pass(source, 'trade-single-settlement', 'One swap produces exactly one settlement and one escrow accrual', 'no duplicate accounting events')
      : fail(
          source,
          'trade-single-settlement',
          'One swap produces exactly one settlement and one escrow accrual',
          `${eventsNamed(decoded, 'SettledTrade').length} settlement events, ${eventsNamed(decoded, 'FeeEscrowAccrued').length} accrual events`,
        ),
  );

  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    const pool = await flix.getMarketPool(context.evidence.actors.token);
    checks.push(
      pool.poolIdMatches && equalsAddress(pool.poolId, context.evidence.actors.poolId)
        ? pass(source, 'trade-pool', 'The trade settled in the published pool', pool.poolId)
        : fail(source, 'trade-pool', 'The trade settled in the published pool', pool.poolId),
    );
    const marketTradeEvent = eventNamed(decoded, 'MarketTrade');
    checks.push(
      marketTradeEvent && addressArg(marketTradeEvent, 'token').toLowerCase() === context.evidence.actors.token.toLowerCase()
        ? pass(source, 'trade-token', 'The trade is for the published token', context.evidence.actors.token)
        : fail(source, 'trade-token', 'The trade is for the published token', 'token mismatch'),
    );
  }

  return checks;
}
