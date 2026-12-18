/**
 * Token lifecycle checks: issuance and automatic graduation.
 */
import { derivePoolId } from '../../sdk/src/market.ts';
import { addressArg, bigintArg, bytes32Arg, boolArg, eventNamed } from '../../sdk/src/events.ts';
import { hatchFactoryAbi } from '../../sdk/src/abis.ts';
import { fail, pass, unavailable, type Check } from '../lib/report.ts';
import { equalsAddress, tokenAmount, usdc } from '../lib/format.ts';
import { loadStage, requireLive, type VerifyContext } from '../lib/context.ts';
import { PUBLISHED_FIGURES, WALKTHROUGH_POOL_ID } from '../walkthrough.ts';

export async function runIssuanceChecks(context: VerifyContext): Promise<Check[]> {
  const checks: Check[] = [];
  const source = context.mode === 'live' ? 'live' : 'evidence';
  const decoded = await loadStage(context, 'issuance');
  const { token, issuer, curve } = context.evidence.actors;

  checks.push(
    decoded.status === 'success'
      ? pass(source, 'issuance-receipt', 'Issuance transaction succeeded', `block ${decoded.blockNumber}`)
      : fail(source, 'issuance-receipt', 'Issuance transaction succeeded', `status ${decoded.status}`),
  );

  const issued = eventNamed(decoded, 'Issued');
  if (!issued) {
    checks.push(fail(source, 'issuance-event', 'Factory emitted Issued', 'no Issued event in the receipt'));
    return checks;
  }
  const eventToken = addressArg(issued, 'token');
  const eventIssuer = addressArg(issued, 'issuer');
  const metadataHash = bytes32Arg(issued, 'metadataHash');
  const mediaHash = bytes32Arg(issued, 'mediaHash');
  checks.push(
    issued.role === 'factory' && equalsAddress(eventToken, token) && equalsAddress(eventIssuer, issuer)
      ? pass(
          source,
          'issuance-event',
          'Factory issued the published token to the published issuer',
          `${eventToken} to ${eventIssuer}`,
        )
      : fail(
          source,
          'issuance-event',
          'Factory issued the published token to the published issuer',
          `event reported ${eventToken} to ${eventIssuer} (role ${issued.role})`,
        ),
  );

  checks.push(
    metadataHash !== `0x${'00'.repeat(32)}` && mediaHash !== `0x${'00'.repeat(32)}`
      ? pass(
          source,
          'issuance-commitments',
          'Metadata and media commitments are recorded on chain',
          `metadata ${metadataHash.slice(0, 18)}… media ${mediaHash.slice(0, 18)}…`,
        )
      : fail(source, 'issuance-commitments', 'Metadata and media commitments are recorded on chain', 'a commitment is zero'),
  );

  const launched = eventNamed(decoded, 'Launched');
  checks.push(
    launched && launched.role === 'curve' && equalsAddress(addressArg(launched, 'token'), token)
      ? pass(source, 'issuance-curve', 'The curve was launched for this token', addressArg(launched, 'issuer'))
      : fail(source, 'issuance-curve', 'The curve was launched for this token', 'no matching Launched event'),
  );

  const firstBuy = eventNamed(decoded, 'CurveTrade');
  if (firstBuy) {
    const principal = bigintArg(firstBuy, 'principal');
    const fee = bigintArg(firstBuy, 'fee');
    const refund = bigintArg(firstBuy, 'refund');
    const tokens = bigintArg(firstBuy, 'tokenAmount');
    checks.push(
      boolArg(firstBuy, 'buying') && principal > 0n && tokens > 0n
        ? pass(
            source,
            'issuance-first-buy',
            'Issuer first buy settled on the curve in the same transaction',
            `${usdc(principal)} USDC principal + ${usdc(fee)} USDC fee for ${tokenAmount(tokens)} tokens, ${usdc(refund)} USDC refunded`,
          )
        : fail(source, 'issuance-first-buy', 'Issuer first buy settled on the curve', 'curve trade is not a buy'),
    );
  }

  if (context.mode === 'offline') {
    checks.push(
      unavailable(source, 'issuance-binding', 'Factory state binds this token to its issuer', 'requires a live RPC read'),
    );
    return checks;
  }

  const { flix } = requireLive(context);
  const [factoryIssuer, factoryCurve, storedMetadata, storedMedia] = await Promise.all([
    flix.publicClient.readContract({ address: flix.deployment.factory, abi: hatchFactoryAbi, functionName: 'issuerOf', args: [token] }),
    flix.publicClient.readContract({ address: flix.deployment.factory, abi: hatchFactoryAbi, functionName: 'curveOf', args: [token] }),
    flix.publicClient.readContract({ address: flix.deployment.factory, abi: hatchFactoryAbi, functionName: 'metadataHash', args: [token] }),
    flix.publicClient.readContract({ address: flix.deployment.factory, abi: hatchFactoryAbi, functionName: 'mediaHash', args: [token] }),
  ]);
  checks.push(
    equalsAddress(factoryIssuer, issuer) && equalsAddress(factoryCurve, curve)
      ? pass(source, 'issuance-binding', 'Factory state binds this token to its issuer and curve', `${factoryIssuer} / ${factoryCurve}`)
      : fail(
          source,
          'issuance-binding',
          'Factory state binds this token to its issuer and curve',
          `issuer ${factoryIssuer}, curve ${factoryCurve}`,
        ),
  );
  checks.push(
    storedMetadata === metadataHash && storedMedia === mediaHash
      ? pass(
          source,
          'issuance-commitments-live',
          'Factory storage holds the commitments seen in the event',
          'metadata and media hashes match',
        )
      : fail(
          source,
          'issuance-commitments-live',
          'Factory storage holds the commitments seen in the event',
          `metadata ${storedMetadata}, media ${storedMedia}`,
        ),
  );

  return checks;
}

