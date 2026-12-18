/**
 * Liquidity compounding checks.
 *
 * The hook keeps 0.20% of every market trade as USDC. Once the pool has at
 * least the protocol threshold, anyone can compound that balance into more
 * permanently locked liquidity. The accounting must be exact: what leaves the
 * compounding budget is what the internal swap and the liquidity position take.
 */
import { toFunctionSelector } from 'viem';
import { bigintArg, eventNamed } from '../../sdk/src/events.ts';
import { issuanceHookAbi } from '../../sdk/src/abis.ts';
import { fail, pass, unavailable, type Check } from '../lib/report.ts';
import { equalsAddress, tokenAmount, usdc } from '../lib/format.ts';
import { historicalValue, loadStage, requireLive, type VerifyContext } from '../lib/context.ts';
import { PUBLISHED_FIGURES } from '../walkthrough.ts';

const COMPOUND_SELECTOR = toFunctionSelector('compoundPoolLiquidity((address,address,uint24,int24,address),uint128)');

export async function runCompoundingChecks(context: VerifyContext): Promise<Check[]> {
  const checks: Check[] = [];
  const source = context.mode === 'live' ? 'live' : 'evidence';
  const decoded = await loadStage(context, 'compounding');
  const published = PUBLISHED_FIGURES.compounding;

  checks.push(
    decoded.status === 'success'
      ? pass(source, 'compound-receipt', 'Compounding transaction succeeded', `block ${decoded.blockNumber}`)
      : fail(source, 'compound-receipt', 'Compounding transaction succeeded', `status ${decoded.status}`),
  );
  checks.push(
    decoded.functionSelector === COMPOUND_SELECTOR
      ? pass(source, 'compound-selector', 'Transaction called the permissionless compounding entrypoint', COMPOUND_SELECTOR)
      : fail(source, 'compound-selector', 'Transaction called the permissionless compounding entrypoint', String(decoded.functionSelector)),
  );

  const compounded = eventNamed(decoded, 'LiquidityCompounded');
  if (!compounded) {
    checks.push(fail(source, 'compound-event', 'The hook emitted LiquidityCompounded', 'event missing'));
    return checks;
  }
  checks.push(
    compounded.role === 'hook' && equalsAddress(compounded.args.poolId as string, context.evidence.actors.poolId)
      ? pass(source, 'compound-event', 'The hook compounded the published pool', compounded.contract)
      : fail(source, 'compound-event', 'The hook compounded the published pool', `role ${compounded.role}, pool ${String(compounded.args.poolId)}`),
  );

  const usdcUsed = bigintArg(compounded, 'usdcUsed');
  const tokensUsed = bigintArg(compounded, 'tokensUsed');
  const liquidityAdded = bigintArg(compounded, 'liquidityAdded');
  checks.push(
    usdcUsed === published.usdcUsed &&
      tokensUsed === published.tokensUsed &&
      liquidityAdded === published.liquidityAdded
      ? pass(
          source,
          'compound-amounts',
          'Compounded amounts match the published figures',
          `${usdc(usdcUsed)} USDC and ${tokenAmount(tokensUsed)} tokens added ${liquidityAdded} liquidity units`,
        )
      : fail(
          source,
          'compound-amounts',
          'Compounded amounts match the published figures',
          `${usdc(usdcUsed)} USDC, ${tokensUsed} tokens, ${liquidityAdded} liquidity units`,
        ),
  );

  // The internal swap converts half the budget into tokens; the liquidity
  // position then consumes both sides. Nothing may be counted twice.
  const swap = decoded.events.find((event) => event.role === 'poolManager' && event.eventName === 'Swap');
  // The hook pays USDC into the pool, so its amount0 delta is negative.
  const swapUsdcRaw = swap ? bigintArg(swap, 'amount0') : null;
  const swapUsdc = swapUsdcRaw === null ? null : swapUsdcRaw < 0n ? -swapUsdcRaw : swapUsdcRaw;
  const recorded = context.evidence.historical.compoundingBudget;
  let liveBefore: bigint | null = null;
  let liveAfter: bigint | null = null;
  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    [liveBefore, liveAfter] = await Promise.all([
      flix.publicClient.readContract({
        address: flix.deployment.hook,
        abi: issuanceHookAbi,
        functionName: 'lpCompoundingUsdc',
        args: [context.evidence.actors.poolId],
        blockNumber: BigInt(recorded.beforeBlock),
      }),
      flix.publicClient.readContract({
        address: flix.deployment.hook,
        abi: issuanceHookAbi,
        functionName: 'lpCompoundingUsdc',
        args: [context.evidence.actors.poolId],
        blockNumber: BigInt(recorded.afterBlock),
      }),
    ]);
  }
  const before = historicalValue(context, recorded.before, liveBefore);
  const after = historicalValue(context, recorded.after, liveAfter);
  const stateSource = context.mode === 'live' ? 'live' : 'evidence';

  checks.push(
    before.value === published.budgetBefore && after.value === published.budgetAfter
      ? pass(
          stateSource,
          'compound-budget',
          'The compounding budget carried the published balance before and after',
          `${usdc(before.value)} USDC before, ${usdc(after.value)} USDC left`,
        )
      : fail(
          stateSource,
          'compound-budget',
          'The compounding budget carried the published balance before and after',
          `${usdc(before.value)} USDC before, ${usdc(after.value)} USDC left`,
        ),
  );

  const consumed = before.value - after.value;
  checks.push(
    swapUsdc !== null && consumed === swapUsdc + usdcUsed && consumed === published.budgetBefore - published.budgetAfter
      ? pass(
          stateSource,
          'compound-conservation',
          'Budget consumption equals the internal swap plus the liquidity position',
          `${usdc(swapUsdc)} swapped + ${usdc(usdcUsed)} into liquidity = ${usdc(consumed)} consumed`,
        )
      : fail(
          stateSource,
          'compound-conservation',
          'Budget consumption equals the internal swap plus the liquidity position',
          swapUsdc === null ? 'no pool Swap event in the receipt' : `${usdc(consumed)} consumed against ${usdc(swapUsdc)} + ${usdc(usdcUsed)}`,
        ),
  );

  const graduationAt = BigInt(context.evidence.blockTimestamps.graduation ?? '0');
  const compoundingAt = BigInt(context.evidence.blockTimestamps.compounding ?? '0');
  checks.push(
    compoundingAt - graduationAt >= 300n
      ? pass(
          source,
          'compound-twap-window',
          'Compounding happened after the minimum TWAP observation window',
          `${compoundingAt - graduationAt}s after graduation (minimum 300s)`,
        )
      : fail(
          source,
          'compound-twap-window',
          'Compounding happened after the minimum TWAP observation window',
          `${compoundingAt - graduationAt}s after graduation`,
        ),
  );

  if (context.mode === 'live') {
    const { flix } = requireLive(context);
    const state = await flix.getCompoundingState(context.evidence.actors.token);
    checks.push(
      state.compoundedLiquidity === published.liquidityAdded
        ? pass(
            source,
            'compound-locked-liquidity',
            'The hook reports the compounded liquidity as locked',
            `${state.compoundedLiquidity} compounded on top of ${state.initialLiquidity} initial units`,
          )
        : fail(
            source,
            'compound-locked-liquidity',
            'The hook reports the compounded liquidity as locked',
            `${state.compoundedLiquidity} compounded units`,
          ),
    );
    checks.push(
      state.totalLockedLiquidity === state.initialLiquidity + state.compoundedLiquidity
        ? pass(
            source,
            'compound-total-liquidity',
            'Total locked liquidity equals the initial seed plus compounding',
            `${state.totalLockedLiquidity} units`,
          )
        : fail(
            source,
            'compound-total-liquidity',
            'Total locked liquidity equals the initial seed plus compounding',
            `${state.totalLockedLiquidity} != ${state.initialLiquidity} + ${state.compoundedLiquidity}`,
          ),
    );
  } else {
    checks.push(
      unavailable(source, 'compound-locked-liquidity', 'The hook reports the compounded liquidity as locked', 'requires a live RPC read'),
    );
  }

  return checks;
}
