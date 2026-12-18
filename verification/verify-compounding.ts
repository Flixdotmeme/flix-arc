#!/usr/bin/env node
/**
 * Liquidity compounding verification.
 *
 *   npm run verify:compounding
 */
import { runCommand } from './lib/cli.ts';
import { runCompoundingChecks } from './checks/compounding.ts';
import type { VerifyContext } from './lib/context.ts';

await runCommand({
  title: 'Flix Protocol\nLiquidity Compounding Verification',
  usage: 'npm run verify:compounding --',
  description: 'Checks that retained market fees became permanently locked pool liquidity without double counting.',
  async groups(context: VerifyContext) {
    return [{ title: 'Liquidity compounding', checks: await runCompoundingChecks(context) }];
  },
});