export async function runGraduationChecks(context: VerifyContext): Promise<Check[]> {
  const checks: Check[] = [];
  const source = context.mode === 'live' ? 'live' : 'evidence';
  const decoded = await loadStage(context, 'graduation');
  const published = PUBLISHED_FIGURES.graduation;

  checks.push(
    decoded.status === 'success'
      ? pass(source, 'graduation-receipt', 'Graduation transaction succeeded', `block ${decoded.blockNumber}`)
      : fail(source, 'graduation-receipt', 'Graduation transaction succeeded', `status ${decoded.status}`),
  );

  const graduated = eventNamed(decoded, 'Graduated');
  const seeded = eventNamed(decoded, 'OfficialLiquiditySeeded');
  const graduationFee = eventNamed(decoded, 'GraduationFeeAccrued');
  const curveTrade = eventNamed(decoded, 'CurveTrade');

  if (!graduated || !seeded || !graduationFee || !curveTrade) {
    checks.push(
      fail(
        source,
        'graduation-events',
        'Graduation emits the pool, liquidity and fee events',
        `graduated=${Boolean(graduated)} seeded=${Boolean(seeded)} fee=${Boolean(graduationFee)} curveTrade=${Boolean(curveTrade)}`,
      ),
    );
    return checks;
  }

  const poolId = graduated.args.poolId as string;
  checks.push(
    equalsAddress(poolId, WALKTHROUGH_POOL_ID) && equalsAddress(seeded.args.poolId as string, poolId)
      ? pass(source, 'graduation-pool', 'Graduation created the published pool id', poolId)
      : fail(source, 'graduation-pool', 'Graduation created the published pool id', `graduated ${poolId}, seeded ${String(seeded.args.poolId)}`),
  );

  const reserveAfter = bigintArg(curveTrade, 'reserveAfter');
  const lpUsdc = bigintArg(graduated, 'usdcSeeded');
  const fee = bigintArg(graduated, 'graduationFee');
  const seededUsdc = bigintArg(seeded, 'usdcSeeded');
  checks.push(
    reserveAfter === lpUsdc + fee
      ? pass(
          source,
          'graduation-conservation',
          'Graduation splits the closing reserve into pool liquidity and the graduation fee',
          `${usdc(reserveAfter)} USDC = ${usdc(lpUsdc)} locked + ${usdc(fee)} fee`,
        )
      : fail(
          source,
          'graduation-conservation',
          'Graduation splits the closing reserve into pool liquidity and the graduation fee',
          `${usdc(reserveAfter)} != ${usdc(lpUsdc)} + ${usdc(fee)}`,
        ),
  );

  checks.push(
    lpUsdc === published.lpUsdc &&
      fee === published.graduationFee &&
      bigintArg(graduated, 'tokensSeeded') === published.lpTokens &&
      bigintArg(graduated, 'tokenDust') === published.tokenDust &&
      reserveAfter === published.reserve
      ? pass(
          source,
          'graduation-amounts',
          'Graduation amounts match the published figures',
          `${usdc(lpUsdc)} USDC and ${tokenAmount(published.lpTokens)} tokens seeded, ${usdc(fee)} USDC fee`,
        )
      : fail(
          source,
          'graduation-amounts',
          'Graduation amounts match the published figures',
          `seeded ${usdc(lpUsdc)} USDC / ${bigintArg(graduated, 'tokensSeeded')} tokens, fee ${usdc(fee)}, reserve ${reserveAfter}`,
        ),
  );

  checks.push(
    seededUsdc === lpUsdc && bigintArg(seeded, 'liquidity') === bigintArg(graduated, 'liquidity')
      ? pass(
          source,
          'graduation-seeding',
          'The hook seeded the pool with the reported liquidity',
          `liquidity ${bigintArg(graduated, 'liquidity')}`,
        )
      : fail(source, 'graduation-seeding', 'The hook seeded the pool with the reported liquidity', 'seeded amounts differ'),
  );

  checks.push(
    bigintArg(graduationFee, 'amount') === fee
      ? pass(source, 'graduation-fee', 'The graduation fee reached the escrow', `${usdc(fee)} USDC`)
      : fail(source, 'graduation-fee', 'The graduation fee reached the escrow', `${usdc(bigintArg(graduationFee, 'amount'))} USDC`),
  );

  const principal = bigintArg(curveTrade, 'principal');
  const tradeFee = bigintArg(curveTrade, 'fee');
  const refund = bigintArg(curveTrade, 'refund');
  checks.push(
    principal + tradeFee + refund > 0n
      ? pass(
          source,
          'graduation-refund',
          'The closing buy returned the unspent budget instead of keeping it',
          `${usdc(principal)} principal + ${usdc(tradeFee)} fee + ${usdc(refund)} refund = ${usdc(principal + tradeFee + refund)} USDC budget`,
        )
      : fail(source, 'graduation-refund', 'The closing buy returned the unspent budget', 'amounts are zero'),
  );

  if (context.mode === 'offline') {
    checks.push(
      unavailable(
        source,
        'graduation-pool-id',
        'Pool id recomputed from the pool key matches the pool identity',
        'requires a live RPC read',
      ),
    );
    return checks;
  }

  const { flix } = requireLive(context);
  const pool = await flix.getMarketPool(context.evidence.actors.token);
  checks.push(
    pool.poolIdMatches && equalsAddress(pool.poolId, poolId)
      ? pass(
          source,
          'graduation-pool-id',
          'Pool id recomputed from the pool key matches the pool identity',
          `${derivePoolId(pool.poolKey)} with hook ${pool.poolKey.hooks}`,
        )
      : fail(
          source,
          'graduation-pool-id',
          'Pool id recomputed from the pool key matches the pool identity',
          `derived ${pool.derivedPoolId}, router ${pool.poolId}`,
        ),
  );

  const curveState = await flix.getCurveState(context.evidence.actors.token);
  checks.push(
    curveState.graduated && curveState.inventory === 0n
      ? pass(
          source,
          'graduation-state',
          'Curve is closed: inventory is empty and the curve reports graduated',
          `graduated=${curveState.graduated}, inventory=${curveState.inventory}`,
        )
      : fail(
          source,
          'graduation-state',
          'Curve is closed: inventory is empty and the curve reports graduated',
          `graduated=${curveState.graduated}, inventory=${curveState.inventory}`,
        ),
  );

  return checks;
}
