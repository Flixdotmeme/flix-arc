import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  BPS_DENOMINATOR,
  bpsOf,
  formatPriceX18,
  formatTokenAmount,
  formatUsdcExact,
  parseTokenAmount,
  parseUsdc,
  priceX18,
  shortAddress,
} from '../sdk/src/amounts.ts';

test('parses and formats USDC with 6 decimals', () => {
  assert.equal(parseUsdc('100'), 100_000_000n);
  assert.equal(parseUsdc('0.000001'), 1n);
  assert.equal(parseUsdc(1.5), 1_500_000n);
  assert.equal(formatUsdcExact(100_000_000n), '100.000000');
  assert.equal(formatUsdcExact(99_058_940n), '99.058940');
  assert.equal(formatUsdcExact(1n), '0.000001');
});

test('formats negative amounts without losing the sign', () => {
  assert.equal(formatUsdcExact(-1_500_000n), '-1.500000');
});

test('parses and formats 18-decimal token amounts', () => {
  assert.equal(parseTokenAmount('1'), 10n ** 18n);
  assert.equal(formatTokenAmount(247_596_152_911_350_770_406_602n), '247596.152911350770406602');
});

test('applies basis points with the contract floor convention', () => {
  assert.equal(bpsOf(99_058_940n, 30), 297_176n);
  assert.equal(bpsOf(99_058_940n, 35), 346_706n);
  assert.equal(bpsOf(99_058_940n, 20), 198_117n);
  assert.equal(BPS_DENOMINATOR, 10_000n);
});

test('the market fee split conserves the total fee', () => {
  const principal = 99_058_940n;
  const fee = 941_060n;
  const liquidity = bpsOf(principal, 20);
  const issuer = bpsOf(principal, 30);
  const referral = bpsOf(principal, 35);
  const platform = fee - liquidity - issuer - referral;
  assert.equal(liquidity, 198_117n);
  assert.equal(issuer, 297_176n);
  assert.equal(referral, 346_706n);
  assert.equal(platform, 99_061n);
  assert.equal(liquidity + issuer + referral + platform, fee);
  assert.equal(principal + fee, 100_000_000n);
});

test('price scaling matches the router convention', () => {
  // 1 USDC (1e6) for 40,000 whole tokens (4e22 base units) = 0.000025 USDC per token.
  assert.equal(priceX18(1_000_000n, 4n * 10n ** 22n), 25_000_000_000_000n);
  assert.equal(formatPriceX18(25_000_000_000_000n), '0.00002500');
  assert.equal(formatPriceX18(2_029_802_647_315n), '0.00000202');
});

test('shortens addresses for tables', () => {
  assert.equal(shortAddress('0x67f830599A65A44aa62CDbAfefe3d234c4ece060'), '0x67f8…e060');
  assert.equal(shortAddress('0x1234'), '0x1234');
});
