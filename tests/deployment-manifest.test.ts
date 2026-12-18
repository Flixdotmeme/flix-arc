import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ARC_TESTNET,
  DEMONSTRATION_DEPLOYMENT,
  DEPLOYMENTS,
  PUBLIC_DEPLOYMENT,
  toManifestJson,
} from '../sdk/src/deployments.ts';

function collectAddresses(value: unknown): string[] {
  if (typeof value === 'string') return /^0x[0-9a-fA-F]{40}$/.test(value) ? [value] : [];
  if (Array.isArray(value)) return value.flatMap(collectAddresses);
  if (value && typeof value === 'object') return Object.values(value).flatMap(collectAddresses);
  return [];
}

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const dir = join(root, 'contracts', 'deployments');

test('contracts/deployments/arc-testnet.json matches the public manifest', () => {
  const onDisk = readFileSync(join(dir, 'arc-testnet.json'), 'utf8');
  assert.equal(onDisk, `${JSON.stringify(toManifestJson(PUBLIC_DEPLOYMENT), null, 2)}\n`);
});

test('contracts/deployments/arc-testnet.demonstration.json matches the walkthrough manifest', () => {
  const onDisk = readFileSync(join(dir, 'arc-testnet.demonstration.json'), 'utf8');
  assert.equal(onDisk, `${JSON.stringify(toManifestJson(DEMONSTRATION_DEPLOYMENT), null, 2)}\n`);
});

test('both manifests describe the same chain and asset', () => {
  for (const deployment of Object.values(DEPLOYMENTS)) {
    assert.equal(deployment.chainId, ARC_TESTNET.chainId);
    assert.equal(deployment.usdc, ARC_TESTNET.usdc);
    assert.equal(deployment.poolManager, DEPLOYMENTS.public.poolManager);
  }
});

test('the two deployments never share a protocol contract', () => {
  const shared = (['factory', 'router', 'hook', 'escrow'] as const).filter(
    (key) => PUBLIC_DEPLOYMENT[key].toLowerCase() === DEMONSTRATION_DEPLOYMENT[key].toLowerCase(),
  );
  assert.deepEqual(shared, []);
});

test('the hook addresses encode the Uniswap v4 permission flags', () => {
  for (const deployment of Object.values(DEPLOYMENTS)) {
    assert.equal(BigInt(deployment.hook) & 0x3fffn, 0x2accn, `${deployment.id} hook flags`);
  }
});

test('market fee shares add up to the total trade fee', () => {
  for (const deployment of Object.values(DEPLOYMENTS)) {
    const e = deployment.economics;
    assert.equal(
      e.liquidityRetentionBps + e.issuerRewardBps + e.referralPoolBps + e.platformBps,
      e.tradeFeeBps,
      `${deployment.id} market split`,
    );
  }
});

test('the graduation target is derived from the virtual reserve and the sale inventory', () => {
  for (const deployment of Object.values(DEPLOYMENTS)) {
    const e = deployment.economics;
    // targetPrincipal = ceil(virtualUsdc * SALE / (VIRTUAL_TOKENS - SALE))
    // with SALE = 720M and VIRTUAL_TOKENS = 1.2B the ratio is SALE : 480M = 3 : 2
    const expected = (e.virtualUsdc * 3n + 1n) / 2n;
    assert.equal(e.targetPrincipal, expected, `${deployment.id} target principal`);
  }
});

test('published amounts are in USDC base units', () => {
  for (const deployment of Object.values(DEPLOYMENTS)) {
    const e = deployment.economics;
    assert.ok(e.virtualUsdc > 0n && e.virtualUsdc < 10n ** 18n);
    assert.ok(e.graduationFee > 0n && e.graduationFee < e.targetPrincipal);
    assert.equal(e.graduationFee % 1_000_000n, 0n, 'graduation fee should be a whole USDC amount');
  }
});

test('manifests publish only protocol addresses, never operator roles', () => {
  for (const deployment of Object.values(DEPLOYMENTS)) {
    const manifest = toManifestJson(deployment);
    const addresses = new Set(collectAddresses(manifest).map((value) => value.toLowerCase()));
    const expected = new Set(
      [manifest.usdc, manifest.factory, manifest.router, manifest.hook, manifest.escrow, manifest.poolManager].map((value) =>
        value.toLowerCase(),
      ),
    );
    assert.deepEqual([...addresses].sort(), [...expected].sort(), `${deployment.id} address set`);

    const keys = new Set(Object.keys(manifest).map((key) => key.toLowerCase()));
    for (const forbidden of ['admin', 'guardian', 'attestor', 'voucher', 'timelock', 'proposer', 'executor']) {
      assert.ok(!keys.has(forbidden), `${deployment.id} manifest has a "${forbidden}" field`);
    }
  }
});
