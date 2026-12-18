/**
 * Deployment verification.
 *
 * A deployment manifest is only useful if it can be checked against the chain.
 * These checks confirm that every address in the manifest holds code, that the
 * runtime bytecode hash matches the published value, that the contracts point at
 * each other, and that the published economic parameters are the ones the
 * contracts actually use.
 *
 * A runtime code hash match proves that the deployed bytecode is the bytecode
 * this repository records. It is not a source-code audit.
 */
import { keccak256, type Address, type Hex, type PublicClient } from 'viem';
import { erc20Abi, flixFeeEscrowAbi, flixRouterAbi, hatchFactoryAbi, issuanceHookAbi } from './abis.ts';
import type { ProtocolDeployment } from './deployments.ts';
import { FlixError } from './errors.ts';

export type CheckStatus = 'pass' | 'fail' | 'unavailable';

export interface DeploymentCheck {
  readonly id: string;
  readonly label: string;
  readonly status: CheckStatus;
  readonly detail: string;
}

export interface DeploymentVerification {
  readonly deployment: ProtocolDeployment;
  readonly checks: readonly DeploymentCheck[];
  readonly ok: boolean;
}

const HOOK_FLAG_MASK = 0x3fffn;
const HOOK_FLAG_VALUE = 0x2accn;

/** keccak256 of the runtime bytecode currently deployed at `address`. */
export async function runtimeCodeHash(client: PublicClient, address: Address): Promise<Hex> {
  const code = await client.getCode({ address });
  if (!code || code === '0x') {
    throw new FlixError('deployment_mismatch', `No contract code at ${address}`, { address });
  }
  return keccak256(code);
}

