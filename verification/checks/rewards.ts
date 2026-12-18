/**
 * Issuer reward checks: the escrow accrues creator fees per trade and the issuer
 * withdraws them without any privileged action.
 */
import { toFunctionSelector } from 'viem';
import { addressArg, bigintArg, eventNamed } from '../../sdk/src/events.ts';
import { flixFeeEscrowAbi } from '../../sdk/src/abis.ts';
import { fail, pass, unavailable, type Check } from '../lib/report.ts';
import { equalsAddress, findTransfer, usdc } from '../lib/format.ts';
import { historicalValue, loadStage, requireLive, type VerifyContext } from '../lib/context.ts';
import { PUBLISHED_FIGURES } from '../walkthrough.ts';

const CLAIM_ALL_SELECTOR = toFunctionSelector('claimAll(address,uint256,uint256,bytes)');

export async function runRewardChecks(context: VerifyContext): Promise<Check[]> {
  const checks: Check[] = [];
  const source = context.mode === 'live' ? 'live' : 'evidence';
  const decoded = await loadStage(context, 'reward-claim');
  const published = PUBLISHED_FIGURES.rewardClaim;
  const issuer = context.evidence.actors.issuer;

  checks.push(
    decoded.status === 'success'
      ? pass(source, 'claim-receipt', 'Reward claim succeeded', `block ${decoded.blockNumber}`)
      : fail(source, 'claim-receipt', 'Reward claim succeeded', `status ${decoded.status}`),
  );
  checks.push(
    decoded.functionSelector === CLAIM_ALL_SELECTOR
      ? pass(source, 'claim-selector', 'The issuer called the escrow claim entrypoint', CLAIM_ALL_SELECTOR)
      : fail(source, 'claim-selector', 'The issuer called the escrow claim entrypoint', String(decoded.functionSelector)),
  );
  checks.push(
    decoded.to && equalsAddress(decoded.to, context.evidence.deployment.escrow)
      ? pass(source, 'claim-entrypoint', 'Transaction was sent to the deployment escrow', decoded.to)
      : fail(source, 'claim-entrypoint', 'Transaction was sent to the deployment escrow', String(decoded.to)),
  );

  const claimed = eventNamed(decoded, 'RewardClaimed');
  if (!claimed) {
    checks.push(fail(source, 'claim-event', 'The escrow emitted RewardClaimed', 'event missing'));
    return checks;
  }

  checks.push(
    claimed.role === 'escrow' && equalsAddress(addressArg(claimed, 'wallet'), issuer)
      ? pass(source, 'claim-event', 'The escrow paid the issuer', addressArg(claimed, 'wallet'))
      : fail(source, 'claim-event', 'The escrow paid the issuer', `wallet ${String(claimed.args.wallet)}, role ${claimed.role}`),
  );

  const creatorAmount = bigintArg(claimed, 'creatorAmount');
  const referralAmount = bigintArg(claimed, 'referralAmount');
  const totalAmount = bigintArg(claimed, 'totalAmount');
  checks.push(
    creatorAmount === published.claimed && referralAmount === 0n && totalAmount === published.claimed
      ? pass(
          source,
          'claim-amount',
          'Claimed amount matches the published figure',
          `${usdc(totalAmount)} USDC of creator fees, no referral component`,
        )
      : fail(
          source,
          'claim-amount',
          'Claimed amount matches the published figure',
          `creator ${usdc(creatorAmount)}, referral ${usdc(referralAmount)}, total ${usdc(totalAmount)}`,
        ),
  );

  const transfer = findTransfer(decoded, 'usdc', { from: context.evidence.deployment.escrow, to: issuer, value: totalAmount });
  checks.push(
    transfer
      ? pass(source, 'claim-transfer', 'The escrow transferred exactly the claimed USDC to the issuer', usdc(transfer.value))
      : fail(source, 'claim-transfer', 'The escrow transferred exactly the claimed USDC to the issuer', 'no matching transfer'),
  );

  const recorded = context.evidence.historical.issuerClaimable;
  let liveBefore: bigint | null = null;
  let liveAfter: bigint | null = null;
  let liveTotalBefore: bigint | null = null;
  let liveTotalAfter: bigint | null = null;
  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    const read = (functionName: 'creatorClaimable' | 'totalCreatorClaimable', blockNumber: bigint) =>
      functionName === 'creatorClaimable'
        ? flix.publicClient.readContract({
            address: flix.deployment.escrow,
            abi: flixFeeEscrowAbi,
            functionName: 'creatorClaimable',
            args: [issuer],
            blockNumber,
          })
        : flix.publicClient.readContract({
            address: flix.deployment.escrow,
            abi: flixFeeEscrowAbi,
            functionName: 'totalCreatorClaimable',
            blockNumber,
          });
    [liveBefore, liveAfter, liveTotalBefore, liveTotalAfter] = await Promise.all([
      read('creatorClaimable', BigInt(recorded.beforeBlock)),
      read('creatorClaimable', BigInt(recorded.afterBlock)),
      read('totalCreatorClaimable', BigInt(recorded.beforeBlock)),
      read('totalCreatorClaimable', BigInt(recorded.afterBlock)),
    ]);
  }

  const before = historicalValue(context, recorded.before, liveBefore);
  const after = historicalValue(context, recorded.after, liveAfter);
  const totalBefore = historicalValue(context, recorded.totalBefore, liveTotalBefore);
  const totalAfter = historicalValue(context, recorded.totalAfter, liveTotalAfter);
  const stateSource = context.mode === 'live' ? 'live' : 'evidence';

  checks.push(
    before.value === totalAmount
      ? pass(
          stateSource,
          'claim-accrued-before',
          'The claimable balance equalled the amount claimed',
          `block ${recorded.beforeBlock}: ${usdc(before.value)} USDC`,
        )
      : fail(
          stateSource,
          'claim-accrued-before',
          'The claimable balance equalled the amount claimed',
          `block ${recorded.beforeBlock}: ${usdc(before.value)} USDC`,
        ),
  );
  checks.push(
    after.value === 0n && totalAfter.value === 0n
      ? pass(stateSource, 'claim-accrued-after', 'The claimable balance was cleared', `block ${recorded.afterBlock}: 0`)
      : fail(
          stateSource,
          'claim-accrued-after',
          'The claimable balance was cleared',
          `claimable ${after.value}, total ${totalAfter.value}`,
        ),
  );
  checks.push(
    totalBefore.value >= before.value
      ? pass(
          stateSource,
          'claim-total-consistent',
          'The issuer balance is part of the escrow total',
          `issuer ${usdc(before.value)} USDC of ${usdc(totalBefore.value)} USDC total creator obligations`,
        )
      : fail(
          stateSource,
          'claim-total-consistent',
          'The issuer balance is part of the escrow total',
          `issuer ${before.value} > total ${totalBefore.value}`,
        ),
  );

  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    const state = await flix.getIssuerRewards(issuer, context.evidence.actors.token);
    checks.push(
      state.claimable === 0n
        ? pass(source, 'claim-current', 'The issuer has no pending claimable balance now', '0')
        : fail(source, 'claim-current', 'The issuer has no pending claimable balance now', usdc(state.claimable)),
    );
    checks.push(
      state.tokenAccrued >= published.claimed
        ? pass(
            source,
            'claim-token-accrued',
            'Lifetime creator fees for this token cover the claim and any later trades',
            `${usdc(state.tokenAccrued)} USDC accrued, ${usdc(published.claimed)} USDC claimed at the recorded block`,
          )
        : fail(
            source,
            'claim-token-accrued',
            'Lifetime creator fees for this token cover the claim',
            `${usdc(state.tokenAccrued)} USDC accrued`,
          ),
    );
    const summary = await flix.getEscrowSummary();
    checks.push(
      summary.funded
        ? pass(
            source,
            'escrow-solvency',
            'The escrow holds at least the obligations it owes',
            `backing ${usdc(summary.totalBacking)} USDC against obligations ${usdc(summary.totalObligations)} USDC`,
          )
        : fail(
            source,
            'escrow-solvency',
            'The escrow holds at least the obligations it owes',
            `backing ${usdc(summary.totalBacking)} USDC, obligations ${usdc(summary.totalObligations)} USDC`,
          ),
    );
  } else {
    checks.push(unavailable(source, 'claim-current', 'The issuer has no pending claimable balance now', 'requires a live RPC read'));
    checks.push(unavailable(source, 'escrow-solvency', 'The escrow holds at least the obligations it owes', 'requires a live RPC read'));
  }

  return checks;
}
