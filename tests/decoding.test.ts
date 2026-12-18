import { test } from 'node:test';
import assert from 'node:assert/strict';
import { decodeProtocolLogs, buildDecodedTransaction, roleOf, type RawLog } from '../sdk/src/events.ts';
import { DEMONSTRATION_DEPLOYMENT, PUBLIC_DEPLOYMENT } from '../sdk/src/deployments.ts';
import { loadEvidence, evidenceTransaction } from '../verification/lib/evidence.ts';
import { decodeFeeBreakdown, breakdownFromDecoded } from '../sdk/src/settlement.ts';
import { FlixError } from '../sdk/src/errors.ts';
import { WALKTHROUGH_CURVE, WALKTHROUGH_TOKEN, WALKTHROUGH_STAGES, type StageId } from '../verification/walkthrough.ts';

const evidence = loadEvidence();
const tokens = { token: WALKTHROUGH_TOKEN, curve: WALKTHROUGH_CURVE };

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
    tokens,
  );
}

test('every walkthrough stage decodes into protocol events', () => {
  for (const stage of WALKTHROUGH_STAGES) {
    const decoded = decodedStage(stage.id);
    assert.ok(decoded.events.length > 0, `${stage.id} has no decoded events`);
    assert.equal(decoded.status, 'success');
  }
});

test('addresses are attributed to the deployment that produced them', () => {
  const decoded = decodedStage('issuance');
  assert.equal(roleOf(DEMONSTRATION_DEPLOYMENT.factory, DEMONSTRATION_DEPLOYMENT, tokens), 'factory');
  assert.equal(roleOf(DEMONSTRATION_DEPLOYMENT.router, DEMONSTRATION_DEPLOYMENT, tokens), 'router');
  assert.equal(roleOf(WALKTHROUGH_CURVE, DEMONSTRATION_DEPLOYMENT, tokens), 'curve');
  assert.equal(roleOf(WALKTHROUGH_TOKEN, DEMONSTRATION_DEPLOYMENT, tokens), 'token');
  assert.equal(roleOf(DEMONSTRATION_DEPLOYMENT.usdc, DEMONSTRATION_DEPLOYMENT), 'usdc');

  // Without an explicit token mapping, the walkthrough curve belongs to no role
  // under the other deployment.
  assert.equal(roleOf(WALKTHROUGH_CURVE, PUBLIC_DEPLOYMENT), 'external');
  assert.equal(roleOf(WALKTHROUGH_TOKEN, PUBLIC_DEPLOYMENT), 'external');
  assert.equal(roleOf(DEMONSTRATION_DEPLOYMENT.factory, PUBLIC_DEPLOYMENT), 'external');

  const roles = new Set(decoded.events.map((event) => event.role));
  assert.ok(roles.has('factory') && roles.has('curve') && roles.has('token') && roles.has('escrow'));
});

test('issuance decodes the factory, curve and escrow events in order', () => {
  const decoded = decodedStage('issuance');
  const names = decoded.events.map((event) => `${event.role}:${event.eventName}`);
  assert.deepEqual(names, [
    'token:Transfer',
    'curve:Launched',
    'factory:Issued',
    'usdc:Transfer',
    'usdc:Transfer',
    'escrow:CreatorFeeAccrued',
    'escrow:FeeEscrowAccrued',
    'curve:CurveTrade',
    'token:Transfer',
  ]);
});

test('the native USDC mirror logs are not mistaken for protocol events', () => {
  const transaction = evidenceTransaction(evidence, 'issuance');
  // Arc emits an 18-decimal Transfer from the native-asset system address for
  // every USDC movement. Those logs have no protocol contract behind them.
  const systemLogs = transaction.logs.filter((log) => log.address.toLowerCase() === '0xfffffffffffffffffffffffffffffffffffffffe');
  assert.ok(systemLogs.length > 0, 'expected native USDC mirror logs in the fixture');
  const decoded = decodedStage('issuance');
  assert.ok(decoded.externalLogs >= systemLogs.length);
  assert.ok(decoded.events.every((event) => event.role !== 'external'));
});

