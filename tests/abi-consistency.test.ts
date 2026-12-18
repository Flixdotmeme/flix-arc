import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  erc20Abi,
  flixFeeEscrowAbi,
  flixRouterAbi,
  hatchCurveAbi,
  hatchFactoryAbi,
  hatchTokenAbi,
  issuanceHookAbi,
} from '../sdk/src/abis.ts';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const abiDir = join(root, 'contracts', 'abi');

const files: ReadonlyArray<readonly [string, unknown]> = [
  ['HatchFactory', hatchFactoryAbi],
  ['HatchCurve', hatchCurveAbi],
  ['HatchToken', hatchTokenAbi],
  ['FlixRouter', flixRouterAbi],
  ['IssuanceHook', issuanceHookAbi],
  ['FlixFeeEscrow', flixFeeEscrowAbi],
  ['USDC', erc20Abi],
];

for (const [name, abi] of files) {
  test(`contracts/abi/${name}.json matches the SDK ABI`, () => {
    const onDisk = readFileSync(join(abiDir, `${name}.json`), 'utf8');
    assert.equal(onDisk, `${JSON.stringify(abi, null, 2)}\n`);
  });
}

test('every published contract ABI exposes the deployment wiring getters', () => {
  const wiring = ['factory', 'router', 'hook', 'escrow'] as const;
  const abis: ReadonlyArray<readonly [string, readonly string[], unknown]> = [
    ['HatchFactory', ['router', 'hook', 'escrow', 'usdc', 'manager'], hatchFactoryAbi],
    ['FlixRouter', ['factory', 'hook', 'escrow', 'usdc', 'manager'], flixRouterAbi],
    ['IssuanceHook', ['factory', 'router', 'escrow', 'usdc', 'manager'], issuanceHookAbi],
    ['FlixFeeEscrow', ['factory', 'usdc', 'manager'], flixFeeEscrowAbi],
  ];
  for (const [name, expected, abi] of abis) {
    const names = new Set(
      (abi as ReadonlyArray<{ type: string; name?: string }>)
        .filter((item) => item.type === 'function')
        .map((item) => item.name),
    );
    for (const getter of expected) {
      assert.ok(names.has(getter), `${name} is missing ${getter}()`);
    }
    void wiring;
  }
});

test('the token ABI exposes the ERC-20, permit and commitment surface', () => {
  const names = new Set(
    (hatchTokenAbi as ReadonlyArray<{ type: string; name?: string }>)
      .filter((item) => item.type === 'function')
      .map((item) => item.name),
  );
  for (const fn of ['name', 'symbol', 'decimals', 'totalSupply', 'balanceOf', 'allowance', 'nonces', 'DOMAIN_SEPARATOR', 'contractURI']) {
    assert.ok(names.has(fn), `HatchToken is missing ${fn}()`);
  }
});
