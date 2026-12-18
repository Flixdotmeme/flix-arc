import type { Address } from 'viem';
import type { ContractRole, DecodedTransaction } from '../../sdk/src/events.ts';
import { addressArg, bigintArg } from '../../sdk/src/events.ts';

export interface Transfer {
  readonly contract: Address;
  readonly from: Address;
  readonly to: Address;
  readonly value: bigint;
}

/** Token transfers emitted by a contract in a given role. */
export function transfersOf(decoded: DecodedTransaction, role: ContractRole): readonly Transfer[] {
  return decoded.events
    .filter((event) => event.role === role && event.eventName === 'Transfer')
    .map((event) => ({
      contract: event.contract,
      from: addressArg(event, 'from'),
      to: addressArg(event, 'to'),
      value: bigintArg(event, 'amount'),
    }));
}

export function findTransfer(
  decoded: DecodedTransaction,
  role: ContractRole,
  match: { from?: Address; to?: Address; value?: bigint },
): Transfer | null {
  const candidates = transfersOf(decoded, role);
  for (const transfer of candidates) {
    if (match.from && transfer.from.toLowerCase() !== match.from.toLowerCase()) continue;
    if (match.to && transfer.to.toLowerCase() !== match.to.toLowerCase()) continue;
    if (match.value !== undefined && transfer.value !== match.value) continue;
    return transfer;
  }
  return null;
}

export function equalsAddress(a: string, b: string): boolean {
  return a.toLowerCase() === b.toLowerCase();
}

/** Format a base-unit amount with 6 decimals for human output. */
export function usdc(value: bigint): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const whole = abs / 1_000_000n;
  const fraction = abs % 1_000_000n;
  return `${negative ? '-' : ''}${whole}.${fraction.toString().padStart(6, '0')}`;
}

/** Format an 18-decimal token amount with 6 fractional digits. */
export function tokenAmount(value: bigint): string {
  const whole = value / 10n ** 18n;
  const fraction = (value % 10n ** 18n) / 10n ** 12n;
  return `${whole}.${fraction.toString().padStart(6, '0')}`;
}
