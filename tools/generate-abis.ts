/**
 * Write the public ABI JSON files from the SDK's ABI modules.
 *
 *   npm run abi:generate
 *
 * `contracts/abi/*.json` is committed so that non-TypeScript consumers can use
 * it directly; `tests/abi-consistency.test.ts` fails when the files and the
 * modules drift apart.
 */
import { writeFileSync, mkdirSync } from 'node:fs';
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

const here = dirname(fileURLToPath(import.meta.url));
const abiDir = join(here, '..', 'contracts', 'abi');
mkdirSync(abiDir, { recursive: true });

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
  const path = join(abiDir, `${name}.json`);
  writeFileSync(path, `${JSON.stringify(abi, null, 2)}\n`, 'utf8');
  console.log(`wrote ${path}`);
}
