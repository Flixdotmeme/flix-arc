import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { Address, PublicClient } from 'viem';
import { inspectSellApproval, readAllowance } from '../sdk/src/allowance.ts';
import { DEMONSTRATION_DEPLOYMENT } from '../sdk/src/deployments.ts';
import { buildDecodedTransaction } from '../sdk/src/events.ts';
import { breakdownFromDecoded } from '../sdk/src/settlement.ts';
import { loadEvidence, evidenceTransaction } from '../verification/lib/evidence.ts';
import { WALKTHROUGH_CURVE, WALKTHROUGH_TOKEN } from '../verification/walkthrough.ts';

const owner = '0x995E67E1d488Bae99977c13eeBeE7F2E8EFa7289' as Address;

interface StubState {
  readonly tokenAllowance: bigint;
  readonly usdcAllowance: bigint;
  readonly usdcBalance?: bigint;
  readonly tokenBalance?: bigint;
}

function allowanceStub(state: StubState): PublicClient {
  return {
    readContract: async ({ functionName, address }: { functionName: string; address: Address }) => {
      if (functionName === 'allowance') {
        return address.toLowerCase() === DEMONSTRATION_DEPLOYMENT.usdc.toLowerCase()
          ? state.usdcAllowance
          : state.tokenAllowance;
      }
      if (functionName === 'balanceOf') {
        return address.toLowerCase() === DEMONSTRATION_DEPLOYMENT.usdc.toLowerCase()
          ? (state.usdcBalance ?? 0n)
          : (state.tokenBalance ?? 0n);
      }
      return 0n;
    },
  } as unknown as PublicClient;
}

test('a zero allowance offers a permit path and an approve path', async () => {
  const report = await inspectSellApproval(
    allowanceStub({ tokenAllowance: 0n, usdcAllowance: 0n }),
    DEMONSTRATION_DEPLOYMENT,
    owner,
    WALKTHROUGH_TOKEN,
  );
  assert.equal(report.requiresApproval, true);
  assert.deepEqual(report.paths, ['permit-and-sell', 'approve-then-sell']);
  assert.match(report.explanation, /EIP-2612 permit/);
});

test('an allowance below the sell amount still requires authorisation', async () => {
  const report = await inspectSellApproval(
    allowanceStub({ tokenAllowance: 5n, usdcAllowance: 0n }),
    DEMONSTRATION_DEPLOYMENT,
    owner,
    WALKTHROUGH_TOKEN,
    10n,
  );
  assert.equal(report.canSellWithExistingAllowance, false);
  assert.equal(report.requiresApproval, true);
});

test('an allowance covering the sell amount allows a direct sell', async () => {
  const report = await inspectSellApproval(
    allowanceStub({ tokenAllowance: 10n, usdcAllowance: 0n }),
    DEMONSTRATION_DEPLOYMENT,
    owner,
    WALKTHROUGH_TOKEN,
    10n,
  );
  assert.equal(report.canSellWithExistingAllowance, true);
  assert.deepEqual(report.paths, ['existing-allowance']);
});

test('the router is always the spender, never an arbitrary address', async () => {
  const report = await inspectSellApproval(
    allowanceStub({ tokenAllowance: 0n, usdcAllowance: 1n }),
    DEMONSTRATION_DEPLOYMENT,
    owner,
    WALKTHROUGH_TOKEN,
  );
  assert.equal(report.router, DEMONSTRATION_DEPLOYMENT.router);
});

test('readAllowance reads the token and USDC allowances separately', async () => {
  const allowances = await readAllowance(
    allowanceStub({ tokenAllowance: 7n, usdcAllowance: 11n }),
    DEMONSTRATION_DEPLOYMENT,
    owner,
    WALKTHROUGH_TOKEN,
  );
  assert.deepEqual(allowances, { tokenAllowance: 7n, usdcAllowance: 11n });
});

test('the permit sell leaves no allowance to reuse', () => {
  const evidence = loadEvidence();
  const transaction = evidenceTransaction(evidence, 'permit-sell');
  const decoded = buildDecodedTransaction(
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
  const approval = decoded.events.find((event) => event.eventName === 'Approval');
  assert.ok(approval);
  assert.equal(approval.args.amount, 707_721_638_709_660_553_946_373_422n);
  assert.equal(evidence.historical.permitAllowance.before, '0');
  assert.equal(evidence.historical.permitAllowance.after, '0');
  const breakdown = breakdownFromDecoded(decoded);
  assert.equal(breakdown.buying, false);
  assert.equal(breakdown.walletInput, 707_721_638_709_660_553_946_373_422n);
});
