/**
 * Shared helpers for the runnable examples.
 */
import { formatUnits } from 'viem';
import { formatUsdcExact } from '../sdk/src/amounts.ts';
import type { Address } from 'viem';
import { DEMONSTRATION_DEPLOYMENT, PUBLIC_DEPLOYMENT } from '../sdk/src/deployments.ts';
import { WALKTHROUGH_TOKEN } from '../verification/walkthrough.ts';

/** Token address from the first argument, then FLIX_TOKEN, then the walkthrough asset. */
export function resolveTokenArg(argv: readonly string[] = process.argv.slice(2)): Address {
  const positional = argv.find((arg) => !arg.startsWith('-'));
  const candidate = positional ?? process.env.FLIX_TOKEN ?? WALKTHROUGH_TOKEN;
  if (!/^0x[0-9a-fA-F]{40}$/.test(candidate)) {
    throw new Error(`Not an address: ${candidate}`);
  }
  return candidate as Address;
}

export function deploymentLabel(): string {
  return `${DEMONSTRATION_DEPLOYMENT.label} (${DEMONSTRATION_DEPLOYMENT.factory})`;
}

export function publicDeploymentLabel(): string {
  return `${PUBLIC_DEPLOYMENT.label} (${PUBLIC_DEPLOYMENT.factory})`;
}

/** USDC base units to a fixed 6-decimal string. */
export function usdc(value: bigint): string {
  return formatUsdcExact(value);
}

/** 18-decimal token base units to a fixed 6-decimal string. */
export function tokens(value: bigint): string {
  return formatUnits(value, 18).replace(/^([^.]*)(\.\d{0,6})?.*$/, (_match, whole: string, fraction?: string) =>
    fraction && fraction !== '.' ? `${whole}${fraction.padEnd(7, '0')}` : `${whole}.000000`,
  );
}

/** 18-decimal price to a plain string. */
export function price(value: bigint): string {
  return formatUnits(value, 18);
}

export function heading(text: string): void {
  console.log('');
  console.log(text);
  console.log('-'.repeat(text.length));
}

export function row(label: string, value: string): void {
  console.log(`  ${label.padEnd(22)} ${value}`);
}
