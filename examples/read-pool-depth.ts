#!/usr/bin/env node
/**
 * Read the Uniswap v4 pool of a graduated token and the USDC depth on the USDC
 * side of its active range.
 *
 *   npm run example:pool
 */
import { createFlixClient } from '../sdk/src/index.ts';
import { deploymentLabel, heading, resolveTokenArg, row, tokens, usdc } from './_shared.ts';

const address = resolveTokenArg();
const flix = createFlixClient({ deployment: 'demonstration' });
const pool = await flix.getMarketPool(address);
const depth = await flix.getPoolDepth(address);

console.log('Flix market pool');
console.log(`Deployment: ${deploymentLabel()}`);

heading('Pool');
row('Pool id', pool.poolId);
row('Pool id derived', pool.derivedPoolId);
row('Ids agree', String(pool.poolIdMatches));
row('Currency 0', pool.poolKey.currency0);
row('Currency 1', pool.poolKey.currency1);
row('Fee', `${pool.poolKey.fee} (protocol fee is taken by the hook)`);
row('Tick spacing', String(pool.poolKey.tickSpacing));
row('Hook', pool.poolKey.hooks);
row('Sqrt price', pool.sqrtPriceX96.toString());
row('USDC per token', usdc(pool.spotPriceX18));

heading('Liquidity');
row('Initial seed', pool.initialLiquidity.toString());
row('Compounded', pool.compoundedLiquidity.toString());
row('Total locked', pool.totalLockedLiquidity.toString());
row('USDC side depth', `${usdc(depth.usdcDepth)} USDC`);

heading('Compounding');
const compounding = await flix.getCompoundingState(address);
row('Pending USDC', `${usdc(compounding.pendingUsdc)} USDC`);
row('Threshold', `${usdc(compounding.minCompoundUsdc)} USDC`);
row('Threshold reached', String(compounding.thresholdReached));
row('Deployable now', `${usdc(compounding.deployableUsdc)} USDC`);
row('Pending tokens', tokens(compounding.pendingTokens));
