#!/usr/bin/env node
/**
 * Read a project token and its on-chain issuance record.
 *
 *   npm run example:token
 *   npm run example:token -- 0xYourToken
 *
 * Reads only: no wallet, no key, no signature.
 */
import { createFlixClient } from '../sdk/src/index.ts';
import { deploymentLabel, heading, resolveTokenArg, row, tokens, usdc } from './_shared.ts';

const address = resolveTokenArg();
const flix = createFlixClient({ deployment: 'demonstration' });

const token = await flix.getToken(address);
const curve = await flix.getCurveState(address);

console.log('Flix token inspection');
console.log(`Deployment: ${deploymentLabel()}`);

heading('Token');
row('Address', token.address);
row('Name', token.name);
row('Symbol', token.symbol);
row('Decimals', String(token.decimals));
row('Total supply', `${tokens(token.totalSupply)} ${token.symbol}`);
row('Metadata URI', token.contractUri || '(none)');

heading('Issuance');
row('Issuer', token.issuer);
row('Curve', token.curve);
row('Metadata commitment', token.metadataHash);
row('Media commitment', token.mediaHash);
row('Status', token.graduated ? 'graduated to a Uniswap v4 pool' : 'on the bonding curve');

heading('Curve');
row('Virtual USDC', `${usdc(curve.virtualUsdc)} USDC`);
row('Sale inventory', `${tokens(curve.inventory)} ${token.symbol} of ${tokens(curve.saleTokens)}`);
row('Reserve', `${usdc(curve.reserve)} USDC`);
row('Graduation target', `${usdc(curve.targetPrincipal)} USDC principal`);
row('Progress', `${(curve.progressBps / 100).toFixed(2)}%`);
row('Buy fee', `${curve.currentBuyFeeBps} bps (base ${curve.baseFeeBps} bps)`);
if (!curve.graduated) {
  row('Spot price', `${usdc(curve.spotPriceX18)} USDC per token (scaled 1e18)`);
} else {
  row('Pool USDC seeded', `${usdc(curve.lpUsdc)} USDC`);
  row('Pool tokens seeded', tokens(curve.lpTokensSeeded));
}