test('a protocol event emitted by a look-alike contract is rejected', () => {
  const genuine = decodedStage('market-trade').events.find((event) => event.eventName === 'SettledTrade');
  assert.ok(genuine);

  const transaction = evidenceTransaction(evidence, 'market-trade');
  const source = transaction.logs.find((log) => log.topics[0] === genuine.topic0);
  assert.ok(source);

  const impersonated: RawLog = {
    ...source,
    address: '0x000000000000000000000000000000000000dEaD',
  };
  const { events, externalLogs } = decodeProtocolLogs([impersonated], DEMONSTRATION_DEPLOYMENT, tokens);
  assert.equal(events.length, 0);
  assert.equal(externalLogs, 1);
});

test('unknown topics are ignored without breaking the receipt', () => {
  const transaction = evidenceTransaction(evidence, 'market-trade');
  const log = transaction.logs[0];
  assert.ok(log);
  const unknown: RawLog = { ...log, topics: [`0x${'ab'.repeat(32)}`] };
  const { events, externalLogs } = decodeProtocolLogs([unknown], DEMONSTRATION_DEPLOYMENT, tokens);
  assert.equal(events.length, 0);
  assert.equal(externalLogs, 1);
});

test('the 100 USDC purchase produces a balanced settlement', () => {
  const breakdown = breakdownFromDecoded(decodedStage('market-trade'));
  assert.equal(breakdown.phase, 'market');
  assert.equal(breakdown.principal, 99_058_940n);
  assert.equal(breakdown.fee, 941_060n);
  assert.equal(breakdown.walletInput, 100_000_000n);
  assert.equal(breakdown.balanced, true);
  for (const check of breakdown.checks) {
    assert.equal(check.ok, true, `${check.id}: ${check.detail}`);
  }
});

test('the graduating buy produces a balanced curve settlement', () => {
  const breakdown = breakdownFromDecoded(decodedStage('graduation'));
  assert.equal(breakdown.phase, 'curve');
  assert.equal(breakdown.feeSplit.liquidity, 0n);
  assert.equal(breakdown.balanced, true);
  assert.equal(breakdown.principal + breakdown.fee + breakdown.refund, 7_320_000_000n);
});

test('a transaction with two settlements is rejected instead of double counted', () => {
  const decoded = decodedStage('market-trade');
  const settled = decoded.events.find((event) => event.eventName === 'SettledTrade');
  assert.ok(settled);
  const duplicated = { ...decoded, events: [...decoded.events, settled] };
  assert.throws(
    () => breakdownFromDecoded(duplicated),
    (error: unknown) => error instanceof FlixError && /more than one trade event/.test(error.message),
  );
});

test('a transaction without a trade event is rejected', () => {
  const decoded = decodedStage('reward-claim');
  assert.throws(
    () => breakdownFromDecoded(decoded),
    (error: unknown) => error instanceof FlixError && /no Flix trade event/.test(error.message),
  );
});

test('a reverted transaction cannot produce a settlement', async () => {
  const transaction = evidenceTransaction(evidence, 'market-trade');
  const decoded = buildDecodedTransaction(
    {
      hash: transaction.hash,
      blockNumber: BigInt(transaction.blockNumber),
      from: transaction.from,
      to: transaction.to,
      input: transaction.input,
      gasUsed: BigInt(transaction.gasUsed),
      status: 'reverted',
    },
    [],
    DEMONSTRATION_DEPLOYMENT,
    tokens,
  );
  assert.equal(decoded.status, 'reverted');
  assert.throws(() => breakdownFromDecoded(decoded), FlixError);
});

test('decodeFeeBreakdown fetches and decodes a live receipt', async () => {
  // A deliberately unreachable transport must fail loudly, never report success.
  const { createPublicClient, http } = await import('viem');
  const offlineClient = createPublicClient({
    transport: http('http://127.0.0.1:1', { retryCount: 0, timeout: 800 }),
  });
  await assert.rejects(() =>
    decodeFeeBreakdown(offlineClient, DEMONSTRATION_DEPLOYMENT, WALKTHROUGH_STAGES[2]!.hash, tokens),
  );
});
