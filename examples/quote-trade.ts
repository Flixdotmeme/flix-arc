#!/usr/bin/env node
/**
 * Compare a buy quote with and without price impact.
 *
 *   npm run example:quote
 */
import { createFlixClient } from '../sdk/src/index.ts';
import { deploymentLabel, heading, price, resolveTokenArg, row, tokens, usdc } from './_shared.ts';

const address = resolveTokenArg();
const flix = createFlixClient({ deployment: 'demonstration' });
const budget = 100_000_000n;

const quote = await flix.quoteBuyWithImpact(address, budget);

console.log('Flix trade quote');
console.log(`Deployment: ${deploymentLabel()}`);

heading(`Buy ${usdc(budget)} USDC`);
row('Execution venue', quote.isMarket ? 'Uniswap v4 pool' : 'bonding curve');
row('Principal', `${usdc(quote.principal)} USDC`);
row('Fee', `${usdc(quote.fee)} USDC (${quote.feeBps} bps)`);
row('Wallet pays', `${usdc(quote.amountIn)} USDC`);
row('Refund', `${usdc(quote.refund)} USDC`);
row('Tokens out', tokens(quote.amountOut));

heading('Price');
row('Spot before', price(quote.spotPriceX18));
row('Execution price', price(quote.executionPriceX18));
row('Spot after', price(quote.postPriceX18));
row('Price impact', `${(quote.priceImpactBps / 100).toFixed(2)}%`);
row('USDC pool depth', `${usdc(quote.poolUsdcLiquidity)} USDC`);
if (quote.sniperWindowEndsAt > 0n) {
  row('Anti-sniper window', `ends at ${new Date(Number(quote.sniperWindowEndsAt) * 1000).toISOString()}`);
}
