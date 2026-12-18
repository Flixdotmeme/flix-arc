/**
 * Write the deployment manifest JSON files from the SDK manifests.
 *
 *   npm run manifest:generate
 */
import { writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEMONSTRATION_DEPLOYMENT, PUBLIC_DEPLOYMENT, toManifestJson } from '../sdk/src/deployments.ts';

const here = dirname(fileURLToPath(import.meta.url));
const dir = join(here, '..', 'contracts', 'deployments');
mkdirSync(dir, { recursive: true });

const files: ReadonlyArray<readonly [string, unknown]> = [
  ['arc-testnet.json', toManifestJson(PUBLIC_DEPLOYMENT)],
  ['arc-testnet.demonstration.json', toManifestJson(DEMONSTRATION_DEPLOYMENT)],
];

for (const [name, manifest] of files) {
  const path = join(dir, name);
  writeFileSync(path, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
  console.log(`wrote ${path}`);
}
