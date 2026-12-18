#!/usr/bin/env node
/**
 * Print the bonding curve of a token, including the quote the curve would give
 * for a 100 USDC buy right now.
 *
 *   npm run example:curve
 */
import { createFlixClient } from '../sdk/src/index.ts';
import { deploymentLabel, heading, resolveTokenArg, row, tokens, usdc } from './_shared.ts';

const address = resolveTokenArg();
const flix = createFlixClient({ deployment: 'demonstration' });
const curve = await flix.getCurveState(address);

console.log('Flix bonding curve');
console.log(`Deployment: ${deploymentLabel()}`);

heading('State');
row('Curve', curve.curve);
row('Token', curve.token);
row('Issuer', curve.issuer);
row('Graduated', String(curve.graduated));
row('Reserve', `${usdc(curve.reserve)} USDC`);
row('Inventory', tokens(curve.inventory));
row('Tokens sold', tokens(curve.tokensSold));
row('Progress', `${(curve.progressBps / 100).toFixed(2)}%`);

heading('Quote for a 100 USDC buy');
try {
  const quote = await flix.quoteBuy(address, 100_000_000n);
  row('Market quote', quote.isMarket ? 'Uniswap v4 pool' : 'bonding curve');
  row('Wallet pays', `${usdc(quote.amountIn)} USDC`);
  row('Principal', `${usdc(quote.principal)} USDC`);
  row('Fee', `${usdc(quote.fee)} USDC (${quote.feeBps} bps)`);
  row('Refund', `${usdc(quote.refund)} USDC`);
  if (quote.isMarket) {
    row('Tokens out', tokens(quote.amountOut));
  } else {
    row('Tokens out', tokens(quote.amountOut));
  }
} catch (error) {
  console.log(`  quote unavailable: ${error instanceof Error ? error.message : String(error)}`);
}
