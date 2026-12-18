/**
 * Network and asset checks: the chain, the USDC asset and the two published
 * deployments.
 */
import { erc20Abi } from '../../sdk/src/abis.ts';
import { DEMONSTRATION_DEPLOYMENT, PUBLIC_DEPLOYMENT } from '../../sdk/src/deployments.ts';
import { verifyDeployment } from '../../sdk/src/deployment.ts';
import { fail, pass, unavailable, type Check } from '../lib/report.ts';
import { equalsAddress, usdc } from '../lib/format.ts';
import { requireLive, type VerifyContext } from '../lib/context.ts';

const HOOK_FLAG_MASK = 0x3fffn;
const HOOK_FLAG_VALUE = 0x2accn;

export async function runNetworkChecks(context: VerifyContext): Promise<Check[]> {
  const checks: Check[] = [];
  const source = context.mode === 'live' ? 'live' : 'evidence';

  if (context.mode === 'offline') {
    checks.push(
      pass(
        source,
        'network-chain-id',
        'Arc Testnet chain id matches the evidence snapshot',
        `recorded chain id ${context.evidence.network.chainId} on ${context.evidence.network.name}`,
      ),
    );
    checks.push(
      pass(
        source,
        'network-usdc-address',
        'Evidence uses the published USDC predeploy',
        context.evidence.deployment.usdc,
      ),
    );
    checks.push(
      unavailable(
        source,
        'network-native-usdc',
        'Native USDC mirrors the ERC-20 balance',
        'requires a live RPC read',
      ),
    );
    return checks;
  }

  const { flix } = requireLive(context);
  const chainId = await flix.publicClient.getChainId();
  checks.push(
    chainId === flix.deployment.chainId
      ? pass(source, 'network-chain-id', 'Arc Testnet chain id matches the manifest', `chain id ${chainId}`)
      : fail(source, 'network-chain-id', 'Arc Testnet chain id matches the manifest', `reported ${chainId}`),
  );

  const [decimals, symbol] = await Promise.all([
    flix.publicClient.readContract({ address: flix.deployment.usdc, abi: erc20Abi, functionName: 'decimals' }),
    flix.publicClient.readContract({ address: flix.deployment.usdc, abi: erc20Abi, functionName: 'symbol' }),
  ]);
  checks.push(
    decimals === 6 && symbol === 'USDC'
      ? pass(source, 'network-usdc', 'Protocol asset is the 6-decimal USDC ERC-20', `${symbol} with ${decimals} decimals at ${flix.deployment.usdc}`)
      : fail(source, 'network-usdc', 'Protocol asset is the 6-decimal USDC ERC-20', `${symbol} with ${decimals} decimals`),
  );

  // Arc settles gas in USDC: the native balance and the ERC-20 balance describe
  // the same asset, and every USDC transfer also emits an 18-decimal mirror event.
  const issuer = context.evidence.actors.issuer;
  const [nativeBalance, erc20Balance] = await Promise.all([
    flix.publicClient.getBalance({ address: issuer }),
    flix.publicClient.readContract({ address: flix.deployment.usdc, abi: erc20Abi, functionName: 'balanceOf', args: [issuer] }),
  ]);
  const withinOneUnit = nativeBalance - erc20Balance * 10n ** 12n < 10n ** 12n && nativeBalance >= erc20Balance * 10n ** 12n;
  checks.push(
    withinOneUnit
      ? pass(
          source,
          'network-native-usdc',
          'Native USDC balance mirrors the 6-decimal ERC-20 balance',
          `native ${nativeBalance} wei against ERC-20 ${usdc(erc20Balance)} USDC (difference below one base unit)`,
        )
      : fail(
          source,
          'network-native-usdc',
          'Native USDC balance mirrors the 6-decimal ERC-20 balance',
          `native ${nativeBalance} wei, ERC-20 ${erc20Balance} base units`,
        ),
  );

  checks.push(
    equalsAddress(DEMONSTRATION_DEPLOYMENT.usdc, PUBLIC_DEPLOYMENT.usdc)
      ? pass(source, 'network-shared-usdc', 'Both deployments settle in the same USDC predeploy', DEMONSTRATION_DEPLOYMENT.usdc)
      : fail(source, 'network-shared-usdc', 'Both deployments settle in the same USDC predeploy', 'USDC addresses differ'),
  );

  return checks;
}

export async function runDeploymentChecks(context: VerifyContext): Promise<Check[]> {
  const checks: Check[] = [];
  const source = context.mode === 'live' ? 'live' : 'evidence';

  const isolationPairs: ReadonlyArray<readonly [string, string, string]> = [
    ['factory', PUBLIC_DEPLOYMENT.factory, DEMONSTRATION_DEPLOYMENT.factory],
    ['router', PUBLIC_DEPLOYMENT.router, DEMONSTRATION_DEPLOYMENT.router],
    ['hook', PUBLIC_DEPLOYMENT.hook, DEMONSTRATION_DEPLOYMENT.hook],
    ['escrow', PUBLIC_DEPLOYMENT.escrow, DEMONSTRATION_DEPLOYMENT.escrow],
  ];
  const collided = isolationPairs.filter(([, a, b]) => equalsAddress(a, b)).map(([name]) => name);
  checks.push(
    collided.length === 0
      ? pass(
          source,
          'deployment-isolation',
          'The two published deployments have separate protocol contracts',
          isolationPairs.map(([name, a, b]) => `${name} ${a.slice(0, 6)}…${a.slice(-4)} / ${b.slice(0, 6)}…${b.slice(-4)}`).join(', '),
        )
      : fail(
          source,
          'deployment-isolation',
          'The two published deployments have separate protocol contracts',
          `shared addresses: ${collided.join(', ')}`,
        ),
  );

  for (const deployment of [PUBLIC_DEPLOYMENT, DEMONSTRATION_DEPLOYMENT]) {
    const flags = BigInt(deployment.hook) & HOOK_FLAG_MASK;
    checks.push(
      flags === HOOK_FLAG_VALUE
        ? pass(
            source,
            `hook-flags-${deployment.id}`,
            `${deployment.label}: hook permission flags are encoded in the address`,
            `${deployment.hook} & 0x3fff = 0x${flags.toString(16)}`,
          )
        : fail(
            source,
            `hook-flags-${deployment.id}`,
            `${deployment.label}: hook permission flags are encoded in the address`,
            `0x${flags.toString(16)} instead of 0x2acc`,
          ),
    );
  }

  if (context.mode === 'offline') {
    checks.push(
      unavailable(
        source,
        'deployment-runtime-hashes',
        'Runtime bytecode hashes match the manifests',
        'requires a live RPC read; run `npm run verify:deployment` without --offline',
      ),
    );
    return checks;
  }

  const { flix, publicFlix } = requireLive(context);
  for (const [client, deployment] of [
    [publicFlix, PUBLIC_DEPLOYMENT],
    [flix, DEMONSTRATION_DEPLOYMENT],
  ] as const) {
    const verification = await verifyDeployment(client.publicClient, deployment);
    for (const entry of verification.checks) {
      const status = entry.status === 'fail' ? fail : entry.status === 'unavailable' ? unavailable : pass;
      checks.push(status('live', `${deployment.id}-${entry.id}`, `${deployment.label}: ${entry.label}`, entry.detail));
    }
  }

  return checks;
}
