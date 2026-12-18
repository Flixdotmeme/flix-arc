# Verification

This repository is meant to be checked, not believed. Every claim in the README
maps to a command or a transaction hash.

## Commands

```bash
npm ci
npm run typecheck     # strict TypeScript, no emit
npm run build         # emit dist/
npm test              # offline unit and evidence tests
npm run verify:arc    # full Arc Testnet verification
```

Narrower runs:

```bash
npm run verify:deployment    # manifests, runtime code hashes, wiring
npm run verify:lifecycle     # issuance and graduation
npm run verify:settlement    # the 100 USDC purchase
npm run verify:permit        # exact-amount permit sell
npm run verify:rewards       # issuer claim
npm run verify:compounding   # liquidity compounding
```

All of them accept:

| Option | Effect |
| --- | --- |
| `--offline` | verify the committed evidence file instead of the chain |
| `--rpc <url>` | use a different Arc Testnet endpoint |
| `--json` | machine-readable report |

Exit codes are deliberate:

| Code | Meaning |
| --- | --- |
| `0` | every check passed |
| `1` | at least one check failed |
| `2` | the run could not complete: bad arguments, unreachable RPC, missing evidence |

`N/A` is not a failure. It means the check needs a capability this RPC does not
have, most often historical state reads. An offline run reports many `N/A` and
says so in its header.

## Live verification vs offline verification

| | Live (`npm run verify:arc`) | Offline (`--offline`) |
| --- | --- | --- |
| Source | chain reads at head, plus historical state | `verification/evidence/demonstration.json` |
| Runtime code hashes | checked against the manifest | not checked (`N/A`) |
| Historical allowances and balances | read at the recorded blocks and compared to the snapshot | taken from the snapshot |
| Settlement arithmetic | recomputed from the receipt | recomputed from the recorded receipt |

The offline mode exists so that the repository can be tested in CI without
network access and so a reviewer can reproduce the accounting on a plane. It
never claims to be a live read, and the report header states which mode ran.

## The six transactions

| Stage | Transaction | Proves |
| --- | --- | --- |
| Token issuance | [`0x7f16ac57…2339`](https://explorer.testnet.arc.io/tx/0x7f16ac575d61dec22c89e1d75ec02111f9a81cdffbef8357bdd144bdd68c2339) | Factory issues a token with an issuer binding and both commitments, and the issuer buys first |
| Liquidity graduation | [`0x598c0b04…e1ac`](https://explorer.testnet.arc.io/tx/0x598c0b0455b4c42e4c31489d221dcb5a6cd91f82f3431bf923928997a7d7e1ac) | The curve fills, refunds the excess, seeds the pool and moves the graduation fee |
| 100 USDC purchase | [`0xe39e953a…bf6`](https://explorer.testnet.arc.io/tx/0xe39e953a35edc64f38c9535e0c67e9455d5cfea34a6ae5883dfaaeeda8c92bf6) | A market buy with a USDC permit and the full fee split |
| Exact-amount permit sell | [`0xae066116…bd0`](https://explorer.testnet.arc.io/tx/0xae066116c68b0d0e3aa55bd320417488e3481e9102fcd1ad6462605ef91f9bd0) | A seller signs for exactly the amount sold; no allowance is left behind |
| Issuer reward claim | [`0xa74d21b0…394`](https://explorer.testnet.arc.io/tx/0xa74d21b0ae9ec00a584d7d014288261f1efcd2153a49c8555c68dbe5f287d394) | The accrued creator balance is withdrawn in full |
| Liquidity compounding | [`0xfc834491…018`](https://explorer.testnet.arc.io/tx/0xfc834491f743e4b9279bbc10cb7df4300cab3d72832b3cac4a2b3cefd95d2018) | Retained fee USDC becomes locked liquidity, with the budget fully accounted for |

All six were produced by the **walkthrough** deployment, not the public trial
deployment. Their addresses and the ones behind <https://flix.meme> are
different contracts running the same code with the same parameters. The
verification commands check each transaction against its own manifest, and
`npm run verify:arc` reports both deployments separately.

## Why a separate walkthrough deployment

The public trial deployment is the live application's deployment. The six
transactions above were captured on a second deployment of the same revision so
that a full lifecycle, a market round, a claim and a compounding round could be
recorded with known actors and no interference from other users.

That is a real difference a reviewer should know about: the transactions are
genuine chain activity of the protocol, but the token is a controlled test asset.
Its on-chain `name` and `symbol` are local verification labels rather than a
product brand.

## The evidence file

`verification/evidence/demonstration.json` is a verbatim capture: transaction
headers, raw logs, block numbers and timestamps, and the historical reads used by
the permit, reward and compounding checks.

It is regenerated with:

```bash
npm run evidence:capture
```

The capture tool only reads. Re-running it refreshes the snapshot and never
changes protocol state. If the chain has moved on, a live run will still pass —
the snapshot is compared against, not substituted for, live reads.

## What verification does not prove

- A runtime code hash match proves the deployed bytecode is the published
  bytecode. It is **not** a source-code audit and not an explorer verification.
- Passing tests prove the accounting in this repository is consistent with the
  receipts in the evidence file. They do not prove the contracts are free of
  other bugs.
- The protocol has not been audited. See [security-model](security-model.md).
