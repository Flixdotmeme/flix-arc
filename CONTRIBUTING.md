# Contributing

This repository documents a deployed protocol. Most changes therefore fall into
three buckets, and they have different bars.

## Documentation and diagrams

Corrections, clearer explanations and better diagrams are welcome. Two rules:

- Every number must be checkable. If you change a figure in `docs/` or in the
  README, the same figure must appear in `verification/walkthrough.ts` and pass
  `npm test`.
- Diagrams are hand-written SVG with no external assets, readable on both GitHub
  themes, with no text smaller than 10px.

## SDK and tooling

```bash
npm ci
npm run typecheck
npm test
npm run verify:arc -- --offline    # no network needed
```

- TypeScript strict, no `any`, named exports.
- All on-chain amounts are `bigint` in base units.
- A read that can fail must fail loudly. Do not add silent fallbacks or defaults
  that could make a verification pass on bad data.
- New checks in `verification/` must be derivable from chain data or from the
  evidence file. Do not hardcode an expected result to make a run green.

## Protocol interfaces

`contracts/interfaces/` must stay faithful to the deployed contracts. If a getter
or event changes, the ABI JSON, the interfaces and the SDK must change together:

```bash
npm run abi:generate
npm run typecheck
npm test
forge build --root contracts
```

## Evidence

`verification/evidence/demonstration.json` is regenerated, never hand-edited:

```bash
npm run evidence:capture
```

If a capture changes published figures, update `verification/walkthrough.ts`, the
docs that quote them and the README in the same commit.

## Commits

Plain, descriptive commit subjects. No internal ticket numbers, no version
history of private deployments. One logical change per commit.

## What not to send

- Anything from the private application, backend, custody layer or operations.
- Credentials, RPC URLs with embedded keys, or personal data.
- Full copies of the protocol implementation.
