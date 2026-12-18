import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildDecodedTransaction } from '../sdk/src/events.ts';
import { DEMONSTRATION_DEPLOYMENT } from '../sdk/src/deployments.ts';
import { derivePoolId, usdcPerTokenX18 } from '../sdk/src/market.ts';
import { curveSpotPriceX18 } from '../sdk/src/curve.ts';
import { loadEvidence, evidenceTransaction } from '../verification/lib/evidence.ts';
import {
  PUBLISHED_FIGURES,
  WALKTHROUGH_CURVE,
  WALKTHROUGH_POOL_ID,
  WALKTHROUGH_STAGES,
  WALKTHROUGH_TOKEN,
  type StageId,
} from '../verification/walkthrough.ts';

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

test('issuance binds the token to the issuer and records both commitments', () => {
  const issued = event('issuance', 'Issued');
  assert.equal(issued.args.token, evidence.actors.token);
  assert.equal(issued.args.issuer, evidence.actors.issuer);
  assert.match(String(issued.args.metadataHash), /^0x[0-9a-f]{64}$/);
  assert.match(String(issued.args.mediaHash), /^0x[0-9a-f]{64}$/);
  assert.notEqual(String(issued.args.metadataHash), String(issued.args.mediaHash));
});

test('the curve records a first buy with a conserved payment', () => {
  const trade = event('issuance', 'CurveTrade');
  const principal = trade.args.principal as bigint;
  const fee = trade.args.fee as bigint;
  const refund = trade.args.refund as bigint;
  assert.equal(principal + fee + refund, 1_000_000n);
  assert.equal(trade.args.buying, true);
  assert.equal(trade.args.reserveAfter, principal);
});

test('graduation splits the closing reserve exactly', () => {
  const graduated = event('graduation', 'Graduated');
  const trade = event('graduation', 'CurveTrade');
  const reserve = trade.args.reserveAfter as bigint;
  const lpUsdc = graduated.args.usdcSeeded as bigint;
  const fee = graduated.args.graduationFee as bigint;
  assert.equal(reserve, lpUsdc + fee);
  assert.equal(reserve, PUBLISHED_FIGURES.graduation.reserve);
  assert.equal(lpUsdc, PUBLISHED_FIGURES.graduation.lpUsdc);
  assert.equal(fee, PUBLISHED_FIGURES.graduation.graduationFee);
});

test('the graduating buy reports inventory zero and returns the excess budget', () => {
  const trade = event('graduation', 'CurveTrade');
  assert.equal(trade.args.inventoryAfter, 0n);
  const principal = trade.args.principal as bigint;
  const fee = trade.args.fee as bigint;
  const refund = trade.args.refund as bigint;
  assert.equal(principal + fee + refund, 7_320_000_000n);
  assert.ok(refund > 0n, 'a closing buy must refund the unspent budget');
});

test('graduation emits the pool, the seeded liquidity and the graduation fee', () => {
  const graduated = event('graduation', 'Graduated');
  const seeded = event('graduation', 'OfficialLiquiditySeeded');
  const fee = event('graduation', 'GraduationFeeAccrued');
  assert.equal(graduated.args.poolId, WALKTHROUGH_POOL_ID);
  assert.equal(seeded.args.poolId, WALKTHROUGH_POOL_ID);
  assert.equal(seeded.args.liquidity, graduated.args.liquidity);
  assert.equal(seeded.args.usdcSeeded, graduated.args.usdcSeeded);
  assert.equal(fee.args.amount, graduated.args.graduationFee);
  assert.equal(graduated.args.token, evidence.actors.token);
});

test('the pool id is the keccak256 of the pool key', () => {
  const key = {
    currency0: evidence.deployment.usdc,
    currency1: evidence.actors.token,
    fee: 0,
    tickSpacing: 60,
    hooks: evidence.deployment.hook,
  };
  assert.equal(derivePoolId(key).toLowerCase(), WALKTHROUGH_POOL_ID.toLowerCase());
});

test('the pool key is address sorted and matches the deployment hook', () => {
  const currency0 = evidence.deployment.usdc.toLowerCase() < evidence.actors.token.toLowerCase()
    ? evidence.deployment.usdc
    : evidence.actors.token;
  const currency1 = currency0 === evidence.deployment.usdc ? evidence.actors.token : evidence.deployment.usdc;
  const key = { currency0, currency1, fee: 0, tickSpacing: 60, hooks: evidence.deployment.hook };
  assert.equal(derivePoolId(key).toLowerCase(), WALKTHROUGH_POOL_ID.toLowerCase());
});

test('the graduation sqrt price implies the published seed ratio', () => {
  const graduated = event('graduation', 'Graduated');
  const sqrtPrice = graduated.args.sqrtPriceX96 as bigint;
  const price = usdcPerTokenX18(sqrtPrice, true);
  const lpUsdc = graduated.args.usdcSeeded as bigint;
  const lpTokens = graduated.args.tokensSeeded as bigint;
  // Price implied by the seed amounts, with the 1e12 decimal adjustment.
  const implied = (lpUsdc * 10n ** 30n) / lpTokens;
  const drift = price > implied ? price - implied : implied - price;
  assert.ok(drift * 10_000n < implied, `sqrt price ${price} vs seed ratio ${implied}`);
});

test('the curve spot price formula matches the constant product invariants', () => {
  const reserve = 3_565_551n;
  const inventory = 9_000_000_000_000_000_000_000_000n;
  const virtualUsdc = 4_800_000_000n;
  const virtualTokens = 1_200_000_000n * 10n ** 18n;
  const sale = 720_000_000n * 10n ** 18n;
  const price = curveSpotPriceX18(reserve, inventory, virtualUsdc, virtualTokens, sale);
  const expected = ((virtualUsdc + reserve) * 10n ** 30n) / (virtualTokens - sale + inventory);
  assert.equal(price, expected);
  assert.ok(price > 0n);
});

test('every walkthrough stage belongs to the walkthrough deployment', () => {
  for (const stage of WALKTHROUGH_STAGES) {
    const decoded = decodedStage(stage.id);
    assert.ok(
      decoded.to && decoded.to.toLowerCase() === evidence.deployment.router.toLowerCase() ||
        decoded.to?.toLowerCase() === evidence.deployment.hook.toLowerCase() ||
        decoded.to?.toLowerCase() === evidence.deployment.escrow.toLowerCase(),
      `${stage.id} was sent to ${String(decoded.to)}`,
    );
    assert.equal(decoded.blockNumber, BigInt(evidence.blocks[stage.id] ?? '0'));
  }
});
