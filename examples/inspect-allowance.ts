#!/usr/bin/env node
/**
 * Inspect the router allowances of a wallet and explain the available sell
 * paths.
 *
 *   npm run example:allowance -- 0xWallet [token]
 */
import { createFlixClient } from '../sdk/src/index.ts';
import { deploymentLabel, heading, resolveTokenArg, row, tokens, usdc } from './_shared.ts';

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
const ownerArg = args[0];
if (!ownerArg || !/^0x[0-9a-fA-F]{40}$/.test(ownerArg)) {
  console.error('Usage: npm run example:allowance -- 0xWallet [token]');
  process.exit(2);
}
const token = resolveTokenArg(args.slice(1));
const flix = createFlixClient({ deployment: 'demonstration' });
const report = await flix.inspectSellApproval(ownerArg as `0x${string}`, token);

console.log('Flix approval inspection');
console.log(`Deployment: ${deploymentLabel()}`);

heading('Wallet');
row('Owner', report.owner);
row('Token', report.token);
row('Router', report.router);
row('USDC balance', `${usdc(report.usdcBalance)} USDC`);
row('Token balance', tokens(report.tokenBalance));

heading('Allowances');
row('USDC to router', `${usdc(report.usdcAllowance)} USDC`);
row('Token to router', tokens(report.tokenAllowance));

heading('Sell path');
row('Needs authorisation', String(report.requiresApproval));
row('Paths', report.paths.join(', '));
console.log(`  ${report.explanation}`);
