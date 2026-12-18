# Developer guide

## Requirements

- Node.js 24 or newer (the examples run TypeScript directly through Node's type
  stripping)
- No wallet, no API key, no test USDC

## Install and run

```bash
git clone https://github.com/Flixdotmeme/flix-arc.git
cd flix-arc
npm ci

npm run verify:arc
```

## Use the SDK from another project

The package is not published to npm. Vendor `sdk/` into your project, or build it
and import the compiled output:

```bash
npm ci
npm run build            # emits dist/sdk/src/*.js with type declarations
```

```ts
import { createFlixClient, parseUsdc } from './vendor/flix-arc/dist/sdk/src/index.js';

const flix = createFlixClient();                    // public trial deployment
const config = await flix.getProtocolConfig();

const token = await flix.getToken('0x…');
const quote = await flix.quoteBuy(token.address, parseUsdc('25'));
const pool = await flix.getMarketPool(token.address);
```

Inside this repository the examples import the TypeScript sources directly
(`./sdk/src/index.ts`), which Node 24 executes through its built-in type
stripping. Both forms expose the same API.

## Client options

| Option | Default | Notes |
| --- | --- | --- |
| `deployment` | `'public'` | `'demonstration'` to read the walkthrough deployment |
| `rpcUrl` | `https://rpc.testnet.arc.io` | any Arc Testnet endpoint |
| `transport` | `http(rpcUrl)` | a custom viem transport |
| `wallet` | none | the address used for simulated quote calls |

Quotes are wallet-independent for amounts, but the router's simulation requires a
non-zero wallet, so `SIMULATION_WALLET` is used when nothing is configured.

## SDK surface

| Method | Returns |
| --- | --- |
| `getProtocolConfig()` | deployment wiring and economic parameters |
| `getToken(address)` | metadata, issuer, curve, commitments, phase |
| `getIssuance(address)` | token record plus launch time and sniper window |
| `getCurveState(address)` | reserve, inventory, progress, fees, seed data |
| `quoteBuy` / `quoteSell` | amounts, fee, refund |
| `quoteBuyWithImpact` / `quoteSellWithImpact` | the above plus spot, execution and post price, impact bps, pool depth |
| `getAllowance(owner, token)` | token and USDC allowances to the router |
| `inspectSellApproval(owner, token, amount?)` | which sell paths are open, and why |
| `getMarketPool(token)` | pool key, pool id (reported and derived), locked liquidity |
| `getPoolDepth(token)` | USDC depth on the USDC side of the active range |
| `getCompoundingState(token)` | pending fees, threshold, deployable amount, locked liquidity |
| `getIssuerRewards(issuer, token?)` | claimable, lifetime accrual, referral state |
| `getEscrowSummary()` | backing versus obligations |
| `decodeTransaction(hash)` | role-attributed protocol events |
| `decodeFeeBreakdown(hash)` | fee split with conservation checks |
| `verifyDeployment()` | live manifest verification |

Unsupported tokens raise a `FlixError` with `code === 'unsupported_token'`: a token
that this factory did not issue is never routed through the protocol.

## Examples

| Command | What it does |
| --- | --- |
| `npm run example:token` | token metadata, issuer, commitments, curve state |
| `npm run example:curve` | curve state plus a live 100 USDC quote |
| `npm run example:quote` | buy quote with price impact |
| `npm run example:allowance -- 0xWallet` | allowances and the available sell paths |
| `npm run example:transaction` | decode a transaction and its settlement |
| `npm run example:pool` | pool identity, depth and compounding state |
| `npm run example:rewards -- 0xIssuer` | issuer balance and escrow solvency |

Each example takes an optional address argument and falls back to `FLIX_TOKEN`.

## Regenerating published artefacts

```bash
npm run abi:generate        # contracts/abi/*.json from sdk/src/abis.ts
npm run manifest:generate   # contracts/deployments/*.json from sdk/src/deployments.ts
npm run evidence:capture    # refresh verification/evidence/demonstration.json
```

Tests fail if the committed JSON and the TypeScript sources drift apart, so these
commands are the only supported way to change them.

## Compiling the interfaces

```bash
forge build --root contracts
```

Requires Foundry and solc 0.8.26. The interfaces are self-contained and do not
need the Uniswap v4 or Solmate dependencies.

## Conventions

- TypeScript strict, no `any`, named exports.
- All on-chain amounts are `bigint` in base units; formatting happens at the edge.
- Every read that could fail is allowed to fail loudly. No silent fallbacks to
  zero, and no fabricated defaults.
