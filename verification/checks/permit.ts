/**
 * Exact-amount permit checks for the sell transaction.
 *
 * The seller never approved the router. The permit authorises exactly the
 * amount being sold, and the allowance is zero again once the transaction is
 * mined, because `transferFrom` consumed the whole approval.
 */
import { toFunctionSelector } from 'viem';
import { bigintArg, boolArg, eventNamed } from '../../sdk/src/events.ts';
import { hatchTokenAbi } from '../../sdk/src/abis.ts';
import { fail, pass, unavailable, type Check } from '../lib/report.ts';
import { equalsAddress, findTransfer, tokenAmount } from '../lib/format.ts';
import { historicalValue, loadStage, requireLive, type VerifyContext } from '../lib/context.ts';
import { PUBLISHED_FIGURES } from '../walkthrough.ts';

const SELL_WITH_PERMIT_SELECTOR = toFunctionSelector(
  'sellWithPermit(address,uint256,uint256,uint256,uint256,uint256,bytes)',
);

export async function runPermitChecks(context: VerifyContext): Promise<Check[]> {
  const checks: Check[] = [];
  const source = context.mode === 'live' ? 'live' : 'evidence';
  const decoded = await loadStage(context, 'permit-sell');
  const published = PUBLISHED_FIGURES.permitSell;
  const seller = context.evidence.actors.issuer;

  checks.push(
    decoded.status === 'success'
      ? pass(source, 'permit-receipt', 'Permit sell succeeded', `block ${decoded.blockNumber}`)
      : fail(source, 'permit-receipt', 'Permit sell succeeded', `status ${decoded.status}`),
  );
  checks.push(
    decoded.functionSelector === SELL_WITH_PERMIT_SELECTOR
      ? pass(source, 'permit-selector', 'Transaction called the router permit-sell entrypoint', SELL_WITH_PERMIT_SELECTOR)
      : fail(source, 'permit-selector', 'Transaction called the router permit-sell entrypoint', String(decoded.functionSelector)),
  );
  checks.push(
    decoded.to && equalsAddress(decoded.to, context.evidence.deployment.router)
      ? pass(source, 'permit-entrypoint', 'Transaction was sent to the deployment router', decoded.to)
      : fail(source, 'permit-entrypoint', 'Transaction was sent to the deployment router', String(decoded.to)),
  );

  const approval = decoded.events.find((event) => event.role === 'token' && event.eventName === 'Approval');
  const approvedAmount = approval ? bigintArg(approval, 'amount') : null;
  checks.push(
    approvedAmount !== null && approvedAmount === published.sellAmount
      ? pass(
          source,
          'permit-amount',
          'The permit authorises exactly the amount sold',
          `${tokenAmount(approvedAmount)} tokens`,
        )
      : fail(
          source,
          'permit-amount',
          'The permit authorises exactly the amount sold',
          approvedAmount === null ? 'no Approval event from the token' : `${tokenAmount(approvedAmount)} tokens approved`,
        ),
  );

  const settled = eventNamed(decoded, 'SettledTrade');
  checks.push(
    settled && !boolArg(settled, 'buying') && bigintArg(settled, 'walletInput') === published.sellAmount
      ? pass(
          source,
          'permit-settlement',
          'The hook settled a sell of the permitted amount',
          `${tokenAmount(bigintArg(settled, 'walletInput'))} tokens in for ${bigintArg(settled, 'walletOutput')} USDC base units`,
        )
      : fail(source, 'permit-settlement', 'The hook settled a sell of the permitted amount', 'settlement does not match'),
  );

  const transfer = findTransfer(decoded, 'token', { from: seller, value: published.sellAmount });
  checks.push(
    transfer
      ? pass(
          source,
          'permit-transfer',
          'The exact permitted balance moved from the seller to the pool manager',
          `${tokenAmount(transfer.value)} tokens to ${transfer.to}`,
        )
      : fail(source, 'permit-transfer', 'The exact permitted balance moved from the seller', 'no matching token transfer'),
  );

  const recorded = context.evidence.historical.permitAllowance;
  let liveBefore: bigint | null = null;
  let liveAfter: bigint | null = null;
  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    [liveBefore, liveAfter] = await Promise.all([
      flix.publicClient.readContract({
        address: context.evidence.actors.token,
        abi: hatchTokenAbi,
        functionName: 'allowance',
        args: [seller, flix.deployment.router],
        blockNumber: BigInt(recorded.beforeBlock),
      }),
      flix.publicClient.readContract({
        address: context.evidence.actors.token,
        abi: hatchTokenAbi,
        functionName: 'allowance',
        args: [seller, flix.deployment.router],
        blockNumber: BigInt(recorded.afterBlock),
      }),
    ]);
  }

  const before = historicalValue(context, recorded.before, liveBefore);
  const after = historicalValue(context, recorded.after, liveAfter);
  const stateSource = context.mode === 'live' ? 'live' : 'evidence';

  checks.push(
    before.value === 0n
      ? pass(
          stateSource,
          'permit-allowance-before',
          'Router allowance was zero before the transaction',
          `block ${recorded.beforeBlock}: ${before.value}${before.matches === false ? ' (evidence recorded a different value)' : ''}`,
        )
      : fail(
          stateSource,
          'permit-allowance-before',
          'Router allowance was zero before the transaction',
          `block ${recorded.beforeBlock}: ${before.value}`,
        ),
  );
  checks.push(
    after.value === 0n
      ? pass(
          stateSource,
          'permit-allowance-after',
          'Router allowance is zero after the transaction',
          `block ${recorded.afterBlock}: ${after.value}${after.matches === false ? ' (evidence recorded a different value)' : ''}`,
        )
      : fail(
          stateSource,
          'permit-allowance-after',
          'Router allowance is zero after the transaction',
          `block ${recorded.afterBlock}: ${after.value}`,
        ),
  );

  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    const current = await flix.publicClient.readContract({
      address: context.evidence.actors.token,
      abi: hatchTokenAbi,
      functionName: 'allowance',
      args: [seller, flix.deployment.router],
    });
    checks.push(
      current === 0n
        ? pass(source, 'permit-allowance-current', 'No standing Router allowance is left on the seller', '0')
        : fail(source, 'permit-allowance-current', 'No standing Router allowance is left on the seller', `${current}`),
    );

    const report = await flix.inspectSellApproval(seller, context.evidence.actors.token, published.sellAmount);
    checks.push(
      report.requiresApproval
        ? pass(
            source,
            'permit-path',
            'A new sell would need a permit or an approval, not an existing allowance',
            report.explanation,
          )
        : fail(source, 'permit-path', 'A new sell would need a fresh authorisation', report.explanation),
    );

    const escrowSplit = eventNamed(decoded, 'FeeEscrowAccrued');
    const principal = escrowSplit ? bigintArg(escrowSplit, 'creatorAmount') : null;
    checks.push(
      principal !== null
        ? pass(
            source,
            'permit-escrow',
            'The sell accrued issuer fees in the escrow',
            `${principal} USDC base units to the issuer`,
          )
        : fail(source, 'permit-escrow', 'The sell accrued issuer fees in the escrow', 'no accrual event'),
    );

  } else {
    checks.push(
      unavailable(source, 'permit-allowance-current', 'No standing Router allowance is left on the seller', 'requires a live RPC read'),
    );
  }

  return checks;
}
