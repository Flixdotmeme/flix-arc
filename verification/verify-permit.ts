#!/usr/bin/env node
/**
 * Exact-amount permit verification for the sell transaction.
 *
 *   npm run verify:permit
 */
import { runCommand } from './lib/cli.ts';
import { runPermitChecks } from './checks/permit.ts';
import type { VerifyContext } from './lib/context.ts';

await runCommand({
  title: 'Flix Protocol\nExact-Amount Permit Verification',
  usage: 'npm run verify:permit --',
  description: 'Checks that a sell with an EIP-2612 permit authorises exactly the amount sold and leaves no allowance behind.',
  async groups(context: VerifyContext) {
    return [{ title: 'Exact-amount permit sell', checks: await runPermitChecks(context) }];
  },
});
