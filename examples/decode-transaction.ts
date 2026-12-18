#!/usr/bin/env node
/**
 * Decode a real Flix transaction into role-attributed events and, when it is a
 * trade, into its USDC settlement breakdown.
 *
 *   npm run example:transaction
 *   npm run example:transaction -- 0xHash
 */
import { createFlixClient } from '../sdk/src/index.ts';
import { deploymentLabel, heading, row, tokens, usdc } from './_shared.ts';
import { WALKTHROUGH_STAGES } from '../verification/walkthrough.ts';
import { isFlixError } from '../sdk/src/errors.ts';

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
const hash = (args[0] ?? WALKTHROUGH_STAGES[2]!.hash) as `0x${string}`;
if (!/^0x[0-9a-fA-F]{64}$/.test(hash)) {
  console.error('Usage: npm run example:transaction -- 0xHash');
  process.exit(2);
}

const flix = createFlixClient({ deployment: 'demonstration' });
const decoded = await flix.decodeTransaction(hash);

console.log('Flix transaction decoding');
console.log(`Deployment: ${deploymentLabel()}`);
row('Hash', decoded.hash);
row('Block', decoded.blockNumber.toString());
row('Status', decoded.status);
row('Sender', decoded.from);
row('Call', decoded.functionSelector ?? '(none)');

heading('Protocol events');
for (const event of decoded.events) {
  console.log(`  ${event.role.padEnd(11)} ${event.eventName}`);
}
if (decoded.externalLogs > 0) {
  console.log(`  (${decoded.externalLogs} non-protocol logs ignored)`);
}

try {
  const breakdown = await flix.decodeFeeBreakdown(hash);
  heading('USDC settlement');
  row('Phase', breakdown.phase);
  row('Wallet paid', `${usdc(breakdown.walletInput)} USDC`);
  row('Principal', `${usdc(breakdown.principal)} USDC`);
  row('Fee', `${usdc(breakdown.fee)} USDC`);
  row('  liquidity', `${usdc(breakdown.feeSplit.liquidity)} USDC`);
  row('  issuer', `${usdc(breakdown.feeSplit.issuer)} USDC`);
  row('  referral pool', `${usdc(breakdown.feeSplit.referralPool)} USDC`);
  row('  platform', `${usdc(breakdown.feeSplit.platform)} USDC`);
  row('Wallet received', breakdown.buying ? `${tokens(breakdown.walletOutput)} tokens` : `${usdc(breakdown.walletOutput)} USDC`);
  row('Balanced', String(breakdown.balanced));
  for (const entry of breakdown.checks) {
    console.log(`  ${entry.ok ? 'ok  ' : 'FAIL'} ${entry.label}: ${entry.detail}`);
  }
} catch (error) {
  if (!(isFlixError(error)) && !(error instanceof Error)) throw error;
  console.log('');
  console.log(`  not a trade transaction: ${error instanceof Error ? error.message : String(error)}`);
}
