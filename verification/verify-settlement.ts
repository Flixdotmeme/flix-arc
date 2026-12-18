#!/usr/bin/env node
/**
 * Settlement verification for the 100 USDC market purchase.
 *
 *   npm run verify:settlement
 */
import { runCommand } from './lib/cli.ts';
import { runSettlementChecks } from './checks/settlement.ts';
import type { VerifyContext } from './lib/context.ts';

await runCommand({
  title: 'Flix Protocol\nUSDC Settlement Verification',
  usage: 'npm run verify:settlement --',
  description: 'Recomputes the fee split of the published 100 USDC purchase and checks that no fee is counted twice.',
  async groups(context: VerifyContext) {
    return [{ title: '100 USDC market purchase', checks: await runSettlementChecks(context) }];
  },
});
