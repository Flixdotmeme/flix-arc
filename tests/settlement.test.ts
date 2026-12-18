import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDecodedTransaction } from '../sdk/src/events.ts';
import { DEMONSTRATION_DEPLOYMENT } from '../sdk/src/deployments.ts';
import { breakdownFromDecoded } from '../sdk/src/settlement.ts';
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

test('the 100 USDC purchase matches every published figure', () => {
  const breakdown = breakdownFromDecoded(decodedStage('market-trade'));
  assert.equal(breakdown.principal, PUBLISHED_FIGURES.marketTrade.principal);
  assert.equal(breakdown.fee, PUBLISHED_FIGURES.marketTrade.fee);
  assert.equal(breakdown.feeSplit.liquidity, PUBLISHED_FIGURES.marketTrade.liquidity);
  assert.equal(breakdown.feeSplit.issuer, PUBLISHED_FIGURES.marketTrade.issuer);
  assert.equal(breakdown.feeSplit.referralPool, PUBLISHED_FIGURES.marketTrade.referralPool);
  assert.equal(breakdown.feeSplit.platform, PUBLISHED_FIGURES.marketTrade.platform);
  assert.equal(breakdown.walletInput, PUBLISHED_FIGURES.marketTrade.walletPaid);
});

test('the fee split is exactly the published sum', () => {
  const published = PUBLISHED_FIGURES.marketTrade;
  assert.equal(
    published.liquidity + published.issuer + published.referralPool + published.platform,
    published.fee,
  );
  assert.equal(published.principal + published.fee, published.walletPaid);
});

test('the escrow accrual describes the same fee as the hook settlement', () => {
  const breakdown = breakdownFromDecoded(decodedStage('market-trade'));
  assert.ok(breakdown.escrowAccrual);
  const escrowTotal =
    breakdown.escrowAccrual.creatorAmount +
    breakdown.escrowAccrual.referralPoolAmount +
    breakdown.escrowAccrual.platformAmount;
  assert.equal(escrowTotal + breakdown.feeSplit.liquidity, breakdown.fee);
  // The creator accrual must not be added to the escrow total twice.
  assert.equal(breakdown.escrowAccrual.creatorAmount, breakdown.feeSplit.issuer);
});

test('market trades retain liquidity fees, curve trades do not', () => {
  const market = breakdownFromDecoded(decodedStage('market-trade'));
  const curve = breakdownFromDecoded(decodedStage('graduation'));
  assert.equal(market.feeSplit.liquidity, 198_117n);
  assert.equal(curve.feeSplit.liquidity, 0n);
  assert.equal(
    curve.feeSplit.issuer + curve.feeSplit.referralPool + curve.feeSplit.platform,
    curve.fee,
  );
});

test('the USDC payment leaves the wallet exactly once', () => {
  const decoded = decodedStage('market-trade');
  const payments = decoded.events.filter(
    (item) =>
      item.role === 'usdc' &&
      item.eventName === 'Transfer' &&
      item.args.from === evidence.actors.issuer,
  );
  assert.equal(payments.length, 1);
  assert.equal(payments[0]!.args.amount, PUBLISHED_FIGURES.marketTrade.walletPaid);
  assert.equal(payments[0]!.args.to, evidence.deployment.poolManager);
});

test('the token output is delivered to the buying wallet', () => {
  const decoded = decodedStage('market-trade');
  const delivery = decoded.events.filter(
    (item) => item.role === 'token' && item.eventName === 'Transfer' && item.args.to === evidence.actors.issuer,
  );
  assert.equal(delivery.length, 1);
  assert.equal(delivery[0]!.args.amount, 20_039_628_763_961_158_446_080_716n);
});

test('the sell settles in the opposite direction', () => {
  const breakdown = breakdownFromDecoded(decodedStage('permit-sell'));
  assert.equal(breakdown.buying, false);
  assert.equal(breakdown.phase, 'market');
  assert.equal(breakdown.walletOutput, breakdown.principal - breakdown.fee);
  assert.equal(breakdown.balanced, true);
});