export async function verifyDeployment(
  client: PublicClient,
  deployment: ProtocolDeployment,
): Promise<DeploymentVerification> {
  const checks: DeploymentCheck[] = [];
  const add = (id: string, label: string, status: CheckStatus, detail: string) => {
    checks.push({ id, label, status, detail });
  };

  const chainId = await client.getChainId();
  add(
    'chain-id',
    `Chain id is ${deployment.chainId}`,
    chainId === deployment.chainId ? 'pass' : 'fail',
    `reported ${chainId}`,
  );

  const [usdcDecimals, usdcSymbol] = await Promise.all([
    client.readContract({ address: deployment.usdc, abi: erc20Abi, functionName: 'decimals' }),
    client.readContract({ address: deployment.usdc, abi: erc20Abi, functionName: 'symbol' }),
  ]);
  add(
    'usdc',
    'USDC predeploy is the 6-decimal ERC-20 used by the protocol',
    usdcDecimals === 6 && usdcSymbol === 'USDC' ? 'pass' : 'fail',
    `${usdcSymbol} with ${usdcDecimals} decimals at ${deployment.usdc}`,
  );

  const codeTargets: ReadonlyArray<readonly [string, Address, Hex]> = [
    ['factory', deployment.factory, deployment.runtimeCodeHashes.factory],
    ['router', deployment.router, deployment.runtimeCodeHashes.router],
    ['hook', deployment.hook, deployment.runtimeCodeHashes.hook],
    ['escrow', deployment.escrow, deployment.runtimeCodeHashes.escrow],
  ];
  for (const [name, address, expected] of codeTargets) {
    const actual = await runtimeCodeHash(client, address);
    add(
      `code-${name}`,
      `${name} runtime code hash matches the manifest`,
      actual.toLowerCase() === expected.toLowerCase() ? 'pass' : 'fail',
      `${address} -> ${actual}`,
    );
  }

  const poolManagerCode = await client.getCode({ address: deployment.poolManager });
  add(
    'code-pool-manager',
    'Uniswap v4 PoolManager has code at the published address',
    poolManagerCode && poolManagerCode !== '0x' ? 'pass' : 'fail',
    deployment.poolManager,
  );

  const [factoryUsdc, factoryRouter, factoryHook, factoryEscrow, factoryManager] = await Promise.all([
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'usdc' }),
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'router' }),
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'hook' }),
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'escrow' }),
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'manager' }),
  ]);
  add(
    'wiring-factory',
    'Factory points at this deployment',
    same([factoryUsdc, factoryRouter, factoryHook, factoryEscrow, factoryManager], [
      deployment.usdc,
      deployment.router,
      deployment.hook,
      deployment.escrow,
      deployment.poolManager,
    ])
      ? 'pass'
      : 'fail',
    `usdc=${factoryUsdc} router=${factoryRouter} hook=${factoryHook} escrow=${factoryEscrow} manager=${factoryManager}`,
  );

  const [routerFactory, routerHook, routerEscrow, routerUsdc, routerManager] = await Promise.all([
    client.readContract({ address: deployment.router, abi: flixRouterAbi, functionName: 'factory' }),
    client.readContract({ address: deployment.router, abi: flixRouterAbi, functionName: 'hook' }),
    client.readContract({ address: deployment.router, abi: flixRouterAbi, functionName: 'escrow' }),
    client.readContract({ address: deployment.router, abi: flixRouterAbi, functionName: 'usdc' }),
    client.readContract({ address: deployment.router, abi: flixRouterAbi, functionName: 'manager' }),
  ]);
  add(
    'wiring-router',
    'Router points at this deployment',
    same([routerFactory, routerHook, routerEscrow, routerUsdc, routerManager], [
      deployment.factory,
      deployment.hook,
      deployment.escrow,
      deployment.usdc,
      deployment.poolManager,
    ])
      ? 'pass'
      : 'fail',
    `factory=${routerFactory} hook=${routerHook} escrow=${routerEscrow}`,
  );

  const [hookFactory, hookRouter, hookEscrow, hookUsdc, hookManager] = await Promise.all([
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'factory' }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'router' }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'escrow' }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'usdc' }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'manager' }),
  ]);
  add(
    'wiring-hook',
    'Hook points at this deployment',
    same([hookFactory, hookRouter, hookEscrow, hookUsdc, hookManager], [
      deployment.factory,
      deployment.router,
      deployment.escrow,
      deployment.usdc,
      deployment.poolManager,
    ])
      ? 'pass'
      : 'fail',
    `factory=${hookFactory} router=${hookRouter} escrow=${hookEscrow}`,
  );

  const [escrowFactory, escrowUsdc, escrowManager] = await Promise.all([
    client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'factory' }),
    client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'usdc' }),
    client.readContract({ address: deployment.escrow, abi: flixFeeEscrowAbi, functionName: 'manager' }),
  ]);
  add(
    'wiring-escrow',
    'Fee escrow points at this deployment',
    same([escrowFactory, escrowUsdc, escrowManager], [deployment.factory, deployment.usdc, deployment.poolManager])
      ? 'pass'
      : 'fail',
    `factory=${escrowFactory} usdc=${escrowUsdc} manager=${escrowManager}`,
  );

  const hookFlags = BigInt(deployment.hook) & HOOK_FLAG_MASK;
  add(
    'hook-flags',
    'Hook address encodes the Uniswap v4 permission flags the implementation needs',
    hookFlags === HOOK_FLAG_VALUE ? 'pass' : 'fail',
    `${deployment.hook} & 0x3fff = 0x${hookFlags.toString(16)} (expected 0x2acc)`,
  );

  const [virtualUsdc, targetPrincipal, graduationFee, sniperWindowSeconds, maxSniperFeeBps] = await Promise.all([
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'virtualUsdc' }),
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'targetPrincipal' }),
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'graduationFee' }),
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'sniperWindowSeconds' }),
    client.readContract({ address: deployment.factory, abi: hatchFactoryAbi, functionName: 'maxSniperFeeBps' }),
  ]);
  const economics = deployment.economics;
  add(
    'economics',
    'Published economic parameters match the contracts',
    virtualUsdc === economics.virtualUsdc &&
      targetPrincipal === economics.targetPrincipal &&
      graduationFee === economics.graduationFee &&
      sniperWindowSeconds === economics.sniperWindowSeconds
      ? 'pass'
      : 'fail',
    `virtualUsdc=${virtualUsdc} targetPrincipal=${targetPrincipal} graduationFee=${graduationFee} sniperWindow=${sniperWindowSeconds}s maxSniperFee=${maxSniperFeeBps}bps`,
  );

  const [minCompound, maxCompoundPerCall, minTwap] = await Promise.all([
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MIN_COMPOUND_USDC' }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MAX_COMPOUND_USDC_PER_CALL' }),
    client.readContract({ address: deployment.hook, abi: issuanceHookAbi, functionName: 'MIN_TWAP_WINDOW' }),
  ]);
  add(
    'compounding-parameters',
    'Liquidity compounding limits match the contracts',
    minCompound === economics.minCompoundUsdc &&
      maxCompoundPerCall === economics.maxCompoundUsdcPerCall &&
      Number(minTwap) === economics.minTwapWindowSeconds
      ? 'pass'
      : 'fail',
    `min=${minCompound} maxPerCall=${maxCompoundPerCall} minTwap=${minTwap}s`,
  );

  // The deployment block is only checkable on a node that serves historical state.
  const before = deployment.deploymentBlock - 1n;
  try {
    const [codeBefore, codeAt] = await Promise.all([
      client.getCode({ address: deployment.factory, blockNumber: before }),
      client.getCode({ address: deployment.factory, blockNumber: deployment.deploymentBlock }),
    ]);
    const emptyBefore = !codeBefore || codeBefore === '0x';
    const codeAtBlock = Boolean(codeAt && codeAt !== '0x');
    add(
      'deployment-block',
      'Factory code first appears at the published deployment block',
      emptyBefore && codeAtBlock ? 'pass' : 'fail',
      `block ${before}: ${emptyBefore ? 'no code' : 'code present'}, block ${deployment.deploymentBlock}: ${codeAtBlock ? 'code present' : 'no code'}`,
    );
  } catch (error) {
    add(
      'deployment-block',
      'Factory code first appears at the published deployment block',
      'unavailable',
      `historical state is not served by this RPC: ${error instanceof Error ? error.message.slice(0, 140) : String(error)}`,
    );
  }

  return {
    deployment,
    checks,
    ok: checks.every((check) => check.status !== 'fail'),
  };
}

function same(actual: readonly Address[], expected: readonly Address[]): boolean {
  return actual.every((value, index) => value.toLowerCase() === expected[index]!.toLowerCase());
}
