#!/usr/bin/env node
/**
 * Read the issuer rewards of a token.
 *
 *   npm run example:rewards -- 0xIssuer [token]
 */
import { createFlixClient } from '../sdk/src/index.ts';
import { deploymentLabel, heading, resolveTokenArg, row, usdc } from './_shared.ts';

const args = process.argv.slice(2).filter((arg) => !arg.startsWith('-'));
let issuer = args[0];
if (!issuer) {
  const flixForLookup = createFlixClient({ deployment: 'demonstration' });
  const token = await flixForLookup.getToken(resolveTokenArg());
  issuer = token.issuer;
  console.log(`(issuer taken from the token: ${issuer})`);
}
if (!/^0x[0-9a-fA-F]{40}$/.test(issuer)) {
  console.error('Usage: npm run example:rewards -- 0xIssuer [token]');
  process.exit(2);
}

const token = resolveTokenArg(args.slice(1));
const flix = createFlixClient({ deployment: 'demonstration' });
const rewards = await flix.getIssuerRewards(issuer as `0x${string}`, token);
const escrow = await flix.getEscrowSummary();

console.log('Flix issuer rewards');
console.log(`Deployment: ${deploymentLabel()}`);

heading('Issuer');
row('Address', issuer);
row('Claimable now', `${usdc(rewards.claimable)} USDC`);
row('Accrued for token', `${usdc(rewards.tokenAccrued)} USDC`);
row('Referral claimed', `${usdc(rewards.referralClaimed)} USDC`);
row('Referral paused', String(rewards.referralPaused));

heading('Escrow');
row('Escrow', rewards.escrow);
row('USDC balance', `${usdc(escrow.usdcBalance)} USDC`);
row('ERC-6909 claims', `${usdc(escrow.erc6909Claims)} USDC`);
row('Total backing', `${usdc(escrow.totalBacking)} USDC`);
row('Total obligations', `${usdc(escrow.totalObligations)} USDC`);
row('Funded', String(escrow.funded));
