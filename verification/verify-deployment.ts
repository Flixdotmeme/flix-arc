#!/usr/bin/env node
/**
 * Deployment verification: manifests, runtime code hashes and cross-contract wiring.
 *
 *   npm run verify:deployment
 */
import { runCommand } from './lib/cli.ts';
import { runDeploymentChecks, runNetworkChecks } from './checks/network.ts';
import type { VerifyContext } from './lib/context.ts';

await runCommand({
  title: 'Flix Protocol\nArc Testnet Deployment Verification',
  usage: 'npm run verify:deployment --',
  description: 'Checks the published deployment manifests against the chain: addresses, runtime code hashes, wiring and parameters.',
  async groups(context: VerifyContext) {
    return [
      { title: 'Network', checks: await runNetworkChecks(context) },
      { title: 'Protocol deployments', checks: await runDeploymentChecks(context) },
    ];
  },
});
