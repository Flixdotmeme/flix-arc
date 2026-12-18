# Changelog

## 1.0.0 — 2026-12-17

First public release of the Flix protocol surface on Arc Testnet.

### Protocol surface

- Solidity interfaces for `HatchFactory`, `HatchCurve`, `HatchToken`,
  `FlixRouter`, `IssuanceHook` and `FlixFeeEscrow`.
- ABI JSON for every published contract, generated from the SDK's ABI modules and
  checked by tests.
- Deployment manifests for both Arc Testnet deployments, including deployment
  block, runtime code hashes and economic parameters.

### SDK

- Read-only client on viem: protocol config, token and issuance reads, curve
  state, buy and sell quotes with price impact, allowance inspection, pool
  identity and depth, compounding state, issuer rewards, escrow solvency.
- Transaction decoder that attributes every log to a protocol role and a
  settlement decoder that reconciles the fee split of a trade.

### Verification

- `verify:arc` plus six focused commands, all with `--offline`, `--rpc` and
  `--json`, and distinct exit codes for a failed check and an incomplete run.
- Committed evidence snapshot captured from chain, with a tool to refresh it.
- 68 offline tests covering decoding, settlement, approvals, lifecycle accounting
  and manifest integrity.

### Documentation

- English and Simplified Chinese README, thirteen technical documents, seven
  annotated implementation excerpts, and five diagrams generated from verified
  figures.
