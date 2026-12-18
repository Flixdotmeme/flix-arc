#!/usr/bin/env node
/**
 * Token lifecycle verification: issuance and automatic graduation.
 *
 *   npm run verify:lifecycle
 */
import { runCommand } from './lib/cli.ts';
import { runGraduationChecks, runIssuanceChecks } from './checks/lifecycle.ts';
import type { VerifyContext } from './lib/context.ts';

await runCommand({
  title: 'Flix Protocol\nToken Lifecycle Verification',
  usage: 'npm run verify:lifecycle --',
  description: 'Checks the issuance transaction and the graduation that moved the token into a Uniswap v4 pool.',
  async groups(context: VerifyContext) {
    return [
      { title: 'Issuance', checks: await runIssuanceChecks(context) },
      { title: 'Graduation', checks: await runGraduationChecks(context) },
    ];
  },
});
