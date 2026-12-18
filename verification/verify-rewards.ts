#!/usr/bin/env node
/**
 * Issuer reward verification.
 *
 *   npm run verify:rewards
 */
import { runCommand } from './lib/cli.ts';
import { runRewardChecks } from './checks/rewards.ts';
import type { VerifyContext } from './lib/context.ts';

await runCommand({
  title: 'Flix Protocol\nIssuer Reward Verification',
  usage: 'npm run verify:rewards --',
  description: 'Checks the creator fee claim end to end, from the accrued balance to the USDC payout.',
  async groups(context: VerifyContext) {
    return [{ title: 'Issuer reward claim', checks: await runRewardChecks(context) }];
  },
});
