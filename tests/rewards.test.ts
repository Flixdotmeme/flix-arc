import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDecodedTransaction } from '../sdk/src/events.ts';
import { DEMONSTRATION_DEPLOYMENT } from '../sdk/src/deployments.ts';
import { loadEvidence, evidenceTransaction } from '../verification/lib/evidence.ts';
import { PUBLISHED_FIGURES, WALKTHROUGH_CURVE, WALKTHROUGH_TOKEN, type StageId } from '../verification/walkthrough.ts';

const evidence = loadEvidence();

function decodedStage(stage: StageId) {
  const transaction = evidenceTransaction(evidence, stage);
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
    { token: WALKTHROUGH_TOKEN, curve: WALKTHROUGH_CURVE },
  );
}

function event(stage: StageId, name: string) {
  const found = decodedStage(stage).events.find((candidate) => candidate.eventName === name);
  assert.ok(found, `${stage} has no ${name} event`);
  return found;
}

test('the claim pays the accrued creator balance and nothing else', () => {
  const claimed = event('reward-claim', 'RewardClaimed');
  assert.equal(claimed.args.wallet, evidence.actors.issuer);
  assert.equal(claimed.args.creatorAmount, PUBLISHED_FIGURES.rewardClaim.claimed);
  assert.equal(claimed.args.referralAmount, 0n);
  assert.equal(
    claimed.args.totalAmount,
    (claimed.args.creatorAmount as bigint) + (claimed.args.referralAmount as bigint),
  );
});

test('the claimable balance before the claim equals the payout', () => {
  const recorded = evidence.historical.issuerClaimable;
  assert.equal(BigInt(recorded.before), PUBLISHED_FIGURES.rewardClaim.claimed);
  assert.equal(BigInt(recorded.after), 0n);
  assert.equal(BigInt(recorded.totalAfter), 0n);
  assert.equal(BigInt(recorded.totalBefore), BigInt(recorded.before));
});

test('the escrow pays the issuer with a plain USDC transfer', () => {
  const decoded = decodedStage('reward-claim');
  const transfers = decoded.events.filter((item) => item.role === 'usdc' && item.eventName === 'Transfer');
  assert.equal(transfers.length, 1);
  assert.equal(transfers[0]!.args.from, evidence.deployment.escrow);
  assert.equal(transfers[0]!.args.to, evidence.actors.issuer);
  assert.equal(transfers[0]!.args.amount, PUBLISHED_FIGURES.rewardClaim.claimed);
});

test('a claim moves money out without accruing any fee', () => {
  const decoded = decodedStage('reward-claim');
  const escrowEvents = decoded.events.filter((item) => item.role === 'escrow').map((item) => item.eventName);
  // No fee is accrued by a withdrawal: mixing an accrual into the payout would
  // double count the same USDC.
  assert.deepEqual(escrowEvents, ['RewardClaimed']);
  assert.equal(decoded.events.some((item) => item.eventName === 'FeeEscrowAccrued'), false);
  assert.equal(event('reward-claim', 'RewardClaimed').args.totalAmount, PUBLISHED_FIGURES.rewardClaim.claimed);
});

test('the compounding event accounts for retained fees without inventing value', () => {
  const compounded = event('compounding', 'LiquidityCompounded');
  const recorded = evidence.historical.compoundingBudget;
  const consumed = BigInt(recorded.before) - BigInt(recorded.after);
  const usdcUsed = compounded.args.usdcUsed as bigint;
  assert.equal(compounded.args.poolId, evidence.actors.poolId);
  assert.equal(usdcUsed, PUBLISHED_FIGURES.compounding.usdcUsed);
  assert.equal(compounded.args.liquidityAdded, PUBLISHED_FIGURES.compounding.liquidityAdded);
  // Half the budget is swapped for tokens, the rest is paired with them; the
  // whole consumed amount must be accounted for by the swap plus the LP add.
  const decoded = decodedStage('compounding');
  const swap = decoded.events.find((item) => item.role === 'poolManager' && item.eventName === 'Swap');
  assert.ok(swap);
  const swappedUsdc = -(swap.args.amount0 as bigint);
  assert.equal(consumed, swappedUsdc + usdcUsed);
  assert.equal(consumed, PUBLISHED_FIGURES.compounding.budgetBefore - PUBLISHED_FIGURES.compounding.budgetAfter);
});

test('compounding is only attempted above the protocol threshold', () => {
  const threshold = DEMONSTRATION_DEPLOYMENT.economics.minCompoundUsdc;
  assert.ok(BigInt(evidence.historical.compoundingBudget.before) >= threshold);
  assert.ok(BigInt(evidence.historical.compoundingBudget.before) <= DEMONSTRATION_DEPLOYMENT.economics.maxCompoundUsdcPerCall);
});

test('compounding waits for the TWAP window after graduation', () => {
  const graduation = BigInt(evidence.blockTimestamps.graduation ?? '0');
  const compounding = BigInt(evidence.blockTimestamps.compounding ?? '0');
  assert.ok(compounding > graduation);
  assert.ok(
    compounding - graduation >= BigInt(DEMONSTRATION_DEPLOYMENT.economics.minTwapWindowSeconds),
    'compounding happened before the TWAP window elapsed',
  );
});

test('the compounding receipt contains no trade settlement', () => {
  const decoded = decodedStage('compounding');
  assert.equal(decoded.events.some((item) => item.eventName === 'SettledTrade'), false);
  assert.equal(decoded.events.some((item) => item.eventName === 'CurveTrade'), false);
});
