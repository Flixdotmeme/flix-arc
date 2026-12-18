#!/usr/bin/env node
/**
 * Full Arc Testnet verification for the Flix Protocol.
 *
 *   npm run verify:arc
 *   npm run verify:arc -- --offline
 */
import { runCommand } from './lib/cli.ts';
import { runDeploymentChecks, runNetworkChecks } from './checks/network.ts';
import { runGraduationChecks, runIssuanceChecks } from './checks/lifecycle.ts';
import { runSettlementChecks } from './checks/settlement.ts';
import { runPermitChecks } from './checks/permit.ts';
import { runRewardChecks } from './checks/rewards.ts';
import { runCompoundingChecks } from './checks/compounding.ts';
import type { VerifyContext } from './lib/context.ts';

await runCommand({
  title: 'Flix Protocol\nArc Testnet Verification',
  usage: 'npm run verify:arc --',
  description:
    'Checks the published deployments, the six walkthrough transactions and the accounting they imply.',
  async groups(context: VerifyContext) {
    return [
      { title: 'Network', checks: await runNetworkChecks(context) },
      { title: 'Protocol deployments', checks: await runDeploymentChecks(context) },
      { title: 'Token lifecycle', checks: [...(await runIssuanceChecks(context)), ...(await runGraduationChecks(context))] },
      { title: 'Trading and settlement', checks: await runSettlementChecks(context) },
      { title: 'Approvals', checks: await runPermitChecks(context) },
      { title: 'Issuer rewards', checks: await runRewardChecks(context) },
      { title: 'Liquidity compounding', checks: await runCompoundingChecks(context) },
    ];
  },
});
