/**
 * Fixed-point helpers for Flix amounts.
 *
 * USDC on Arc is an ERC-20 with 6 decimals. Project tokens use 18 decimals.
 * Every on-chain value in this SDK is a `bigint` in base units; formatting only
 * happens at the presentation edge so no precision is ever lost in transit.
 */
import { formatUnits, parseUnits } from 'viem';

export const USDC_DECIMALS = 6;
export const TOKEN_DECIMALS = 18;

/** Basis points denominator used by every protocol fee and price-impact figure. */
export const BPS_DENOMINATOR = 10_000n;

/** Parse a human USDC amount ("100", "0.5") into 6-decimal base units. */
export function parseUsdc(value: string | number): bigint {
  return parseUnits(typeof value === 'number' ? value.toString() : value, USDC_DECIMALS);
}

/** Format USDC base units for display without losing trailing precision. */
export function formatUsdc(value: bigint): string {
  return formatUnits(value, USDC_DECIMALS);
}

/** Parse a human project-token amount into 18-decimal base units. */
export function parseTokenAmount(value: string | number): bigint {
  return parseUnits(typeof value === 'number' ? value.toString() : value, TOKEN_DECIMALS);
}

/** Format 18-decimal project-token base units for display. */
export function formatTokenAmount(value: bigint): string {
  return formatUnits(value, TOKEN_DECIMALS);
}

/**
 * Render a USDC base-unit amount with exactly `decimals` fractional digits.
 * Use this for accounting tables where every row must line up.
 */
export function formatUsdcExact(value: bigint, decimals = 6): string {
  const negative = value < 0n;
  const abs = negative ? -value : value;
  const scale = 10n ** BigInt(decimals);
  const whole = abs / scale;
  const fraction = abs % scale;
  const body = `${whole}.${fraction.toString().padStart(decimals, '0')}`;
  return negative ? `-${body}` : body;
}

/**
 * Apply a basis-point share to an amount using the protocol's floor convention.
 * Mirrors `amount * bps / 10_000` as written in the contracts.
 */
export function bpsOf(amount: bigint, bps: number | bigint): bigint {
  return (amount * BigInt(bps)) / BPS_DENOMINATOR;
}

/**
 * Price in USDC per whole token, scaled by 1e18.
 *
 * USDC has 6 decimals and the project token 18, so the decimal adjustment adds
 * 1e12 on top of the 1e18 display scale. This is the same convention the router
 * uses for its `spotPriceX18` fields.
 */
export function priceX18(usdcBaseUnits: bigint, tokenBaseUnits: bigint): bigint {
  if (tokenBaseUnits === 0n) return 0n;
  return (usdcBaseUnits * 10n ** 30n) / tokenBaseUnits;
}

/** Format an 18-decimal price for display. */
export function formatPriceX18(value: bigint, decimals = 8): string {
  const scale = 10n ** 18n;
  const whole = value / scale;
  const fraction = value % scale;
  if (decimals === 0) return whole.toString();
  const digits = fraction.toString().padStart(18, '0').slice(0, decimals);
  return `${whole}.${digits}`;
}

/** Shorten an address for table output while keeping it copyable elsewhere. */
export function shortAddress(address: string, size = 4): string {
  if (address.length <= 2 + size * 2) return address;
  return `${address.slice(0, 2 + size)}…${address.slice(-size)}`;
}
